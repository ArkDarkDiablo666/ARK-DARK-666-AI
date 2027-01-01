// Durable, owner-scoped workflow. No arbitrary commands, URLs, tool permissions or deployment.
import {observe101,diagnose101,plan101,validateAudit101} from './evolution-v101.js';
export class AutonomyError extends Error{constructor(message,status=400){super(message);this.status=status;}}
const err=(m,s)=>{throw new AutonomyError(m,s)}, q=(db,s,...a)=>db.prepare(s).bind(...a), first=(db,s,...a)=>q(db,s,...a).first(), all=async(db,s,...a)=>(await q(db,s,...a).all()).results||[],run=(db,s,...a)=>q(db,s,...a).run(), changes=x=>Number(x?.meta?.changes||0);
const T='ark102_runs',leaseMs=90000,ttl=7*86400000,MAX_STATE=196608;
const idOk=x=>typeof x==='string'&&(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)||/^daily-[0-9]{1,9}$/.test(x));
const short=(x,n)=>typeof x==='string'&&x.trim()&&x.length<=n&&!/\x00/.test(x);
const dbOf=e=>{if(!e.DB)err('Chưa có binding DB.',503);return e.DB};
const safeId=x=>{if(!idOk(x))err('ID không hợp lệ.');return x};
const def=(id,op,deps=[])=>({id,op,deps});
export const workflows={
 evolution:[def('observe','observe'),def('skills','skills'),def('knowledge','knowledge'),def('diagnose','diagnose',['observe']),def('plan','plan',['diagnose','skills','knowledge'])],
 research:[def('observe','observe'),def('diagnose','diagnose',['observe']),def('research','research',['diagnose']),def('plan','plan',['diagnose','research']),def('advice','advice',['plan','diagnose'])],
 agent:[def('observe','observe'),def('memory','memory'),def('diagnose','diagnose',['observe']),def('planner','agent-plan',['diagnose','memory']),def('reviewer','agent-review',['planner','diagnose']),def('synthesis','agent-final',['planner','reviewer','diagnose'])],
 quality:[def('observe','observe'),def('diagnose','diagnose',['observe']),def('skills','skills'),def('knowledge','knowledge'),def('plan','plan',['diagnose','skills','knowledge'])]
};
const types=new Set(['observe','skills','knowledge','diagnose','plan','research','advice','memory','agent-plan','agent-review','agent-final']);
const external=new Set(['research','advice','agent-plan','agent-review','agent-final']);
const needs={diagnose:['observe'],plan:['diagnose'],research:['diagnose'],advice:['diagnose','plan'],'agent-plan':['diagnose','memory'],'agent-review':['agent-plan','diagnose'],'agent-final':['agent-plan','agent-review','diagnose']};
export function validateGraph(input){
 if(!Array.isArray(input)||!input.length||input.length>12)err('DAG cần 1–12 bước.');
 const ids=new Map(),ops=new Set();const nodes=input.map(n=>{if(!n||!short(n.id,40)||!/^[a-z][a-z0-9_-]*$/.test(n.id)||ids.has(n.id)||!types.has(n.op)||ops.has(n.op)||!Array.isArray(n.deps)||n.deps.length>10||new Set(n.deps).size!==n.deps.length||n.deps.some(x=>!short(x,40)))err('Node, operation hoặc dependency không hợp lệ.');const x={id:n.id,op:n.op,deps:[...n.deps],status:'queued',attempts:0};ids.set(n.id,x);ops.add(n.op);return x;});
 const done=new Set(),visiting=new Set();const visit=n=>{if(visiting.has(n.id))err('DAG có vòng lặp.');if(done.has(n.id))return;visiting.add(n.id);for(const d of n.deps){if(!ids.has(d))err('Dependency không tồn tại.');visit(ids.get(d));}visiting.delete(n.id);done.add(n.id);};for(const n of nodes){visit(n);for(const required of needs[n.op]||[])if(!n.deps.some(d=>ids.get(d)?.op===required))err(`${n.op} cần dependency ${required}.`);}return nodes;
}
function encode(s){const x=JSON.stringify(s);if(new TextEncoder().encode(x).length>MAX_STATE)err('Checkpoint vượt giới hạn.',413);return x;}
const publicRow=r=>({id:r.id,created:r.created,updated:r.updated,rev:r.rev,status:r.status,lease:r.lease,background:!!r.background,...JSON.parse(r.state)});
async function row(env,owner,id){const r=await first(dbOf(env),`SELECT * FROM ${T} WHERE owner=? AND id=?`,owner,safeId(id));if(!r)err('Không tìm thấy workflow.',404);return r;}
export async function get102(env,o,id){return publicRow(await row(env,o,id));}
export async function list102(env,o){return (await all(dbOf(env),`SELECT id,created,updated,rev,status,background FROM ${T} WHERE owner=? ORDER BY updated DESC LIMIT 40`,o));}
export async function create102(env,o,b){
 const id=safeId(b.id),profile=b.nodes?'custom':b.profile||'evolution';if(!['custom',...Object.keys(workflows)].includes(profile))err('Profile không hợp lệ.');const nodes=validateGraph(b.nodes??workflows[profile]);if(nodes.some(n=>external.has(n.op))&&b.confirmExternal!==true)err('Cần xác nhận gọi AI / GitHub.');
 if(b.background===true&&nodes.some(n=>external.has(n.op)))err('Lịch nền chỉ chạy các bước local không gọi dịch vụ ngoài.');
 const now=Date.now(),s={profile,nodes,createdWith:'v102',externalApproved:b.confirmExternal===true};
 await run(dbOf(env),`INSERT OR IGNORE INTO ${T}(owner,id,created,updated,rev,status,lease,background,state) VALUES(?,?,?,?,0,'queued',0,?,?)`,o,id,now,now,b.background===true?1:0,encode(s));return get102(env,o,id);
}
async function inventory(env){let r;try{r=await first(dbOf(env),'SELECT COUNT(*) AS total,SUM(CASE WHEN enabled=1 THEN 1 ELSE 0 END) AS enabled FROM skills');}catch(e){if(/no such table/i.test(String(e)))return {available:false,note:'Skill registry chưa có schema.'};throw e;}return {total:Number(r?.total)||0,enabled:Number(r?.enabled)||0,note:'Registry counts, not skill quality.'};}
async function knowledge(env,o){const db=dbOf(env);let p;try{p=await first(db,'SELECT COUNT(*) AS n FROM ark65_projects WHERE owner=?',o);}catch(e){if(/no such table/i.test(String(e)))return {available:false};throw e;}let f=await first(db,'SELECT COUNT(*) AS n FROM ark65_files WHERE owner=?',o);let c=await first(db,'SELECT COUNT(*) AS n FROM ark66_chunks c JOIN ark65_files f ON f.id=c.file_id AND f.owner=c.owner AND f.project_id=c.project_id AND f.rev=c.rev WHERE c.owner=?',o);return {available:true,projects:Number(p?.n)||0,files:Number(f?.n)||0,currentChunks:Number(c?.n)||0,note:'D1 only; use RAG reconciliation for Vectorize.'};}
const resultOf=(s,n,op)=>s.nodes.find(x=>x.op===op&&n.deps.includes(x.id)&&x.status==='done')?.result;
export async function execute102(env,o,s,n,adapters={}){switch(n.op){
 case 'observe':return observe101(env);
 case 'memory':{const {lessons104}=await import('./operations-v104.js');const verified=await lessons104(env,o);return {lessons:[...verified.map(x=>({lesson:x.lesson,evidence:`CI ${x.repository} PR #${x.pr}, run ${x.run_id}, attempt ${x.attempt}`,commit:x.commit_sha,verification:'trusted-ci-observation-plus-admin-lesson'})),...(await lessons102(env,o)).slice(0,5).map(x=>({lesson:x.lesson,evidence:x.evidence,commit:x.commit_sha,verification:'admin-attested'}))].slice(0,5)};}
 case 'agent-plan':case 'agent-review':case 'agent-final':{if(!s.externalApproved||!adapters.agent)err('Agent chưa được cấp quyền hoặc adapter chưa cấu hình.',503);const context=s.nodes.filter(x=>n.deps.includes(x.id)&&x.status==='done').map(x=>({role:x.op,result:x.result}));return adapters.agent(n.op,context);}
 case 'skills':return inventory(env);
 case 'knowledge':return knowledge(env,o);
 case 'diagnose':return {findings:diagnose101(resultOf(s,n,'observe'))};
 case 'research':if(!s.externalApproved||!adapters.research)err('Research chưa được cấp quyền hoặc adapter chưa cấu hình.',503);return adapters.research(resultOf(s,n,'diagnose').findings);
 case 'plan':return {...plan101(resultOf(s,n,'diagnose').findings),inventory:resultOf(s,n,'skills')||null,knowledge:resultOf(s,n,'knowledge')||null,research:resultOf(s,n,'research')||null};
 case 'advice':if(!s.externalApproved||!adapters.advice)err('Model chưa được cấp quyền hoặc adapter chưa cấu hình.',503);return adapters.advice(resultOf(s,n,'diagnose').findings);
 default:err('Operation không hỗ trợ.');}}
export async function advance102(env,o,id,adapters={},clock=Date.now){
 const db=dbOf(env),r=await row(env,o,id),now=clock();if(['done','cancelled','expired'].includes(r.status))return publicRow(r);if(now-r.created>ttl){await run(db,`UPDATE ${T} SET status='expired',lease=0,rev=rev+1,updated=? WHERE owner=? AND id=? AND rev=?`,now,o,id,r.rev);return get102(env,o,id);}if(r.lease>now)err('Workflow đang được xử lý.',409);
 const s=JSON.parse(r.state);for(const n of s.nodes){if(n.status==='running'){n.status=n.attempts>=3?'failed':'queued';n.error='Lease hết hạn; checkpoint chưa hoàn thành.';}}
 const ready=s.nodes.filter(n=>['queued','failed'].includes(n.status)&&n.attempts<3&&n.deps.every(d=>s.nodes.find(x=>x.id===d)?.status==='done'));
 // Independent read-only nodes can execute in parallel. External model calls never share a batch.
 const batch=ready[0]&&external.has(ready[0].op)?ready.slice(0,1):ready.filter(n=>!external.has(n.op)).slice(0,2);
 if(!batch.length){const status=s.nodes.every(n=>n.status==='done')?'done':'failed';await run(db,`UPDATE ${T} SET state=?,status=?,lease=0,rev=rev+1,updated=? WHERE owner=? AND id=? AND rev=?`,encode(s),status,now,o,id,r.rev);return get102(env,o,id);}
 for(const n of batch){n.status='running';n.attempts++;delete n.error;}
 const claim=await run(db,`UPDATE ${T} SET state=?,status='running',lease=?,updated=?,rev=rev+1 WHERE owner=? AND id=? AND rev=? AND lease<=? AND status NOT IN ('cancelled','expired','done')`,encode(s),now+leaseMs,now,o,id,r.rev,now);if(!changes(claim))err('Checkpoint thay đổi, tải lại.',409);
 await Promise.all(batch.map(async n=>{try{const result=await execute102(env,o,s,n,adapters);if(JSON.stringify(result??null).length>42000)err('Kết quả bước quá lớn.',413);n.result=result;n.status='done';}catch(e){n.status='failed';n.error=e instanceof AutonomyError?e.message:'Bước chưa hoàn thành; kiểm tra binding/schema/provider.';}}));
 let status=s.nodes.every(n=>n.status==='done')?'done':'queued';let payload;try{payload=encode(s);}catch{for(const n of batch){delete n.result;n.status='failed';n.error='Checkpoint vượt giới hạn.';}status='failed';payload=encode(s);}
 await run(db,`UPDATE ${T} SET state=?,status=?,lease=0,updated=?,rev=rev+1 WHERE owner=? AND id=? AND rev=? AND status='running'`,payload,status,clock(),o,id,r.rev+1);return get102(env,o,id);
}
export async function cancel102(env,o,id){await row(env,o,id);await run(dbOf(env),`UPDATE ${T} SET status='cancelled',lease=0,rev=rev+1,updated=? WHERE owner=? AND id=? AND status NOT IN ('done','cancelled','expired')`,Date.now(),o,id);return get102(env,o,id);}
export async function cron102(env){if(env.ARK102_AUTO_DAG!=='1')return {skipped:'disabled'};const o=String(env.ARK101_MONITOR_OWNER||'').trim().toLowerCase();if(!o||!String(env.ADMIN_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).includes(o))return {skipped:'owner'};const lock=await first(dbOf(env),'SELECT locked FROM ark_account_locks WHERE email=?',o);if(lock?.locked)return {skipped:'locked'};const id='daily-'+Math.floor(Date.now()/86400000);await create102(env,o,{id,background:true});const jobs=await all(dbOf(env),`SELECT id FROM ${T} WHERE owner=? AND background=1 AND status IN ('queued','running') AND lease<=? ORDER BY updated ASC LIMIT 2`,o,Date.now());return {runs:await Promise.allSettled(jobs.map(j=>advance102(env,o,j.id)))};}
// A human-reviewed lesson, not automatic model training or independent CI attestation.
export async function lesson102(env,o,b){if(b.confirm!==true||!short(b.lesson,2000)||!short(b.evidence,2000)||!/^[a-f0-9]{40}$|^[a-f0-9]{64}$/.test(b.commit||''))err('Cần lesson, commit và bằng chứng được Admin duyệt.');const r=await get102(env,o,b.run);if(r.status!=='done')err('Workflow chưa hoàn thành.',409);const id=crypto.randomUUID();await run(dbOf(env),'INSERT OR IGNORE INTO ark102_lessons(owner,id,created,run_id,commit_sha,evidence,lesson) VALUES(?,?,?,?,?,?,?)',o,id,Date.now(),r.id,b.commit,b.evidence,b.lesson);return {saved:true,verification:'admin_attested_not_independent_ci'};}
export async function lessons102(env,o){return all(dbOf(env),'SELECT id,created,run_id,commit_sha,evidence,lesson FROM ark102_lessons WHERE owner=? ORDER BY created DESC LIMIT 40',o);}
