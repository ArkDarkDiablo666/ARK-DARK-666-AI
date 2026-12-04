// ARK V63 — Admin only; pinned public skill review; no executable attachments.
import { userFromAdminCookie } from '../../../lib/admin-session.js';
import { isAdmin, logEvent } from '../../../lib/auth.js';
import { invalidateMarketSkillsV63 } from '../../../lib/gen/agents.js';
import { searchMarket,scanRepo,previewSkill,digest,tasks } from '../../../lib/gen/ark-market-v63.js';
import { ensureMarketSchema } from '../../../lib/gen/ark-skill-metrics-v63.js';
const J=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const scope=x=>{const s=[...new Set(Array.isArray(x)?x:[])];if(!s.length||s.some(t=>!tasks.includes(t)))throw Error('Chọn ít nhất một tác vụ hợp lệ.');return s.join(',');};
const idOK=x=>typeof x==='string'&&/^sk_m63_[a-f0-9]{24}$/.test(x);
const all=async(db,q,...a)=>(await db.prepare(q).bind(...a).all()).results||[];
const first=(db,q,...a)=>db.prepare(q).bind(...a).first();
const audit=async(env,me,action,detail)=>{try{await logEvent(env,'skill_market_'+action,me.email,JSON.stringify(detail));}catch(e){console.warn('ARK market audit failed',e?.name);}};
export async function onRequestPost({request,env}){
 const origin=new URL(request.url).origin;if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')==='cross-site')return J({error:'Origin không hợp lệ.'},403);
 const me=await userFromAdminCookie(request,env).catch(()=>null);if(!isAdmin(me,env))return J({error:'Phiên Admin hết hạn hoặc không có quyền.'},401);if(!env.DB)return J({error:'Thiếu D1 DB.'},503);
 try{
  const bodyText=await request.text();if(bodyText.length>12000)return J({error:'Request quá lớn.'},413);const b=JSON.parse(bodyText),db=env.DB;
  if(b.action==='search')return J(await searchMarket(b.query,b.kind==='repo'?'repo':'skills',env));
  if(b.action==='scan')return J(await scanRepo(b.repo));
  if(b.action==='preview')return J(await previewSkill(b));
  await ensureMarketSchema(db);
  if(b.action==='list')return J({rows:await all(db,`SELECT v.*,s.enabled,s.name,CASE WHEN s.id IS NULL THEN 1 ELSE 0 END AS missing FROM ark_skill_versions_v63 v LEFT JOIN skills s ON s.id=v.id ORDER BY v.created_at DESC LIMIT 300`)});
  if(b.action==='metrics')return J({rows:await all(db,`SELECT task,model,mode,COUNT(*) AS n,SUM(ok) AS ok,ROUND(AVG(chars)) AS avg_chars,ROUND(AVG(loaded),1) AS avg_loaded,ROUND(AVG(deferred),1) AS avg_deferred,ROUND(AVG(calls),2) AS avg_calls,ROUND(AVG(tok_in)) AS avg_in,ROUND(AVG(tok_cr)) AS avg_cache_read,ROUND(AVG(tok_cw)) AS avg_cache_write,ROUND(AVG(tok_out)) AS avg_out,ROUND(AVG(ms)) AS avg_ms FROM ark_skill_metrics_v63 WHERE ts>=? GROUP BY task,model,mode ORDER BY n DESC LIMIT 150`,Date.now()-7*86400000)});
  if(b.action==='import'){
   if(b.reviewed!==true||b.rights!==true)return J({error:'Cần xác nhận đã đọc nội dung và có quyền sử dụng.'},400);
   const p=await previewSkill(b);if(p.digest!==b.digest)return J({error:'Nội dung khác bản đã xem; hãy preview lại.'},409);
   const id='sk_m63_'+(await digest(p.repo.toLowerCase()+'\n'+p.path+'\n'+p.commit)).slice(0,24);const now=Date.now();const name=('gh_'+p.name.toLowerCase().replace(/[^a-z0-9_]/g,'_').slice(0,18)+'_'+id.slice(-12));
   const existing=await first(db,'SELECT id FROM ark_skill_versions_v63 WHERE id=?',id);if(existing)return J({id,existing:true});
   // New version is always disabled; never overwrite an existing skill by name.
   await db.batch([db.prepare('INSERT INTO skills (id,name,description,instructions,enabled,created_at,updated_at) VALUES (?,?,?,?,0,?,?)').bind(id,name,p.description,p.raw,now,now),db.prepare('INSERT INTO ark_skill_versions_v63 (id,repo,path,commit_sha,digest,license,display_name,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(id,p.repo.toLowerCase(),p.path,p.commit,p.digest,p.license,p.name,now)]);
   invalidateMarketSkillsV63();await audit(env,me,'import',{id,repo:p.repo,commit:p.commit});return J({id,enabled:false});
  }
  if(b.action==='activate'||b.action==='disable'){
   if(!idOK(b.id))return J({error:'ID không hợp lệ.'},400);const v=await first(db,'SELECT v.*,s.instructions,s.enabled FROM ark_skill_versions_v63 v JOIN skills s ON s.id=v.id WHERE v.id=?',b.id);if(!v)return J({error:'Không tìm thấy phiên bản.'},404);
   if(b.action==='disable'){await db.prepare('UPDATE skills SET enabled=0,updated_at=? WHERE id=?').bind(Date.now(),b.id).run();invalidateMarketSkillsV63();await audit(env,me,'disable',{id:b.id});return J({ok:true});}
   if(b.reviewed!==true||b.rights!==true)return J({error:'Cần xác nhận trước khi kích hoạt.'},400);
   if(await digest(v.instructions)!==v.digest)return J({error:'Nội dung đã bị sửa ngoài Marketplace; không kích hoạt bản này.'},409);
   const tabs=scope(b.tasks);await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY,value TEXT)'),
    db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES ('skill_tabs','{}')"),
    db.prepare("UPDATE settings SET value=json_set(CASE WHEN json_valid(value) THEN CASE WHEN json_type(value)='object' THEN value ELSE '{}' END ELSE '{}' END,?,?) WHERE key='skill_tabs'").bind('$."'+b.id+'"',tabs),
    db.prepare('UPDATE skills SET enabled=0,updated_at=? WHERE id IN (SELECT id FROM ark_skill_versions_v63 WHERE repo=? AND path=? AND id<>?)').bind(Date.now(),v.repo,v.path,b.id),
    db.prepare('UPDATE skills SET enabled=1,updated_at=? WHERE id=?').bind(Date.now(),b.id)
   ]);invalidateMarketSkillsV63();await audit(env,me,'activate',{id:b.id,tabs});return J({ok:true,tabs});
  }
  return J({error:'Action không hợp lệ.'},400);
 }catch(e){console.warn('ARK market v63:',e?.name);return J({error:String(e?.message||'Lỗi Marketplace').slice(0,400)},400);}
}
