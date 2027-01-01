// Read-only evidence collection and durable planning. No model/tool execution or production writes.
const DAY=86400000, LEASE=120000, MAX_ATTEMPTS=3;
const TABLE='ark101_evolution_runs';
export class EvolutionError extends Error {constructor(message,status=400){super(message);this.status=status;}}
const fail=(message,status)=>{throw new EvolutionError(message,status)};
const first=(db,sql,...args)=>db.prepare(sql).bind(...args).first();
const all=async(db,sql,...args)=>(await db.prepare(sql).bind(...args).all()).results||[];
const run=(db,sql,...args)=>db.prepare(sql).bind(...args).run();
const changed=r=>Number(r?.meta?.changes||0);
const validId=id=>typeof id==='string'&&/^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|cron-[0-9]{1,9})$/.test(id);
const number=v=>Math.max(0,Number(v)||0);
const requiredDb=env=>{if(!env.DB)fail('Chưa có binding DB.',503);return env.DB};
const checkedId=id=>{if(!validId(id))fail('ID không hợp lệ.');return id};
const getRow=async(db,owner,id)=>{const row=await first(db,`SELECT * FROM ${TABLE} WHERE owner=? AND id=?`,owner,checkedId(id));if(!row)fail('Không tìm thấy lượt phân tích.',404);return row;};
const detail=row=>({id:row.id,origin:row.origin,created:row.created,updated:row.updated,stage:row.stage,status:row.status,revision:row.revision,attempts:row.attempts,leaseUntil:row.lease_until,adviceAttempts:row.advice_attempts,adviceLeaseUntil:row.advice_lease_until,error:row.error,checkpoint:JSON.parse(row.checkpoint)});
const present=env=>({database:!!env.DB,cloudBinding:!!env.ARK66_CLOUD,vectorBinding:!!env.VECTOR,aiBinding:!!env.AI,dataConfigured:!!env.ARK74_DATA_SERVICE_URL&&String(env.ARK74_DATA_SERVICE_TOKEN||'').length>=32,auditConfigured:!!env.ARK101_AUDIT_URL&&String(env.ARK101_AUDIT_TOKEN||'').length>=32,scheduledConfigured:env.ARK101_AUTO_MONITOR==='1'&&!!env.ARK101_MONITOR_OWNER});
export async function status101(env){const bindings=present(env);let schema=false;try{if(env.DB){await first(env.DB,`SELECT id FROM ${TABLE} LIMIT 1`);schema=true;}}catch{}return {schema,bindings,note:'Binding/configuration only; not a live provider or server health check.'}}
export async function observe101(env,now=Date.now()){
 const db=requiredDb(env);const rows=await all(db,`SELECT CASE WHEN task IN ('chat','code','image','video','film','ui','documents','data','marketing','audio','research','library','summarize','agent','self-review','self_review','review','patch','models','web','pptx','pdf','website','studio') THEN task ELSE 'other' END AS task, CASE WHEN ts>=? THEN 'recent' ELSE 'previous' END AS period, COUNT(*) AS n, SUM(CASE WHEN ok=0 OR status>=400 THEN 1 ELSE 0 END) AS failed, CAST(AVG(CASE WHEN ms>=0 THEN ms END) AS INTEGER) AS mean_ms FROM usage WHERE ts>=? AND ts<=? GROUP BY 1,2 ORDER BY 1,2`,now-7*DAY,now-14*DAY,now);
 const groups={};for(const r of rows){const n=number(r.n),failed=Math.min(n,number(r.failed));(groups[r.task]??={})[r.period]={n,failed,meanMs:r.mean_ms==null?null:number(r.mean_ms),failureRate:n?Math.round(failed/n*10000)/100:null};}
 return {at:now,windowDays:7,groups,bindings:present(env),scope:'Aggregate HTTP usage only; no prompts, raw logs, identities, keys or root-cause claims. Binding presence differs between Pages and Worker.'};
}
export function diagnose101(observation,audit=null){
 const findings=[];for(const [task,g] of Object.entries(observation.groups||{})){
  const r=g.recent,p=g.previous;if(!r||r.n<10)continue;
  if(r.failureRate>=10)findings.push({key:'error:'+task,severity:r.failureRate>=30?'high':'medium',task,evidence:`${r.failed}/${r.n} HTTP requests failed (${r.failureRate}%)`,action:'Trace representative failures; reproduce before changing code.'});
  if(p?.n>=10&&r.failureRate-p.failureRate>=10)findings.push({key:'regression:'+task,severity:'high',task,evidence:`Failure rate ${p.failureRate}% -> ${r.failureRate}%`,action:'Compare release history and isolate a failing regression test.'});
  if(p?.n>=10&&p.meanMs>0&&r.meanMs>=p.meanMs*1.5&&r.meanMs-p.meanMs>=250)findings.push({key:'latency:'+task,severity:'medium',task,evidence:`Mean ${p.meanMs} -> ${r.meanMs} ms`,action:'Measure p95 and provider latency before optimizing.'});
 }
 if(!Object.values(observation.groups||{}).some(g=>g.recent?.n>=10))findings.push({key:'sample',severity:'info',task:'monitoring',evidence:'No task has at least 10 recent requests.',action:'Collect representative usage and independent smoke/evaluation evidence.'});
 if(audit){if(audit.syntaxFailed)findings.push({key:'syntax',severity:'high',task:'source',evidence:`${audit.syntaxFailed} syntax failure(s) in ${audit.syntaxChecked} checked files; commit ${audit.commit}`,action:'Review the audit report and reproduce each failing parser check.'});if(audit.syntaxSkipped)findings.push({key:'coverage',severity:'info',task:'source',evidence:`${audit.syntaxSkipped} eligible source files not syntax-checked.`,action:'Complete coverage with the pinned runtime and CI.'});}
 return findings.sort((a,b)=>({high:0,medium:1,info:2}[a.severity]-{high:0,medium:1,info:2}[b.severity])||a.key.localeCompare(b.key)).slice(0,60);
}
export function plan101(findings){return {mode:'supervised',candidates:findings.map((f,i)=>({id:`candidate-${i+1}`,finding:f.key,priority:f.severity,work:f.action,acceptance:['Reproduce evidence with a versioned baseline','Review minimal diff on a development branch','Run existing regression, security and independent review gates','No production deploy without explicit release approval']})),next:'Use existing ARK Evolution V86 for source-backed AI review/patch export. Source changes, sandbox execution, CI, PR, deployment and rollback are separate approved operations.',automaticCode:false,automaticDeployment:false};}
export function validateAudit101(input){
 if(!input||input.schema!=='ark-source-audit-v101'||!/^([0-9a-f]{40}|[0-9a-f]{64})$/.test(input.commit||''))fail('Báo cáo audit không hợp lệ.');
 const out={schema:input.schema,commit:input.commit};for(const k of ['files','bytes','syntaxChecked','syntaxFailed','syntaxSkipped']){const v=input[k];if(!Number.isSafeInteger(v)||v<0||v>1e12)fail('Số liệu audit không hợp lệ.');out[k]=v;}
 if(out.syntaxFailed>out.syntaxChecked||out.syntaxChecked+out.syntaxSkipped>out.files)fail('Số liệu kiểm tra không nhất quán.');
 // Never persist source text, arbitrary logs, credentials, or model-provided instructions.
 const source=Array.isArray(input.failures)?input.failures:[];out.failures=source.slice(0,30).map(f=>{if(typeof f?.path!=='string'||f.path.length>180||!/^[-a-zA-Z0-9_./ ]+$/.test(f.path)||f.path.startsWith('/')||f.path.split('/').some(p=>p==='..'||p.startsWith('.'))||!['js','python'].includes(f.kind))fail('Đường dẫn audit không hợp lệ.');return {path:f.path,kind:f.kind};});
 if(out.failures.length>out.syntaxFailed)fail('Danh sách lỗi audit không nhất quán.');return out;
}
export async function list101(env,owner){const rows=await all(requiredDb(env),`SELECT id,origin,created,updated,stage,status,revision,attempts,lease_until,error FROM ${TABLE} WHERE owner=? ORDER BY updated DESC,id DESC LIMIT 30`,owner);return rows.map(({lease_until,...r})=>({...r,leaseUntil:lease_until}));}
export async function create101(env,owner,id,origin='manual',now=Date.now()){
 const db=requiredDb(env);checkedId(id);if(origin==='manual'&&id.startsWith('cron-'))fail('ID thủ công không hợp lệ.');
 // A bounded queue; cancelled/review jobs are not active. Same ID is safe to retry.
 await run(db,`INSERT OR IGNORE INTO ${TABLE}(owner,id,origin,created,updated) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM ${TABLE} WHERE owner=? AND status IN ('queued','running','failed'))<10`,owner,id,origin,now,now,owner);
 const r=await first(db,`SELECT * FROM ${TABLE} WHERE owner=? AND id=?`,owner,id);if(!r)fail('Đang có quá nhiều lượt chưa kết thúc. Hủy hoặc hoàn thành lượt cũ.',429);return detail(r);
}
export async function advance101(env,owner,id,now=Date.now()){
 const db=requiredDb(env),r=await getRow(db,owner,id);if(['review','cancelled'].includes(r.status))return detail(r);
 if(r.attempts>=MAX_ATTEMPTS)fail('Đã đạt giới hạn thử lại; hủy và kiểm tra nguyên nhân trước khi tạo lượt mới.',409);
 const claimed=await run(db,`UPDATE ${TABLE} SET status='running',revision=revision+1,attempts=attempts+1,lease_until=?,updated=?,error='' WHERE owner=? AND id=? AND revision=? AND status IN ('queued','failed','running') AND lease_until<=?`,now+LEASE,now,owner,id,r.revision,now);
 if(!changed(claimed))fail('Lượt đang chạy hoặc trạng thái đã thay đổi. Tải lại.',409);
 const revision=r.revision+1;try{
  const cp=JSON.parse(r.checkpoint);if(r.stage===0)cp.observation=await observe101(env,now);else if(r.stage===1)cp.findings=diagnose101(cp.observation,cp.audit);else if(r.stage===2)cp.plan=plan101(cp.findings);else fail('Checkpoint không hợp lệ.',409);
  const stage=r.stage+1,done=stage===3?'review':'queued';
  const saved=await run(db,`UPDATE ${TABLE} SET stage=?,status=?,checkpoint=?,attempts=0,lease_until=0,revision=revision+1,updated=? WHERE owner=? AND id=? AND revision=? AND status='running'`,stage,done,JSON.stringify(cp),Date.now(),owner,id,revision);
  if(!changed(saved))fail('Lượt đã bị hủy hoặc thay đổi; kết quả cũ không được lưu.',409);
  return detail(await getRow(db,owner,id));
 }catch(e){await run(db,`UPDATE ${TABLE} SET status='failed',error=?,lease_until=0,revision=revision+1,updated=? WHERE owner=? AND id=? AND revision=? AND status='running'`,'Không hoàn thành bước. Kiểm tra bảng usage, DB và log Worker.',Date.now(),owner,id,revision).catch(()=>{});if(e instanceof EvolutionError)throw e;fail('Không hoàn thành bước. Kiểm tra DB và schema usage.',503);}
}
export async function cancel101(env,owner,id,now=Date.now()){
 const db=requiredDb(env),r=await getRow(db,owner,id);if(r.status==='review'||r.status==='cancelled')return detail(r);
 await run(db,`UPDATE ${TABLE} SET status='cancelled',lease_until=0,revision=revision+1,updated=? WHERE owner=? AND id=? AND status IN ('queued','running','failed')`,now,owner,id);return detail(await getRow(db,owner,id));
}
export async function attachAudit101(env,owner,id,input,source='local'){
 const db=requiredDb(env),r=await getRow(db,owner,id);if(r.status!=='review')fail('Hoàn thành 3 bước trước khi gắn audit.',409);if(r.advice_lease_until>Date.now())fail('Đang có lượt tư vấn AI, chờ hoàn thành.',409);
 const audit=validateAudit101(input),cp=JSON.parse(r.checkpoint);cp.audit=audit;cp.auditSource=source;delete cp.advice;cp.findings=diagnose101(cp.observation,audit);cp.plan=plan101(cp.findings);
 const saved=await run(db,`UPDATE ${TABLE} SET checkpoint=?,updated=?,revision=revision+1 WHERE owner=? AND id=? AND revision=? AND status='review' AND advice_lease_until<=?`,JSON.stringify(cp),Date.now(),owner,id,r.revision,Date.now());if(!changed(saved))fail('Lượt đã thay đổi; tải lại.',409);return detail(await getRow(db,owner,id));
}
export async function get101(env,owner,id){return detail(await getRow(requiredDb(env),owner,id));}
export async function cron101(env,now=Date.now()){
 if(env.ARK101_AUTO_MONITOR!=='1')return {skipped:'disabled'};
 const owner=String(env.ARK101_MONITOR_OWNER||'').trim().toLowerCase(),admins=String(env.ADMIN_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
 if(!owner||!admins.includes(owner)||!env.DB)return {skipped:'invalid admin configuration'};
 // Fail closed if lock schema cannot be read; never bypass a locked account.
 try{const lock=await first(env.DB,'SELECT locked FROM ark_account_locks WHERE email=?',owner);if(lock?.locked)return {skipped:'locked'};
 const id='cron-'+Math.floor(now/DAY);let job=await create101(env,owner,id,'cron',now);
 for(let i=0;i<3&&!['review','cancelled'].includes(job.status)&&job.attempts<MAX_ATTEMPTS;i++)job=await advance101(env,owner,id,Date.now());return {status:job.status,id:job.id};
 }catch(e){console.warn('ARK101 scheduled monitor:',e instanceof EvolutionError?e.status:'database');return {skipped:'unavailable or busy'};}
}

export function validateAdvice101(result,findings){
 if(!result||!Array.isArray(result.suggestions)||!result.suggestions.length)fail('AI không trả đúng schema đề xuất.',502);
 const allowed=new Set(findings.map(f=>f.key)),seen=new Set(),items=[];
 const clean=(v,max)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,max):'';
 for(const item of result.suggestions.slice(0,6)){if(!allowed.has(item?.finding)||seen.has(item.finding))continue;
 const hypothesis=clean(item.hypothesis,500),investigation=clean(item.investigation,500),acceptance=clean(item.acceptance,300);if(!hypothesis||!investigation||!acceptance)continue;seen.add(item.finding);items.push({finding:item.finding,hypothesis,investigation,acceptance});}
 if(!items.length)fail('AI không đưa ra đề xuất gắn với bằng chứng đã lưu.',502);return items;
}
export async function advise101(env,owner,id,advisor,now=Date.now()){
 const db=requiredDb(env),r=await getRow(db,owner,id),cp=JSON.parse(r.checkpoint);
 if(r.status!=='review'||!cp.findings?.length)fail('Cần kế hoạch có phát hiện để AI phân tích.',409);
 if(cp.advice)return detail(r);if(r.advice_attempts>=2)fail('Đã hết lượt tư vấn kỹ thuật cho checkpoint này.',409);
 const claimed=await run(db,`UPDATE ${TABLE} SET advice_attempts=advice_attempts+1,advice_lease_until=?,revision=revision+1,updated=? WHERE owner=? AND id=? AND revision=? AND status='review' AND advice_lease_until<=?`,now+120000,now,owner,id,r.revision,now);
 if(!changed(claimed))fail('Đang tư vấn hoặc checkpoint đã thay đổi.',409);
 const rev=r.revision+1;
 try{const answer=await advisor(cp.findings.slice(0,15));const suggestions=validateAdvice101(answer,cp.findings);cp.advice={verification:'unverified_ai_suggestions',at:Date.now(),model:String(answer.model||'configured model').slice(0,160),suggestions};
 const saved=await run(db,`UPDATE ${TABLE} SET checkpoint=?,advice_lease_until=0,updated=?,revision=revision+1 WHERE owner=? AND id=? AND revision=? AND status='review'`,JSON.stringify(cp),Date.now(),owner,id,rev);if(!changed(saved))fail('Checkpoint đã thay đổi, bỏ kết quả cũ.',409);return detail(await getRow(db,owner,id));
 }catch(e){await run(db,`UPDATE ${TABLE} SET advice_lease_until=0,revision=revision+1,updated=? WHERE owner=? AND id=? AND revision=?`,Date.now(),owner,id,rev).catch(()=>{});if(e instanceof EvolutionError)throw e;fail('Model chưa trả đề xuất hợp lệ; xem cấu hình model và thử lại.',502);}
}
