import { verifyGoogle, isAdmin } from '../../../lib/auth.js';
const json = (o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const kinds = new Set(['request_user','request_system','log_user','log_system']);
const like = s => '%'+String(s).replace(/[\\%_]/g,c=>'\\'+c)+'%';
export async function onRequestGet({request,env}) {
  const user = await verifyGoogle(request.headers.get('x-google-id')||'',env).catch(()=>null);
  if (!isAdmin(user,env)) return json({error:'Không có quyền Admin'},403);
  if (!env.DB) return json({error:'Chưa cấu hình D1'},503);
  const q = new URL(request.url).searchParams;
  const category=q.get('category')||'request_user';
  if (!kinds.has(category)) return json({error:'Nhóm không hợp lệ'},400);
  const now=Date.now();
  const from=Math.max(0,Number(q.get('from'))||now-7*86400000);
  const to=Math.min(now+86400000,Number(q.get('to'))||now);
  if (from>to) return json({error:'Khoảng thời gian không hợp lệ'},400);
  const limit=Math.min(100,Math.max(1,Math.floor(Number(q.get('limit'))||30)));
  const before=Math.max(1,Math.floor(Number(q.get('before'))||Number.MAX_SAFE_INTEGER));
  const actor=(q.get('actor')||'').trim().slice(0,120);
  const search=(q.get('q')||'').trim().slice(0,100);
  const status=q.get('status')||'';
  if (status && !['ok','error','attempt','skipped','pending'].includes(status)) return json({error:'Trạng thái không hợp lệ'},400);
  let where='category=? AND ts>=? AND ts<=?';
  const args=[category,from,to];
  if (actor) { where+=" AND actor LIKE ? ESCAPE '\\'"; args.push(like(actor)); }
  if (search) { where+=" AND (action LIKE ? ESCAPE '\\' OR trace_id LIKE ? ESCAPE '\\')"; args.push(like(search),like(search)); }
  if (status) { where+=' AND status=?'; args.push(status); }
  try {
    const count=await env.DB.prepare('SELECT COUNT(*) n FROM ark_activity WHERE '+where).bind(...args).first();
    const r=await env.DB.prepare(`SELECT id,ts,category,actor,action,status,trace_id,duration_ms,detail FROM ark_activity WHERE ${where} AND id<? ORDER BY id DESC LIMIT ?`).bind(...args,before,limit).all();
    const rows=(r.results||[]).map(row=>{let detail={};try{detail=JSON.parse(row.detail||'{}')}catch{}return {...row,detail};});
    return json({total:count?.n||0,rows,next:rows.length===limit?rows[rows.length-1].id:null});
  } catch(error) {
    return json({error:'Chưa chạy migration ark_activity_v1.sql hoặc D1 chưa sẵn sàng.'},503);
  }
}
