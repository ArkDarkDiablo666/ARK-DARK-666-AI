// Public Pages route: authenticate at the existing session boundary. No bearer token forwarded.
import {verifyGoogle,isAdmin} from '../../lib/auth.js';
import {userFromAdminCookie} from '../../lib/admin-session.js';
const j=(x,status=200)=>Response.json(x,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function onRequestPost({request,env}){
 try{
  const u=new URL(request.url);
  if(request.headers.get('origin')!==u.origin||request.headers.get('sec-fetch-site')==='cross-site')return j({error:'Origin không hợp lệ.'},403);
  const admin=request.headers.get('x-ark-work-admin')==='1';
  const user=admin?await userFromAdminCookie(request,env).catch(()=>null):await verifyGoogle(request.headers.get('x-google-id')||'',env).catch(()=>null);
  if(!user?.email||(admin&&!isAdmin(user,env)))return j({error:'Phiên đăng nhập không hợp lệ.'},401);
  if(!env.ARK66_CLOUD||String(env.ARK66_SERVICE_SECRET||'').length<32)return j({error:'Chưa cấu hình service binding ARK66_CLOUD và secret V66.'},503);
  const raw=await request.text();if(raw.length>220000)return j({error:'Nội dung vượt giới hạn.'},413);
  let b;try{b=JSON.parse(raw)}catch{return j({error:'JSON không hợp lệ.'},400)}
  if(!b||typeof b!=='object'||Array.isArray(b))return j({error:'Body không hợp lệ.'},400);
  const r=await env.ARK66_CLOUD.fetch('https://ark66.internal/api',{method:'POST',headers:{'content-type':'application/json','x-ark66-secret':env.ARK66_SERVICE_SECRET},body:JSON.stringify({owner:user.email.toLowerCase(),admin:admin&&isAdmin(user,env),body:b})});
  return new Response(r.body,{status:r.status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
 }catch(e){console.warn('ARK66 bridge',e?.name||'Error');return j({error:'Không kết nối được Cloud Engine V66.'},503);}
}
