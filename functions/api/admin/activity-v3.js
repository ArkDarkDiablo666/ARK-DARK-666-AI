// ARK Activity V3: read-only unified activity feed for Admin.
// New Activity: ark_activity; legacy Request: usage; legacy Logs: events.
// Legacy data is read in place, NEVER inserted/migrated into another table.
import { verifyGoogle, isAdmin } from '../../../lib/auth.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: {'content-type':'application/json; charset=utf-8','cache-control':'no-store'}
});
const CATEGORIES = new Set(['request_user', 'request_system', 'log_user', 'log_system']);
const like = s => '%' + String(s).replace(/[\\%_]/g, c => '\\' + c) + '%';
const int = (s, def, min, max) => {
  if (s == null || s === '') return def;
  const n = Number(s);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : def;
};
const clean = (s, n=120) => String(s || '').trim().slice(0,n);
const nulls = 'NULL AS trace_id, NULL AS duration_ms';

// Rows have the same columns across all three source tables.
// ARK_ACTIVITY_V4_TAXONOMY. Danh mục xác định bằng nguồn thao tác, không dựa vào HTTP/model.
// Các yêu cầu Admin gọi AI phải được ghi trực tiếp vào request_system từ backend.
const LEGACY_USER_EVENT = `(kind IN ('signup','login','logout','admin_view',
  'connector_connect','connector_connected','connector_disconnect',
  'connector_manifest_draft','connector_manifest_approved','connector_toggle',
  'connector_visibility','connector_manifest_deleted','connector_pending',
  'connector_rejected','connector_done','connector_unknown')
  OR kind LIKE 'user_%' OR kind LIKE 'file_%' OR kind LIKE 'upload_%'
  OR kind LIKE 'download_%' OR kind LIKE 'library_%' OR kind LIKE 'settings_%'
  OR kind LIKE 'conversation_%' OR kind LIKE 'account_%')`;
const OLD_BACKGROUND_REQUEST = `(action='model.call' OR action LIKE 'connector.read.%'
  OR action LIKE 'connector.write.%' OR action IN
  ('ai.summarize','ai.route','ai.site-intent','ai.frame-note','ai.video-poll','ai.video-plan'))`;
// ARK_ADMIN_LOGS_TO_SYSTEM_V21 — phân nhóm bằng hành động, không dựa vào email/HTTP.
const ADMIN_OPERATION_ACTION = `(action GLOB 'admin.*' OR action GLOB 'admin_*' OR action GLOB 'agent.*' OR action GLOB 'agent_*' OR action GLOB 'ui.admin.*')`;
const ADMIN_AI_REQUEST_ACTION = `(action GLOB 'admin.ai.*' OR action GLOB 'admin_ai_*')`;
const LEGACY_ADMIN_EVENT = `(kind GLOB 'admin_*' OR kind GLOB 'admin.*' OR kind GLOB 'agent_*' OR kind GLOB 'agent.*' OR kind IN ('connector_manifest_draft','connector_manifest_approved','connector_manifest_deleted','connector_toggle','connector_visibility','connector_rejected'))`;

// ARK_MODEL_REQUEST_SYSTEM_V20: model calls = Request he thong, bat ke duoc ghi duoi category cu nao.
const MODEL_REQUEST_ACTION = `(action='model.call' OR action IN ('ai.route','ai.summarize','ai.site-intent','ai.frame-note','ai.video-plan'))`;

function branches(category, activityExists, from, to) {
  const sql=[], args=[];
  const activitySelect = `SELECT 'activity' AS source, id AS source_id, ts, actor, action, status,
    trace_id, duration_ms, detail, NULL AS task, CASE WHEN json_valid(detail)=1
        THEN NULLIF(CAST(json_extract(detail, '$.model') AS TEXT), '')
        ELSE NULL END AS model,
        CASE WHEN json_valid(detail)=1
        THEN CAST(json_extract(detail, '$.http') AS INTEGER)
        ELSE NULL END AS http,
    NULL AS stream, NULL AS ip, NULL AS cost_vnd, NULL AS tokens
    FROM ark_activity WHERE `;
  if (activityExists) {
    if (category==='request_system') {
      sql.push(activitySelect + `(((category='request_system' AND NOT ${OLD_BACKGROUND_REQUEST} AND NOT ${ADMIN_OPERATION_ACTION}) OR (category IN ('request_system','log_system','log_user') AND (${MODEL_REQUEST_ACTION} OR ${ADMIN_AI_REQUEST_ACTION}))) AND ts BETWEEN ? AND ?)`);
    } else if (category==='log_system') {
      sql.push(activitySelect + `(((category='log_system' OR (category='request_system' AND ${OLD_BACKGROUND_REQUEST}) OR (category IN ('log_user','request_system') AND ${ADMIN_OPERATION_ACTION})) AND NOT ${MODEL_REQUEST_ACTION} AND NOT ${ADMIN_AI_REQUEST_ACTION}) AND ts BETWEEN ? AND ?)`);
    } else if (category==='log_user') {
      sql.push(activitySelect + `(category='log_user' AND NOT ${ADMIN_OPERATION_ACTION} AND NOT ${MODEL_REQUEST_ACTION} AND NOT ${ADMIN_AI_REQUEST_ACTION}) AND ts BETWEEN ? AND ?`);
    } else {
      sql.push(activitySelect + `category=? AND ts BETWEEN ? AND ?`);
      args.push(category);
    }
    args.push(from,to);
  }
  if (category==='request_user') {
    sql.push(`SELECT 'usage' AS source, id AS source_id, ts, user_email AS actor,
      COALESCE(task,'request') AS action,
      CASE WHEN ok=1 THEN 'ok' ELSE 'error' END AS status,
      ${nulls}, NULL AS detail, task, model, status AS http, stream, ip,
      cost_vnd, (COALESCE(tok_in,0)+COALESCE(tok_cr,0)+COALESCE(tok_cw,0)+COALESCE(tok_out,0)) AS tokens
      FROM usage WHERE ts BETWEEN ? AND ?`);
    args.push(from,to);
  }
  // Nhật ký legacy có sự kiện do người dùng chủ động và sự kiện vận hành.
  // Chia theo KIND đã biết, không sao chép hoặc chỉnh sửa bảng events.
  if (category==='log_user' || category==='log_system') {
    sql.push(`SELECT 'events' AS source, id AS source_id, ts, actor, kind AS action,
      'unknown' AS status, ${nulls}, detail,
      NULL AS task, NULL AS model, NULL AS http, NULL AS stream, NULL AS ip,
      NULL AS cost_vnd, NULL AS tokens
      FROM events WHERE ${category==='log_user'?`(${LEGACY_USER_EVENT} AND NOT ${LEGACY_ADMIN_EVENT})`:`(NOT ${LEGACY_USER_EVENT} OR ${LEGACY_ADMIN_EVENT})`} AND ts BETWEEN ? AND ?`);
    args.push(from,to);
  }
  if (!sql.length) sql.push(`SELECT 'none' AS source, 0 AS source_id, 0 AS ts, '' AS actor,
    '' AS action, '' AS status, NULL AS trace_id, NULL AS duration_ms,
    NULL AS detail, NULL AS task, NULL AS model, NULL AS http,
    NULL AS stream, NULL AS ip, NULL AS cost_vnd, NULL AS tokens WHERE 1=0`);
  return {cte:'WITH feed AS ('+sql.join(' UNION ALL ')+')',args};
}
function filters(q) {
  let where = '1=1';
  const args = [];
  function search(expr, val) {where += ` AND ${expr} LIKE ? ESCAPE '\\'`; args.push(like(val));}
  const actor = clean(q.get('actor'),120);
  const keyword = clean(q.get('q'),120);
  const task = clean(q.get('task'),90);
  const model = clean(q.get('model'),100);
  const kind = clean(q.get('kind'),90);
  const ip = clean(q.get('ip'),120);
  const source = clean(q.get('source'),30);
  const stream = q.get('stream') || '';
  const status = q.get('status') || '';
  if (actor) search('actor', actor);
  if (keyword) {
    where += ` AND (action LIKE ? ESCAPE '\\' OR COALESCE(trace_id,'') LIKE ? ESCAPE '\\' OR COALESCE(detail,'') LIKE ? ESCAPE '\\')`;
    args.push(...Array(3).fill(like(keyword)));
  }
  if (task) {where += ' AND (task=? OR action=?)';args.push(task, task);}
  if (kind) {where += ' AND action=?';args.push(kind);}
  if (model) {where += ' AND model=?';args.push(model);}
  if (ip) search('ip', ip);
  if (['activity','usage','events'].includes(source)) {where += ' AND source=?';args.push(source);}
  if (stream === '0' || stream === '1') {where += ' AND stream=?';args.push(Number(stream));}
  if (status === 'ok' || status === 'error' || status === 'unknown' || status === 'attempt' || status === 'pending' || status === 'skipped') {
    where += ' AND status=?';args.push(status);
  } else if (/^[2345]00$/.test(status)) {
    where += ' AND http>=? AND http<?';args.push(Number(status), Number(status)+100);
  }
  return {where,args};
}

export async function onRequestGet({request,env}) {
  try {
    const user = await verifyGoogle(request.headers.get('x-google-id') || '', env).catch(()=>null);
    if (!user || !isAdmin(user,env)) return json({error:'Không có quyền Admin'},403);
    if (!env.DB) return json({error:'Chưa cấu hình D1'},503);
    const q = new URL(request.url).searchParams;
    const category = q.get('category') || 'request_user';
    if (!CATEGORIES.has(category)) return json({error:'Nhóm không hợp lệ'},400);
    const now = Date.now();
    const from = int(q.get('from'), now-7*86400000, 0, now+86400000);
    const to = int(q.get('to'), now, 0, now+86400000);
    if (from>to) return json({error:'Khoảng thời gian không hợp lệ'},400);
    const exists = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ark_activity'").first();
    const hasActivity = !!exists;
    const {cte,args:base} = branches(category,hasActivity,from,to);
    const warnings = hasActivity ? [] : ['Chưa có bảng ark_activity; dữ liệu hoạt động V1 chưa được ghi. Request/nhật ký cũ vẫn được đọc nếu có.'];
    if (q.get('facets') === '1') {
      const [kinds, models, tasks] = await Promise.all([
        env.DB.prepare(cte + " SELECT action AS v, COUNT(*) AS n FROM feed WHERE action IS NOT NULL AND action <> '' GROUP BY action ORDER BY n DESC LIMIT 100").bind(...base).all(),
        env.DB.prepare(cte + " SELECT model AS v, COUNT(*) AS n FROM feed WHERE model IS NOT NULL AND model <> '' GROUP BY model ORDER BY n DESC LIMIT 100").bind(...base).all(),
        env.DB.prepare(cte + " SELECT COALESCE(NULLIF(task,''),action) AS v, COUNT(*) AS n FROM feed GROUP BY v ORDER BY n DESC LIMIT 100").bind(...base).all()
      ]);
      return json({facets:{kinds:kinds.results||[],models:models.results||[],tasks:tasks.results||[]},warnings});
    }
    const {where,args} = filters(q);
    const page = int(q.get('page'),0,0,500);
    const limit = int(q.get('limit'),30,1,200);
    const order = q.get('order') === 'asc' ? 'ASC' : 'DESC';
    const cursorMode=q.get('cursorMode')==='1';
    let cursor=null;
    if(cursorMode&&q.has('cursor')){
      try{cursor=JSON.parse(q.get('cursor'));}catch{return json({error:'Cursor không hợp lệ.'},400);}
      if(!cursor||!Number.isSafeInteger(cursor.ts)||cursor.ts<from||cursor.ts>to||!['activity','usage','events'].includes(cursor.source)||!Number.isSafeInteger(cursor.id)||cursor.id<1)return json({error:'Cursor không hợp lệ.'},400);
    }
    const totalRow = !cursorMode||!cursor?await env.DB.prepare(cte + ` SELECT COUNT(*) AS n, COALESCE(SUM(cost_vnd),0) AS cost FROM feed WHERE ${where}`)
      .bind(...base,...args).first():null;
    const op=order==='ASC'?'>':'<';
    const cursorWhere=cursor?` AND (ts,source,source_id) ${op} (?,?,?)`:'';
    const result = cursorMode?await env.DB.prepare(cte+` SELECT * FROM feed WHERE ${where}${cursorWhere} ORDER BY ts ${order}, source ${order}, source_id ${order} LIMIT ?`)
      .bind(...base,...args,...(cursor?[cursor.ts,cursor.source,cursor.id]:[]),limit+1).all():await env.DB.prepare(cte + ` SELECT * FROM feed WHERE ${where} ORDER BY ts ${order}, source ${order}, source_id ${order} LIMIT ? OFFSET ?`)
      .bind(...base,...args,limit,page*limit).all();
    const raw=result.results||[],more=cursorMode&&raw.length>limit;
    const rows = raw.slice(0,limit).map(x => {
      let detail = null;
      if (x.source === 'activity') {
        try { detail=JSON.parse(x.detail||'{}'); } catch { detail={}; }
      } else if (x.source === 'events') {
        detail=String(x.detail||'').slice(0,1000);
      }
      return {...x, detail};
    });
    const total = totalRow?Number(totalRow.n||0):null;
    const last=rows.at(-1);
    const nextCursor=more&&last?JSON.stringify({ts:last.ts,source:last.source,id:last.source_id}):null;
    return json({rows,total,totalCost:totalRow?Number(totalRow.cost||0):null,page,limit,
      next:cursorMode?(more?page+1:null):((page+1)*limit<total?page+1:null),nextCursor,warnings});
  } catch(error) {
    console.error('ARK Activity V3 query:',String(error?.message||error).slice(0,240));
    return json({error:'Không thể đọc dữ liệu hoạt động. Kiểm tra schema D1 của các bảng usage, events và ark_activity.'},503);
  }
}
