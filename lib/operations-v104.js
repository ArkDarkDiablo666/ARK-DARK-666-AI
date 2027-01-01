// Machine CI evidence is append-only. Admin judgement, not autonomous deployment.
import {AutonomyError} from './autonomy-v102.js';
const bad=(m,s=400)=>{throw new AutonomyError(m,s)}, hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x), repo=x=>typeof x==='string'&&/^[\w.-]{1,100}\/[\w.-]{1,100}$/.test(x), str=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x), secret=/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-proj-|sk_live_|xoxb-)[A-Za-z0-9_-]{12,}/;
const validText=(x,n)=>str(x,n)&&!secret.test(x), integer=(x,min=1)=>Number.isSafeInteger(x)&&x>=min, p=(e,q,...a)=>{if(!e.DB)bad('Chưa có D1.',503);return e.DB.prepare(q).bind(...a)}, all=async(e,q,...a)=>(await p(e,q,...a).all()).results||[], first=(e,q,...a)=>p(e,q,...a).first(), run=(e,q,...a)=>p(e,q,...a).run();
const names=x=>Array.isArray(x)&&x.length>0&&x.length<=30&&new Set(x).size===x.length&&x.every(v=>validText(v,120));
const list=x=>String(x||'').split(',').map(x=>x.trim()).filter(Boolean);
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&[...a].sort().every((x,i)=>x===[...b].sort()[i]);
export function validateReceipt104(e,b,at=Date.now()){
 if(!b||b.schema!=='ark-ci-evidence-v103'||b.passed!==true||!repo(b.repository)||b.repository.toLowerCase()!==String(e.ARK104_CI_REPOSITORY||'').toLowerCase()||!hex(b.head,40)||!hex(b.base,40)||!hex(b.workflow_sha256,64)||b.workflow_sha256!==e.ARK104_CI_WORKFLOW_SHA256||!integer(b.workflow_id)||String(b.workflow_id)!==String(e.ARK104_CI_WORKFLOW_ID)||!integer(b.pull_request)||!integer(b.run_id)||!integer(b.attempt)||!integer(b.observed_at)||Math.abs(at-b.observed_at*1000)>300000||!names(b.jobs)||!names(b.steps)||!same(b.jobs,list(e.ARK104_CI_REQUIRED_JOBS))||!same(b.steps,list(e.ARK104_CI_REQUIRED_STEPS)))bad('Bằng chứng CI không khớp repo, workflow, SHA, gate hoặc hết hạn.');
 return {schema:b.schema,repository:b.repository.toLowerCase(),head:b.head,base:b.base,pull_request:b.pull_request,workflow_id:b.workflow_id,workflow_sha256:b.workflow_sha256,run_id:b.run_id,attempt:b.attempt,jobs:[...b.jobs].sort(),steps:[...b.steps].sort(),observed_at:b.observed_at,passed:true};
}
export async function receipt104(e,o,b,at=Date.now()){
 const v=validateReceipt104(e,b,at),id=`${v.repository}:${v.run_id}:${v.attempt}`,old=await first(e,'SELECT * FROM ark104_ci_receipts WHERE owner=? AND id=?',o,id);
 // Retries can have a newer observation timestamp, but the immutable run identity must agree.
 const fixed=x=>{const {observed_at,...rest}=x;return JSON.stringify(rest);};
 if(old){if(fixed(JSON.parse(old.evidence))!==fixed(v))bad('Bằng chứng CI xung đột.',409);return {id,duplicate:true};}
 await run(e,'INSERT OR IGNORE INTO ark104_ci_receipts(owner,id,repository,head_sha,base_sha,pr,run_id,attempt,observed,received,evidence) VALUES(?,?,?,?,?,?,?,?,?,?,?)',o,id,v.repository,v.head,v.base,v.pull_request,String(v.run_id),v.attempt,v.observed_at*1000,at,JSON.stringify(v));
 const saved=await first(e,'SELECT evidence FROM ark104_ci_receipts WHERE owner=? AND id=?',o,id);if(!saved||fixed(JSON.parse(saved.evidence))!==fixed(v))bad('Bằng chứng CI xung đột.',409);return {id,duplicate:false};
}
export async function learn104(e,o,b){
 if(b.confirm!==true||!str(b.receipt,240)||!validText(b.lesson,1500))bad('Cần bằng chứng CI và bài học do Admin duyệt.');
 const r=await first(e,'SELECT id FROM ark104_ci_receipts WHERE owner=? AND id=?',o,b.receipt);if(!r)bad('Không tìm thấy bằng chứng CI.',404);
 await run(e,'INSERT OR IGNORE INTO ark104_verified_lessons(owner,receipt_id,lesson,created) VALUES(?,?,?,?)',o,b.receipt,b.lesson.trim(),Date.now());const saved=await first(e,'SELECT lesson FROM ark104_verified_lessons WHERE owner=? AND receipt_id=?',o,b.receipt);if(saved.lesson!==b.lesson.trim())bad('Bài học đã được ghi; không ghi đè.',409);return {saved:true,verification:'trusted-ci-observation-plus-admin-lesson'};
}
export async function lessons104(e,o){
 try{return await all(e,'SELECT l.lesson,r.head_sha AS commit_sha,r.repository,r.pr,r.run_id,r.attempt,l.created FROM ark104_verified_lessons l JOIN ark104_ci_receipts r ON r.owner=l.owner AND r.id=l.receipt_id WHERE l.owner=? ORDER BY l.created DESC LIMIT 5',o);}catch(x){if(/no such table/i.test(String(x)))return [];throw x;}
}
export async function releaseEvent104(e,o,b,at=Date.now()){
 if(b.confirm!==true||!str(b.receipt,240)||!str(b.deployment,120)||!/^[A-Za-z0-9_.:-]+$/.test(b.deployment)||!['staging','production'].includes(b.environment)||!['healthy','failed','rolled_back'].includes(b.state)||!validText(b.evidence,1200)||!str(b.id,36)||!/^[a-f0-9-]{36}$/.test(b.id))bad('Cần thông tin deployment, môi trường và bằng chứng đã kiểm tra.');
 const ci=await first(e,'SELECT id FROM ark104_ci_receipts WHERE owner=? AND id=?',o,b.receipt);if(!ci)bad('Không tìm thấy bằng chứng CI.',404);
 await run(e,'INSERT OR IGNORE INTO ark104_release_events(owner,id,receipt_id,environment,deployment_id,state,created,evidence) VALUES(?,?,?,?,?,?,?,?)',o,b.id,b.receipt,b.environment,b.deployment,b.state,at,b.evidence.trim());
 const v=await first(e,'SELECT receipt_id,environment,deployment_id,state,evidence FROM ark104_release_events WHERE owner=? AND id=?',o,b.id);if(!v||v.receipt_id!==b.receipt||v.environment!==b.environment||v.deployment_id!==b.deployment||v.state!==b.state||v.evidence!==b.evidence.trim())bad('Sự kiện đã tồn tại với dữ liệu khác.',409);return {recorded:true,verification:'admin-attested-deployment-not-live-verification'};
}
export async function operations104(e,o){
 const ci=await all(e,'SELECT id,repository,head_sha,base_sha,pr,run_id,attempt,received FROM ark104_ci_receipts WHERE owner=? ORDER BY received DESC LIMIT 40',o), lessons=await lessons104(e,o), events=await all(e,'SELECT v.*,r.head_sha,r.repository FROM ark104_release_events v JOIN ark104_ci_receipts r ON r.owner=v.owner AND r.id=v.receipt_id WHERE v.owner=? ORDER BY v.created DESC,v.rowid DESC LIMIT 60',o);
 const prod=events.filter(x=>x.environment==='production'),current=prod[0]||null,seen=new Set(),lastByDeployment=prod.filter(x=>{if(seen.has(x.deployment_id))return false;seen.add(x.deployment_id);return true;});
 const rollback=current&&current.state==='failed'?lastByDeployment.find(x=>x.state==='healthy'&&x.deployment_id!==current.deployment_id)||null:null;
 return {receipts:ci,lessons,events,rollbackCandidate:rollback,scope:'CI do bộ kiểm tra tin cậy gửi. Release do Admin xác nhận; không phải live health, không tự rollback hoặc deploy.',configuration:{receiptEnabled:e.ARK104_CI_RECEIPT_ENABLED==='1',receiptTokenConfigured:typeof e.ARK104_CI_RECEIPT_TOKEN==='string'&&e.ARK104_CI_RECEIPT_TOKEN.length>=32,repositoryConfigured:repo(e.ARK104_CI_REPOSITORY),workflowConfigured:hex(e.ARK104_CI_WORKFLOW_SHA256,64)}};
}
const json=(v,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
async function match(a,b){const enc=new TextEncoder(),x=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(a))),y=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(b)));let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0;}
export async function receive104(request,e,boundedBytes){
 if(request.method!=='POST')return json({error:'Method not allowed'},405);if(e.ARK104_CI_RECEIPT_ENABLED!=='1')return json({error:'Not found'},404);if(request.headers.has('origin')||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'Forbidden'},403);
 const t=String(e.ARK104_CI_RECEIPT_TOKEN||''),a=request.headers.get('authorization')||'';if(t.length<32||t.length>256||t===e.ARK103_FEED_TOKEN)return json({error:'CI receipt unavailable'},503);if(a.length>280||!await match(a,'Bearer '+t))return json({error:'Unauthorized'},401);
 const o=String(e.ARK101_MONITOR_OWNER||'').trim().toLowerCase();if(!o||!list(String(e.ADMIN_EMAILS||'').toLowerCase()).includes(o)||!e.DB)return json({error:'CI receipt unavailable'},503);
 try{const lock=await first(e,'SELECT locked FROM ark_account_locks WHERE email=?',o);if(lock?.locked)return json({error:'Forbidden'},403);const b=JSON.parse(new TextDecoder().decode(await boundedBytes(request.body,16384)));return json(await receipt104(e,o,b));}catch(x){return x instanceof AutonomyError?json({error:x.message},x.status):x instanceof SyntaxError?json({error:'Invalid JSON'},400):x?.status===413?json({error:'Body too large'},413):json({error:'CI receipt unavailable'},503);}
}
