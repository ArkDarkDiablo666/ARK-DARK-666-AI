/* ARK ADMIN QUICK CODE RUN: external isolated Piston-compatible runner only.
Cloudflare Pages Functions must NOT execute arbitrary code in its own process. */
import {userFromAdminCookie} from '../../../lib/admin-session.js';
import {isAdmin} from '../../../lib/auth.js';
const LANG={typescript:'typescript',c:'c',cpp:'c++',java:'java',go:'go',rust:'rust',csharp:'csharp',php:'php',ruby:'ruby',kotlin:'kotlin',swift:'swift'};
const respond=(d,status=200)=>new Response(JSON.stringify(d),{status,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
async function authorized({request,env}){try{const u=await userFromAdminCookie(request,env);return !!u&&isAdmin(u,env);}catch{return false;}}
function runner(env){const s=String(env.ARK_CODE_RUNNER_URL||'');if(!s)return null;const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||/^(?:localhost|127\.|0\.|10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\.|169\.254\.|::1|\[::1\]|.*\.local)$/i.test(u.hostname))throw Error('ARK_CODE_RUNNER_URL phải là HTTPS origin công khai được quản lý riêng');return u.origin;}
export async function onRequestGet(ctx){if(!await authorized(ctx))return respond({error:'Admin session required'},403);return respond({configured:!!ctx.env.ARK_CODE_RUNNER_URL,languages:Object.keys(LANG)});}
export async function onRequestPost(ctx){const {request,env}=ctx;
 if(!await authorized(ctx))return respond({error:'Chỉ Admin mới được chạy code'},403);
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('x-ark-code-run')!=='1'||!(request.headers.get('content-type')||'').startsWith('application/json'))return respond({error:'Yêu cầu không hợp lệ'},403);
 let base;try{base=runner(env);}catch(e){return respond({error:String(e.message||e)},503);}if(!base)return respond({error:'Chưa cấu hình ARK_CODE_RUNNER_URL tới máy chủ Piston cách ly. JavaScript, Python, HTML và JSON vẫn sử dụng được trên trình duyệt.'},503);
 let data;try{const length=Number(request.headers.get('content-length')||0);if(length>55000)return respond({error:'Body quá lớn'},413);const raw=await request.text();if(raw.length>55000)return respond({error:'Body quá lớn'},413);data=JSON.parse(raw);}catch{return respond({error:'JSON không hợp lệ'},400);}
 const lang=LANG[data?.language],code=data?.code,stdin=data?.stdin??'';
  if(!lang||typeof code!=='string'||!code.trim()||code.length>40000||typeof stdin!=='string'||stdin.length>4000)return respond({error:'Ngôn ngữ, code hoặc stdin không hợp lệ'},400);
 // Piston execute endpoint always runs after compilation. Do NOT run when user requested check-only.
 if(data.check===true)return respond({error:'Piston hiện không hỗ trợ kiểm tra cú pháp mà không thực thi qua endpoint execute. Chọn Chạy để biên dịch/chạy và xem lỗi, hoặc dùng môi trường compile-only riêng.'},501);
 const names={typescript:'main.ts',c:'main.c',cpp:'main.cpp',java:'Main.java',go:'main.go',rust:'main.rs',csharp:'main.cs',php:'main.php',ruby:'main.rb',kotlin:'main.kt',swift:'main.swift'};
 const executionId=crypto.randomUUID(); // ARK_V45_RUN_ID
 const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),14500);
 try{
  const headers={'content-type':'application/json'};
  if(env.ARK_CODE_RUNNER_TOKEN)headers.authorization='Bearer '+env.ARK_CODE_RUNNER_TOKEN;
  const r=await fetch(base+'/api/v2/execute',{method:'POST',redirect:'error',headers,body:JSON.stringify({language:lang,version:'*',files:[{name:names[data.language],content:code}],stdin,run_timeout:4000,compile_timeout:8500}),signal:ctrl.signal});
  if(!r.ok)return respond({error:'Runner HTTP '+r.status},502);
  const rd=r.body?.getReader();if(!rd)return respond({error:'Runner không trả dữ liệu'},502);
  let size=0;const chunks=[];while(true){const x=await rd.read();if(x.done)break;size+=x.value.byteLength;if(size>200000){await rd.cancel();return respond({error:'Output vượt giới hạn 200 KB'},413);}chunks.push(x.value);}
  const joined=new Uint8Array(size);let offset=0;for(const c of chunks){joined.set(c,offset);offset+=c.length;}
  const j=JSON.parse(new TextDecoder().decode(joined));
  const safe=x=>x?{output:String(x.output||'').slice(0,24000),code:x.code??null,signal:x.signal??null}:null;
  return respond({execution_id:executionId,compile:safe(j.compile),run:safe(j.run),language:j.language||lang,version:j.version||''});
 }catch(e){return respond({error:e.name==='AbortError'?'Runner quá thời gian':'Không kết nối được runner cách ly'},502);}finally{clearTimeout(timer);}
}
