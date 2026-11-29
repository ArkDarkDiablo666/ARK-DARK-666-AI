// Route: /api/admin/logs  — nhật ký sự kiện. Đặt tại functions/api/admin/logs.js
// Tham số: from, to, kind, actor (chứa), q (tìm trong chi tiết), order=desc|asc, before (con trỏ), limit
//          facets=1 -> trả danh sách loại log + số lượng trong khoảng thời gian
import { verifyGoogle, isAdmin } from "../../../lib/auth.js";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

// Thoát ký tự đặc biệt của LIKE để người dùng gõ % hoặc _ vẫn tìm đúng nghĩa đen
const like = (s) => "%" + String(s).replace(/[\\%_]/g, (c) => "\\" + c) + "%";

export async function onRequestGet({ request, env }) {
  const me = await verifyGoogle(request.headers.get("x-google-id"), env);
  if (!isAdmin(me, env)) return json({ error: "Không có quyền admin" }, 403);
  if (!env.DB) return json({ error: "Chưa gắn D1 DB" }, 503);
  const q = new URL(request.url).searchParams;
  const now = Date.now();
  const fromRaw = q.get("from"), toRaw = q.get("to");
  const from = fromRaw !== null && fromRaw !== "" ? Number(fromRaw) : 0;
  const to = toRaw !== null && toRaw !== "" ? Number(toRaw) : now;
  // ARK_LOGS_GUARD_V1
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to < from || to > now + 86400000)
    return json({error:"Khoảng thời gian không hợp lệ"},400);

  if (q.get("facets") === "1") {
    const r = await env.DB.prepare(
      "SELECT kind, COUNT(*) AS n FROM events WHERE ts BETWEEN ? AND ? GROUP BY kind ORDER BY n DESC LIMIT 50"
    ).bind(from, to).all();
    return json({ kinds: r.results || [] });
  }

  const kind = q.get("kind") || null;
  const actor = (q.get("actor") || "").trim().slice(0, 200);
  const text = (q.get("q") || "").trim().slice(0, 500);
  const asc = q.get("order") === "asc";
  const cursor = Number(q.get("before")) || (asc ? 0 : 9e15);
  const limit = Math.min(Math.max(Number(q.get("limit")) || 100, 1), 200);

  let where = "ts BETWEEN ? AND ?";
  const args = [from, to];
  if (kind) { where += " AND kind = ?"; args.push(kind); }
  if (actor) { where += " AND actor LIKE ? ESCAPE '\\'"; args.push(like(actor)); }
  if (text) { where += " AND detail LIKE ? ESCAPE '\\'"; args.push(like(text)); }

  const total = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM events WHERE ${where}`).bind(...args).first()) || { n: 0 };
  const r = await env.DB.prepare(
    `SELECT * FROM events WHERE ${where} AND id ${asc ? ">" : "<"} ? ORDER BY id ${asc ? "ASC" : "DESC"} LIMIT ${limit}`
  ).bind(...args, cursor).all();
  const rows = r.results || [];
  return json({ rows, total: total.n, next: rows.length === limit ? rows[rows.length - 1].id : null });
}