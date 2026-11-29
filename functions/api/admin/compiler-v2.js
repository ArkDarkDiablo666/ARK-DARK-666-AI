/* ARK AI Universal Compiler V8 - Admin-authenticated Pages service-binding bridge. */
import {verifyGoogle,isAdmin} from '../../../lib/auth.js';
import {userFromAdminCookie} from '../../../lib/admin-session.js';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
async function authorize(request,env){
  const cookieUser=await userFromAdminCookie(request,env).catch(()=>null);
  const token=request.headers.get('x-google-id')||'';
  const googleUser=cookieUser||await verifyGoogle(token,env).catch(()=>null);
  return isAdmin(googleUser,env)?googleUser:null;
}
function binding(env){
  if(!env.ARK_COMPILER || typeof env.ARK_COMPILER.fetch!=='function')throw Error('Chưa thêm Service Binding ARK_COMPILER trỏ đến Worker ark-ai-universal-compiler');
  if(!env.ARK_COMPILER_SHARED_TOKEN)throw Error('Thiếu secret ARK_COMPILER_SHARED_TOKEN trong Pages');
  return env.ARK_COMPILER;
}
function sameOrigin(request){const origin=request.headers.get('origin');return !origin||origin===new URL(request.url).origin;}
async function limited(request,max=4_500_000){
  if(Number(request.headers.get('content-length')||0)>max)throw Error('Payload quá lớn');
  const body=await request.text();
  if(new TextEncoder().encode(body).length>max)throw Error('Payload quá lớn');
  return body;
}
async function proxy(request,env,route,body){
  const service=binding(env);
  const r=await service.fetch('https://compiler.internal'+route,{
    method:body?'POST':'GET',
    headers:{authorization:'Bearer '+env.ARK_COMPILER_SHARED_TOKEN,'content-type':'application/json'},
    body:body||undefined,
    redirect:'error'
  });
  const text=await r.text();
  if(text.length>500_000)throw Error('Kết quả compiler quá lớn');
  let data;try{data=JSON.parse(text);}catch{throw Error('Compiler trả dữ liệu không phải JSON');}
  return reply(data,r.status);
}
export async function onRequestGet({request,env}){
  if(!await authorize(request,env))return reply({error:'Chỉ Admin được xem compiler'},403);
  try{return await proxy(request,env,'/runtimes');}
  catch(e){return reply({ready:false,runtimes:[],error:String(e.message||e)},503);}
}
export async function onRequestPost({request,env}){
  if(!await authorize(request,env))return reply({error:'Chỉ Admin được thực thi code'},403);
  if(!sameOrigin(request))return reply({error:'Origin không hợp lệ'},403);
  if(request.headers.get('X-ARK-Code-Run')!=='1')return reply({error:'Thiếu xác nhận thực thi code'},400);
  try{
    const body=await limited(request);
    return await proxy(request,env,'/execute',body);
  }catch(e){return reply({error:String(e.message||e).slice(0,400)},503);}
}
