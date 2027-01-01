// Public Pages route: authenticate at the existing session boundary. No bearer token forwarded.
import {requireWorkspaceAdmin,workspaceAuthError} from '../../lib/workspace-admin-v77.js';
const j=(x,status=200)=>Response.json(x,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function onRequestPost({request,env}){
 try{
  const u=new URL(request.url);
  if(request.headers.get('origin')!==u.origin||request.headers.get('sec-fetch-site')==='cross-site')return j({error:'Origin không hợp lệ.'},403);
  const gate=await requireWorkspaceAdmin(request,env);
  if(gate.status!==200)return j(workspaceAuthError(gate.status),gate.status);
  const user=gate.user;
  if(!env.ARK66_CLOUD||String(env.ARK66_SERVICE_SECRET||'').length<32)return j({error:'Chưa cấu hình service binding ARK66_CLOUD và secret V66.'},503);
  const raw=await request.text();if(raw.length>220000)return j({error:'Nội dung vượt giới hạn.'},413);
  let b;try{b=JSON.parse(raw)}catch{return j({error:'JSON không hợp lệ.'},400)}
  if(!b||typeof b!=='object'||Array.isArray(b))return j({error:'Body không hợp lệ.'},400);
  const r=await env.ARK66_CLOUD.fetch('https://ark66.internal/api',{method:'POST',headers:{'content-type':'application/json','x-ark66-secret':env.ARK66_SERVICE_SECRET},body:JSON.stringify({owner:user.email.toLowerCase(),admin:true,body:b})});
  return new Response(r.body,{status:r.status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
 }catch(e){console.warn('ARK66 bridge',e?.name||'Error');return j({error:'Không kết nối được Cloud Engine V66.'},503);}
}
