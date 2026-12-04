// Route: /api/admin/stats?view=summary|rows|users&from=&to=&bucket=hour|day|month&user=&task=&before=
// from=0 nghĩa là từ đầu (không giới hạn thời gian). Đặt tại functions/api/admin/stats.js.
import { verifyGoogle, isAdmin, logEvent } from "../../../lib/auth.js";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

// Thoát ký tự đặc biệt của LIKE để người dùng gõ % hoặc _ vẫn tìm đúng nghĩa đen
const like = (s) => "%" + String(s).replace(/[\\%_]/g, (c) => "\\" + c) + "%";

// Biểu thức gom nhóm theo thời gian: ngày và tháng tính theo giờ Việt Nam (UTC+7), mốc giờ theo UTC, trùng với giờ trong ngày
const BUCKET = {
  hour: "(ts / 3600000) * 3600000",
  day: "((ts + 25200000) / 86400000) * 86400000 - 25200000",
  month: "CAST(strftime('%s', (ts + 25200000) / 1000, 'unixepoch', 'start of month') AS INTEGER) * 1000 - 25200000",
};

export async function onRequestGet({ request, env }) {
  const me = await verifyGoogle(request.headers.get("x-google-id"), env);
  if (!isAdmin(me, env)) return json({ error: "Không có quyền admin" }, 403);
  if (!env.DB) return json({ error: "Chưa gắn D1 DB" }, 503);

  const q = new URL(request.url).searchParams;
  const now = Date.now();
  const fromRaw = q.get("from"), toRaw = q.get("to");
  const from = fromRaw !== null && fromRaw !== "" ? Number(fromRaw) : now - 7 * 864e5;
  const to = toRaw !== null && toRaw !== "" ? Number(toRaw) : now;
// ARK_STATS_NULL_TOKENS_V1
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to < from || to > now+86400000) return json({error:"Khoảng thời gian không hợp lệ"},400);
  const view = q.get("view") || "summary";
  const bk = BUCKET[q.get("bucket")] ? q.get("bucket") : "day";

  // Bộ lọc: user (chứa), task, model, status (200|300|400|500|err), stream (0|1), ip (chứa)
  // pre = tiền tố bảng (dùng cho truy vấn JOIN ở view=users)
  const f = {
    user: (q.get("user") || "").trim(), task: q.get("task") || "", model: q.get("model") || "",
    status: q.get("status") || "", stream: q.get("stream") || "", ip: (q.get("ip") || "").trim(),
  };
  function filters(pre = "") {
    let w = "";
    const a = [];
    if (f.user) { w += ` AND ${pre}user_email LIKE ? ESCAPE '\\'`; a.push(like(f.user)); }
    if (f.task) { w += ` AND ${pre}task = ?`; a.push(f.task); }
    if (f.model) { w += ` AND ${pre}model = ?`; a.push(f.model); }
    if (f.status === "err") w += ` AND ${pre}ok = 0`;
    else if (f.status === "ok") w += ` AND ${pre}ok = 1`;
    else if (/^[1-5]00$/.test(f.status)) { w += ` AND ${pre}status >= ? AND ${pre}status < ?`; a.push(Number(f.status), Number(f.status) + 100); }
    if (f.stream === "0" || f.stream === "1") { w += ` AND ${pre}stream = ?`; a.push(Number(f.stream)); }
    if (f.ip) { w += ` AND ${pre}ip LIKE ? ESCAPE '\\'`; a.push(like(f.ip)); }
    return [w, a];
  }
  const [fw, fa] = filters();
  const where = "ts BETWEEN ? AND ?" + fw;
  const args = [from, to, ...fa];

  const db = env.DB;
  const all = (sql, a) => db.prepare(sql).bind(...a).all().then((r) => r.results || []);
  // ARK_ADMIN_PERF_V60: one D1 batch for independent read queries; all statements stay prepared/bound.
  const arkReadBatchV60 = async (queries) => {
    const result=await db.batch(queries.map(([sql,bindings])=>db.prepare(sql).bind(...bindings)));
    if(result.length!==queries.length || result.some(r=>r.success===false || !Array.isArray(r.results)))throw new Error('D1 statistics batch returned invalid results');
    return result.map(r=>r.results);
  };

  if (view !== "facets" && !q.get("quiet")) await logEvent(env, "admin_view", me.email, JSON.stringify({ view, from, to, ...f, bucket: bk }));

  // Danh sách giá trị có thật để đổ vào ô chọn (tác vụ, model) trong khoảng thời gian
  if (view === "facets") {
    const rng = [from, to];
    const [tasks, models] = await arkReadBatchV60([["SELECT task AS v, COUNT(*) AS n FROM usage WHERE ts BETWEEN ? AND ? AND task IS NOT NULL AND task <> '' GROUP BY task ORDER BY n DESC LIMIT 50", rng], ["SELECT model AS v, COUNT(*) AS n FROM usage WHERE ts BETWEEN ? AND ? AND model IS NOT NULL AND model <> '' GROUP BY model ORDER BY n DESC LIMIT 50", rng]]);
    return json({ tasks, models });
  }

  if (view === "rows") {
    const asc = q.get("order") === "asc";
    const cursor = Number(q.get("before")) || (asc ? 0 : 9e15);
    const limit = Math.min(Math.max(Number(q.get("limit")) || 100, 1), 200);
    const [arkTotalV60,rows] = await arkReadBatchV60([[`SELECT COUNT(*) AS n, COALESCE(SUM(cost_vnd), 0) AS cost FROM usage WHERE ${where}`,args],[`SELECT * FROM usage WHERE ${where} AND id ${asc ? ">" : "<"} ? ORDER BY id ${asc ? "ASC" : "DESC"} LIMIT ${limit}`,[...args,cursor]]]);
    const total=arkTotalV60[0];
    return json({ rows, total: total.n, totalCost: total.cost, next: rows.length === limit ? rows[rows.length - 1].id : null });
  }

  if (view === "users") {
    const [xw, xa] = filters("x.");
    const rows = await all(
      `SELECT u.email, u.name, u.first_seen, u.last_seen,
              COUNT(x.id) AS n,
              COALESCE(SUM(COALESCE(x.tok_in,0) + COALESCE(x.tok_cr,0) + COALESCE(x.tok_cw,0) + COALESCE(x.tok_out,0)), 0) AS tok,
              COALESCE(SUM(x.cost_vnd), 0) AS cost,
              COALESCE(SUM(CASE WHEN x.ok = 0 THEN 1 ELSE 0 END), 0) AS errors
       FROM users u LEFT JOIN usage x ON x.user_email = u.email AND x.ts BETWEEN ? AND ?${xw}
       GROUP BY u.email ORDER BY cost DESC, u.last_seen DESC LIMIT 500`,
      [from, to, ...xa]
    );
    return json({ rows });
  }

  // summary
  const [arkTotalsV60, series, arkModelsV60, byTask, byHour, byStatus] = await arkReadBatchV60([
    [`SELECT COUNT(*) AS n,
            COALESCE(SUM(tok_in), 0) AS tin, COALESCE(SUM(tok_cr), 0) AS tcr,
            COALESCE(SUM(tok_cw), 0) AS tcw, COALESCE(SUM(tok_out), 0) AS tout,
            COALESCE(SUM(cost_vnd), 0) AS cost,
            COALESCE(SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END), 0) AS errors,
            COUNT(DISTINCT user_email) AS users,
            COALESCE(SUM(ms), 0) AS ms
     FROM usage WHERE ${where}`, args],
    [`SELECT ${BUCKET[bk]} AS t, COUNT(*) AS n,
            COALESCE(SUM(COALESCE(tok_in,0) + COALESCE(tok_cr,0) + COALESCE(tok_cw,0) + COALESCE(tok_out,0)), 0) AS tok,
            COALESCE(SUM(cost_vnd), 0) AS cost
     FROM usage WHERE ${where} GROUP BY t ORDER BY t`, args],
    [`SELECT model, COUNT(*) AS n, COALESCE(SUM(calls), 0) AS calls,
            COALESCE(SUM(COALESCE(tok_in,0) + COALESCE(tok_cr,0) + COALESCE(tok_cw,0) + COALESCE(tok_out,0)), 0) AS tok,
            COALESCE(SUM(cost_vnd), 0) AS cost
     FROM usage WHERE ${where} GROUP BY model ORDER BY cost DESC, n DESC LIMIT 30`, args],
    [`SELECT task, COUNT(*) AS n, COALESCE(SUM(COALESCE(tok_in,0) + COALESCE(tok_cr,0) + COALESCE(tok_cw,0) + COALESCE(tok_out,0)), 0) AS tok,
            COALESCE(SUM(cost_vnd), 0) AS cost
     FROM usage WHERE ${where} GROUP BY task ORDER BY n DESC LIMIT 30`, args],
    [`SELECT ((ts + 25200000) / 3600000) % 24 AS h, COUNT(*) AS n, COALESCE(SUM(cost_vnd), 0) AS cost
     FROM usage WHERE ${where} GROUP BY h ORDER BY h`, args],
    [`SELECT (status / 100) * 100 AS g, COUNT(*) AS n FROM usage WHERE ${where} GROUP BY g ORDER BY g`, args]
  ]);
  const totals=arkTotalsV60[0];
  const byModel=arkModelsV60.map((r)=>({...r, mode: billingMode(env,r.model) || "chưa có giá"}));

  return json({ totals, series, byModel, byTask, byHour, byStatus, bucket: bk });
}

import { billingMode } from "../../../lib/usage.js";