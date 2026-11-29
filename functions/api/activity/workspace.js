/* ARK AUDIT WORKSPACE V12 - authenticated, D1 persistent and server-classified. */
import { verifyGoogle, isAdmin } from '../../../lib/auth.js';
import { userFromAdminCookie } from '../../../lib/admin-session.js';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const actions=new Set(['notebook.rename','notebook.delete','notebook.download','notebook.upload','notebook.upload_error','notebook.preview','notebook.preview_error','notebook.open','notebook.folder_toggle','notebook.check','notebook.run','notebook.run_requested','notebook.check_requested','notebook.runner_unavailable','notebook.error','notebook.toolbar_click','notebook.change_language','notebook.run_all_click','notebook.preview_expand','notebook.preview_collapse','notebook.preview_resize','ui.unhandled_error']);
const allowDetail=new Set(['mode','kind','id','files','links','calls','source','tool','folder']);
export async function onRequestPost({request,env}){
  const url=new URL(request.url);if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return reply({error:'Origin không hợp lệ'},403);
  if(Number(request.headers.get('content-length')||0)>4096)return reply({error:'Payload quá lớn'},413);
  let body;
  try{const raw=await request.text();if(raw.length>4096)return reply({error:'Payload quá lớn'},413);body=JSON.parse(raw);}catch{return reply({error:'JSON không hợp lệ'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body))return reply({error:'Payload không hợp lệ'},400);
  const surface=body.surface==='admin'?'admin':body.surface==='user'?'user':null;
  if(!surface||!actions.has(body.action)||!['ok','error'].includes(body.status))return reply({error:'Action/trạng thái không hợp lệ'},400);
  const gid=request.headers.get('x-google-id')||'';
  const verified=gid?await verifyGoogle(gid,env).catch(()=>null):null;
  const user=verified||(surface==='admin'?await userFromAdminCookie(request,env).catch(()=>null):null);
  if(!user?.email)return reply({error:'Chưa xác thực người dùng'},401);
  if(surface==='admin'&&!isAdmin(user,env))return reply({error:'Không có quyền Admin'},403);
  if(!env.DB)return reply({error:'Chưa cấu hình binding DB'},503);
  const detail={surface};
  if(body.detail&&typeof body.detail==='object'&&!Array.isArray(body.detail)){
    for(const [key,val] of Object.entries(body.detail).slice(0,20)){
      if(!allowDetail.has(key))continue;
      if(typeof val==='string'&&/^[a-zA-Z0-9._:-]{1,50}$/.test(val))detail[key]=val;
      else if(typeof val==='boolean')detail[key]=val;
      else if(typeof val==='number'&&Number.isFinite(val))detail[key]=Math.max(0,Math.min(10000,Math.trunc(val)));
    }
  }
  const category=surface==='admin'?'log_system':'log_user';
  try{
    await env.DB.prepare('INSERT INTO ark_activity (ts,category,actor,action,status,trace_id,duration_ms,detail) VALUES (?,?,?,?,?,?,?,?)').bind(Date.now(),category,String(user.email).toLowerCase(),body.action,body.status,null,null,JSON.stringify(detail)).run();
    return reply({ok:true,persisted:true,category},201);
  }catch(e){console.warn('[ARK V12] D1 workspace audit insert failed:',String(e?.message||e).slice(0,150));return reply({error:'Không thể ghi bảng ark_activity. Kiểm tra migration và DB binding.'},503);}
}
