// ARK_COMPLETION_ROUTE_V1 - bounded durable (D1 checkpoint) human-triggered Agent Loop.
// One HTTP request performs at most one model attempt. No hidden background promises.
import { verifyGoogle } from '../../lib/auth.js';
import { onRequestPost as runExistingGenerate } from './generate.js';
import { parseFiles } from '../../lib/gen/common.js';
import { normalizeJob, buildPrompt, chooseGenerateMode, checkResult, safeText,
  MAX_ATTEMPTS, SECRET_RE } from '../../lib/gen/ark-completion-core.mjs';
const J=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const now=()=>Date.now();
const ERROR_CAP=650;
function requestOriginOk(request){
  const o=request.headers.get('origin'); const site=request.headers.get('sec-fetch-site');
  return (!o||o===new URL(request.url).origin) && site!=='cross-site';
}
async function identify(request,env){
  // User jobs require Google verification. The 7-day Admin cookie is handled separately by /api/admin/*.
  const bearer=request.headers.get('x-google-id')||'';
  if(!bearer) return null;
  const user=await verifyGoogle(bearer,env).catch(()=>null);
  return user?.email ? user.email.toLowerCase() : null;
}
function publicJob(r){
  if(!r)return null;
  let requirements=[], quality={}, result=null;
  try{requirements=JSON.parse(r.requirements_json||'[]');}catch{}
  try{quality=JSON.parse(r.quality_json||'{}');}catch{}
  try{result=r.result_json?JSON.parse(r.result_json):null;}catch{}
  return {id:r.id,mode:r.mode,prompt:r.prompt,requirements,attempts:r.attempts,
    maxAttempts:r.max_attempts,spentMs:r.spent_ms||0,leaseUntil:r.lease_until||0,status:r.status,lastFeedback:r.last_feedback,
    result,quality,createdAt:r.created_at,updatedAt:r.updated_at,
    maxRuntimeMs:r.max_runtime_ms};
}
async function job(env,id,owner){
  return env.DB.prepare('SELECT * FROM ark_completion_jobs WHERE id=? AND owner=?').bind(id,owner).first();
}
async function audit(env,row,number,state,model,feedback,ms){
  await env.DB.prepare('INSERT OR IGNORE INTO ark_completion_attempts(job_id,owner,number,status,used_model,feedback,duration_ms,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(row.id,row.owner,number,state,safeText(model,150),safeText(feedback,ERROR_CAP),ms,now()).run().catch(e=>console.warn('[ARK Completion] Could not record attempt',e?.name));
}
function safeFailure(error) {
  const str=String(error?.message||error||'Lỗi không xác định');
  return str.replace(/(?:sk-proj-|sk_live_|ghp_|github_pat_)[a-z0-9_-]+/gi,'[REDACTED]').slice(0,ERROR_CAP);
}
function detectFatalAuth(http,content){return http===401||http===403||/phiên admin|cần đăng nhập|not authorized|forbidden/i.test(String(content||''));}
function adapterPayload(row){
  const mode=chooseGenerateMode(row.mode);
  if(!mode)return null;
  const req=JSON.parse(row.requirements_json||'[]');
  const prompt=buildPrompt({prompt:row.prompt,requirements:req,context:row.context_text,last_feedback:row.last_feedback});
  let previousFiles=[];try{const prev=JSON.parse(row.result_json||'{}');if(Array.isArray(prev.files))previousFiles=prev.files.slice(0,40).filter(f=>f&&typeof f.path==='string'&&typeof f.content==='string');}catch{}
  if(row.mode==='website')return {mode:'code',prompt:`Hãy xuất các file đầy đủ của một website chạy được, HTML/CSS/JS và README.md. ${prompt}`,stack:row.stack||'HTML CSS JavaScript',codeFiles:previousFiles,stream:false};
  if(row.mode==='research')return {mode:'chat',prompt:`Nghiên cứu dựa trên thông tin có kiểm chứng, trích dẫn nguồn khi có công cụ tìm kiếm. Không bịa URL. ${prompt}`,web:true,stream:false};
  if(row.mode==='video')return {mode:'video-plan',prompt,n:4,sec:8,aspect:'16:9'};
  if(row.mode==='film')return {mode:'film-script',prompt,script:prompt,n:4,sec:8,aspect:'16:9'};
  return {mode,prompt,stack:row.stack||'',codeFiles:row.mode==='code'?previousFiles:[],stream:false};
}
async function issueGenerate(ctx,owner,row){
  const payload=adapterPayload(row);
  if(!payload)return {status:422,data:{error:'Chế độ này cần adapter chuyên biệt.'}};
  // Invoke existing protected generator; do not call arbitrary URLs, eval code or impersonate a user.
  const headers=new Headers({'content-type':'application/json','x-google-id':ctx.request.headers.get('x-google-id')||''});
  const request=new Request(new URL('/api/generate',ctx.request.url),{method:'POST',headers,body:JSON.stringify(payload)});
  const res=await runExistingGenerate({request,env:ctx.env,waitUntil:ctx.waitUntil?.bind(ctx)});
  const type=(res.headers.get('content-type')||'').toLowerCase();
  const raw=await res.text();
  if(raw.length>240000)return {status:413,data:{error:'Đầu ra vượt giới hạn lưu D1 (240 KB). Cần chuyển tệp lớn sang R2 hoặc xuất tại tab gốc.'}};
  if(type.includes('ndjson')||type.includes('event-stream')){
    // A fallback Agent may produce NDJSON even when stream=false. Consume only completed streams.
    let end=false,output='',streamError='';
    for(const line of raw.split(/\r?\n/)){
      const value=line.startsWith('data:')?line.slice(5).trim():line.trim();
      if(!value||value==='[DONE]')continue;
      let ev;try{ev=JSON.parse(value);}catch{continue;}
      if(ev.t==='end'||ev.type==='end')end=true;
      if(ev.t==='err'||ev.t==='error'||ev.type==='error')streamError=safeText(ev.message||ev.d||ev.error,220);
      if(ev.t==='d'||ev.t==='delta'||ev.type==='delta')output+=String(ev.d||ev.text||'');
    }
    if(streamError)return {status:502,data:{error:'Agent stream thất bại: '+streamError}};
    if(!end)return {status:502,data:{error:'Stream chưa có sự kiện end, không nhận kết quả dở dang.'}};
    if(row.mode==='code'||row.mode==='website') {
      const result=parseFiles(output);
      return {status:res.status,data:{files:result.files||[],notes:result.notes||'',usedModel:'agent-stream'}};
    }
    return {status:res.status,data:{text:output,usedModel:'agent-stream'}};
  }
  let data;
  try{data=JSON.parse(raw);}catch{return {status:502,data:{error:'API không trả JSON hợp lệ.'}};}
  return {status:res.status,data};
}
const allowed=['queued','running','passed','needs_review','needs_external','blocked','paused','cancelled'];
async function handleStep(ctx,row,owner){
  const t=now();
  if(!['queued','running'].includes(row.status))return J({ok:false,error:`Job đang ở trạng thái ${row.status}`,job:publicJob(row)},409);
  if(row.attempts>=row.max_attempts || Number(row.spent_ms||0)>=row.max_runtime_ms){
    await ctx.env.DB.prepare("UPDATE ark_completion_jobs SET status='blocked',last_feedback='Đạt giới hạn lượt hoặc thời gian',updated_at=? WHERE id=? AND owner=? AND status!='cancelled'")
      .bind(t,row.id,owner).run();
    return J({ok:true,job:publicJob(await job(ctx.env,row.id,owner))});
  }
  if(row.status==='running'&&row.lease_until>t)return J({ok:false,error:'Tác vụ đang được một request khác xử lý. Hãy truy vấn trạng thái sau.',job:publicJob(row)},409);
  const result=await ctx.env.DB.prepare("UPDATE ark_completion_jobs SET status='running',lease_until=?,updated_at=? WHERE id=? AND owner=? AND (status='queued' OR (status='running' AND lease_until<?))")
    .bind(t+180000,t,row.id,owner,t).run();
  if(!(result.meta?.changes>0))return J({ok:false,error:'Job đã có request khác nhận xử lý.'},409);
  const number=row.attempts+1;
  let verdict,body=null,usedModel='',feedback='',actualStatus;
  try {
    const response=await issueGenerate(ctx,owner,row);
    body=response.data;
    usedModel=safeText(body?.usedModel,150);
    if(detectFatalAuth(response.status,body?.error)) {
      actualStatus='paused'; feedback='Phiên Google hết hạn/không được cấp quyền. Cần đăng nhập lại; không đổi model để vượt xác thực.';
      verdict={ok:false,status:'paused',failed:[feedback],advisory:[]};
    } else if(response.status>=400){
      feedback=safeFailure(body?.error||`API HTTP ${response.status}`);
      verdict={ok:false,status:'queued',failed:[feedback],advisory:[]};
    } else {
      verdict=checkResult(row.mode,body,JSON.parse(row.requirements_json||'[]'));
      feedback=verdict.failed.join(' | ')||verdict.advisory.join(' | ')||'Các tiêu chí máy kiểm tra được đã đạt.';
    }
  } catch(e) {
    feedback=safeFailure(e);
    verdict={ok:false,status:'queued',failed:[feedback],advisory:[]};
  }
  if(!actualStatus)actualStatus=verdict.status;
  if(actualStatus==='queued'&&(number>=row.max_attempts || Number(row.spent_ms||0)+(now()-t)>=row.max_runtime_ms))actualStatus='blocked';
  // Do not store large user artifacts or secret-looking values; block manual review when necessary.
  let resultJson='';
  if(body && responsePayloadSafe(body)) {
    const raw=JSON.stringify(body);if(raw.length<=180000)resultJson=raw;
    else if(verdict.ok){actualStatus='needs_external';feedback='Đầu ra vượt giới hạn lưu kết quả; cần dùng R2 để bàn giao.';}
  } else if(body && verdict.ok) {actualStatus='needs_review';feedback='Kết quả có nội dung giống bí mật; không lưu trong job. Cần xác minh thủ công.';}
  const updated=await ctx.env.DB.prepare('UPDATE ark_completion_jobs SET status=?,attempts=?,spent_ms=spent_ms+?,lease_until=0,last_feedback=?,quality_json=?,result_json=?,updated_at=? WHERE id=? AND owner=? AND status=\'running\'')
    .bind(actualStatus,number,now()-t,feedback.slice(0,1800),JSON.stringify(verdict).slice(0,4000),resultJson,now(),row.id,owner).run();
  await audit(ctx.env,row,number,actualStatus,usedModel,feedback,now()-t);
  if(!(updated.meta?.changes>0))return J({ok:true,job:publicJob(await job(ctx.env,row.id,owner)),warning:'Job được dừng/hủy khi API còn đang xử lý.'});
  return J({ok:true,job:publicJob(await job(ctx.env,row.id,owner)),model:usedModel});
}
function responsePayloadSafe(body){
  // Avoid persistently storing obviously credential-bearing outputs.
  return !SECRET_RE.test(JSON.stringify(body).slice(0,250000));
}
export async function onRequestPost(ctx){
  const {request,env}=ctx;
  if(!requestOriginOk(request))return J({error:'Origin không hợp lệ'},403);
  if(!env.DB)return J({error:'Chưa có D1 binding DB.'},503);
  const owner=await identify(request,env);
  if(!owner)return J({error:'Cần Google Sign-In hợp lệ để quản lý Agent Loop. Phiên Admin 7 ngày là cơ chế riêng.'},401);
  let body;
  try{const raw=await request.text();if(new TextEncoder().encode(raw).byteLength>270000)return J({error:'Payload vượt 270KB'},413);body=JSON.parse(raw);}
  catch{return J({error:'JSON không hợp lệ'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body))return J({error:'Body phải là object'},400);
  const action=safeText(body.action,30);
  // ARK_DIRECT_DISABLE_MANUAL
  if(['start','step','resume','approve'].includes(action))
    return J({
      error:'Agent Loop tự động; không cho phép chạy thủ công'
    },403);
  try{
    if(action==='start'){
      const input=normalizeJob(body); const stamp=now(); const id=crypto.randomUUID();
      const state=chooseGenerateMode(input.mode)?'queued':'needs_external';
      await env.DB.prepare('INSERT INTO ark_completion_jobs(id,owner,mode,prompt,requirements_json,context_text,stack,max_attempts,max_runtime_ms,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(id,owner,input.mode,input.prompt,JSON.stringify(input.requirements),input.context,input.stack,input.maxAttempts,input.maxRuntimeMs,state,stamp,stamp).run();
      return J({ok:true,job:publicJob(await job(env,id,owner))},201);
    }
    if(action==='list'){
      const list=await env.DB.prepare('SELECT * FROM ark_completion_jobs WHERE owner=? ORDER BY created_at DESC LIMIT 25').bind(owner).all();
      return J({ok:true,jobs:(list.results||[]).map(publicJob)});
    }
    const id=safeText(body.id,90);if(!/^[0-9a-f-]{36}$/.test(id))return J({error:'ID job không hợp lệ'},400);
    const row=await job(env,id,owner);if(!row)return J({error:'Không tìm thấy job hoặc không có quyền'},404);
    if(action==='status'){
      const attempts=await env.DB.prepare('SELECT number,status,used_model,feedback,duration_ms,created_at FROM ark_completion_attempts WHERE job_id=? AND owner=? ORDER BY number DESC LIMIT 20').bind(id,owner).all();
      return J({ok:true,job:publicJob(row),history:attempts.results||[]});
    }
    if(action==='step')return handleStep(ctx,row,owner);
    if(action==='cancel'){
      await env.DB.prepare("UPDATE ark_completion_jobs SET status='cancelled',updated_at=? WHERE id=? AND owner=? AND status NOT IN ('passed','cancelled')").bind(now(),id,owner).run();
    } else if(action==='resume'){
      if(!['paused','blocked','needs_review','needs_external'].includes(row.status))return J({error:'Trạng thái chưa thể tiếp tục, cần dừng/hủy request hiện tại.'},409);
      if(row.attempts>=MAX_ATTEMPTS)return J({error:'Đạt giới hạn bảo vệ 12 lượt. Hãy tạo job mới.'},409);
      if(Number(row.spent_ms||0)>=row.max_runtime_ms)return J({error:'Đã hết ngân sách thời gian xử lý. Hãy tạo job mới.'},409);
      const feedback=safeText(body.feedback,1200);
      if(row.status==='needs_external'&&!chooseGenerateMode(row.mode))return J({error:'Cần kết nối adapter chuyên biệt trước khi tiếp tục.'},409);
      const extra=Math.min(MAX_ATTEMPTS,Math.max(row.max_attempts,row.attempts+2));
      await env.DB.prepare("UPDATE ark_completion_jobs SET status='queued',last_feedback=?,max_attempts=?,updated_at=? WHERE id=? AND owner=?")
        .bind(feedback||row.last_feedback,extra,now(),id,owner).run();
    } else if(action==='approve'){
      if(row.status!=='needs_review'||!row.result_json)return J({error:'Chỉ duyệt khi đã có sản phẩm và đang chờ xác minh. Job cần adapter không thể duyệt giả.'},409);
      if(!body.confirmed || !safeText(body.evidence,300))return J({error:'Cần xác nhận đã kiểm thử và mô tả bằng chứng đạt.'},400);
      await env.DB.prepare("UPDATE ark_completion_jobs SET status='passed',last_feedback=?,updated_at=? WHERE id=? AND owner=?")
        .bind('Người dùng xác minh: '+safeText(body.evidence,300),now(),id,owner).run();
    } else return J({error:'Action không được hỗ trợ'},400);
    return J({ok:true,job:publicJob(await job(env,id,owner))});
  }catch(e){
    // Do not forward SQL/internal stack details in production.
    console.error('[ARK Completion]',action,e?.name||'Error');
    if(/Không|chưa|không|giới hạn|tối thiểu|bí mật|quá/i.test(String(e?.message||'')))return J({error:safeFailure(e)},400);
    return J({error:'Không xử lý được yêu cầu. Kiểm tra logs của Cloudflare.'},500);
  }
}
