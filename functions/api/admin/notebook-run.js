
/* ARK_NOTEBOOK_V2 - multi-file Piston adapter. Executes only on a SEPARATE isolated runner. */
import {userFromAdminCookie} from '../../../lib/admin-session.js';
import {isAdmin} from '../../../lib/auth.js';
import {isAccountLocked} from '../../../lib/account-locks.js';
import {selectRuntime,languageList,prepareFiles} from '../../../lib/compiler-project-v94.js';
const ok=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const expected=languageList;
async function admin(ctx){try{const u=await userFromAdminCookie(ctx.request,ctx.env);return !!u&&isAdmin(u,ctx.env)&&!await isAccountLocked(ctx.env,u.email);}catch{return false;}}
const forbiddenHost=hostname=>/^(?:localhost|127\.|0\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|::1|\[::1\]|.*\.local)$/i.test(hostname);
function runner(env){const v=String(env.ARK_CODE_RUNNER_URL||'').trim();if(!v)return null;const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||forbiddenHost(u.hostname))throw Error('ARK_CODE_RUNNER_URL phải là HTTPS origin của runner cách ly');return u.origin;}
const pathOK=p=>typeof p==='string'&&p.length>0&&!p.startsWith('/')&&!p.includes('\\')&&!p.includes('\0')&&p.split('/').every(x=>x&&x!=='.'&&x!=='..');
const headers=env=>({'content-type':'application/json',...(env.ARK_CODE_RUNNER_TOKEN?{authorization:'Bearer '+env.ARK_CODE_RUNNER_TOKEN}:{})});
let runtimeCache={url:'',key:'',at:0,items:[]};
async function runtimes(env,base){const key=String(env.ARK_CODE_RUNNER_TOKEN||'');if(runtimeCache.url===base&&runtimeCache.key===key&&Date.now()-runtimeCache.at<60000)return runtimeCache.items;const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),9000);try{
 const r=await fetch(base+'/api/v2/runtimes',{headers:headers(env),redirect:'error',signal:ctrl.signal});if(!r.ok)throw Error('Runtimes HTTP '+r.status);
 const arr=await r.json();if(!Array.isArray(arr))throw Error('Runtimes không đúng cấu trúc');
 runtimeCache={url:base,key,at:Date.now(),items:arr.filter(x=>x&&typeof x.language==='string'&&typeof x.version==='string')};return runtimeCache.items;
}finally{clearTimeout(timer);}}
export async function onRequestGet(ctx){if(!await admin(ctx))return ok({error:'Chỉ Admin được phép truy cập runner'},403);let base;try{base=runner(ctx.env);}catch(e){return ok({error:String(e.message||e),configured:false},503);}if(!base)return ok({configured:false,languages:[],expected,message:'Cần cấu hình ARK_CODE_RUNNER_URL và các runtime trên runner riêng.'});
 try{const installed=await runtimes(ctx.env,base);return ok({configured:true,languages:installed.map(x=>({language:x.language,version:x.version,aliases:x.aliases||[]})),expected,available:expected.filter(l=>selectRuntime(l,installed)),choices:Object.fromEntries(expected.map(l=>[l,[...new Set(installed.filter(x=>selectRuntime(l,[x])).map(x=>x.version))]]))});}
 catch(e){return ok({configured:true,languages:[],error:'Không kết nối được runner: '+String(e.message||e)},503);}}
async function limitedJSON(req){if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('Content-Type không hợp lệ');
 // This is a transport/memory safety bound, NOT an editor character or line limit.
 const MAX_BYTES=16*1024*1024;const hint=Number(req.headers.get('content-length')||0);if(hint>MAX_BYTES)throw Error('Lượt chạy quá dung lượng request của Cloudflare; hãy chạy từng phần hoặc dùng runner workspace.');
 const reader=req.body?.getReader();if(!reader)throw Error('Thiếu body');let bytes=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES){await reader.cancel();throw Error('Dữ liệu một lượt chạy quá lớn cho Cloudflare (16 MiB).');}parts.push(value);}
 const buf=new Uint8Array(bytes);let at=0;for(const p of parts){buf.set(p,at);at+=p.byteLength;}return JSON.parse(new TextDecoder().decode(buf));}
export async function onRequestPost(ctx){const {request,env}=ctx;if(!await admin(ctx))return ok({error:'Chỉ Admin mới được chạy mã'},403);
 const origin=request.headers.get('origin'); if(origin && origin!==new URL(request.url).origin)return ok({error:'Origin không hợp lệ'},403); // ARK_V45_NOTEBOOK_SAME_ORIGIN
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('x-ark-notebook')!=='1')return ok({error:'Yêu cầu khác nguồn hoặc thiếu header xác thực thao tác'},403);
 let base;try{base=runner(env);}catch(e){return ok({error:String(e.message||e)},503);}if(!base)return ok({error:'Chưa cấu hình runner cách ly. JavaScript và Python có thể chạy trong sandbox trình duyệt; các ngôn ngữ khác cần ARK_CODE_RUNNER_URL.'},503);
 let data;try{data=await limitedJSON(request);}catch(e){return ok({error:String(e.message||e)},413);}
 const language=data?.language;if(typeof language!=='string'||!/^[a-z0-9_.+\-]{1,64}$/i.test(language))return ok({error:'Ngôn ngữ không hợp lệ'},400);
 if(data?.check===true)return ok({error:'Piston execute không hỗ trợ compile-only. Nút Kiểm tra sẽ không thực thi chương trình; hãy dùng Chạy để biên dịch và chạy trong runner.'},501);
 const files=data?.files,main=data?.main;
 if(!Array.isArray(files)||!files.length||files.length>150||typeof main!=='string'||!pathOK(main)||!files.every(f=>f&&pathOK(f.name)&&typeof f.content==='string'&&(f.encoding===undefined||f.encoding==='base64'||f.encoding==='utf8'))||!files.some(f=>f.name===main))return ok({error:'Danh sách file, đường dẫn hoặc entrypoint không hợp lệ'},400);
 if(typeof data.stdin!=='string')return ok({error:'stdin không hợp lệ'},400);
 const fileNames=new Set(files.map(x=>x.name));if(fileNames.size!==files.length)return ok({error:'Trùng đường dẫn file'},400);
 let installed;try{installed=await runtimes(env,base);}catch(e){return ok({error:'Không lấy được runtime: '+String(e.message||e)},503);}
 const rt=selectRuntime(language,installed,typeof data.version==='string'?data.version:'');if(!rt)return ok({error:'Runner chưa cài '+language+'. Cần cài runtime này trên máy chủ Piston.'},422);
 let ordered;try{ordered=prepareFiles(language,files,main,data.project===true);if(ordered.length>300||JSON.stringify(ordered).length>22*1024*1024)throw Error('Dữ liệu sau mã hóa quá lớn');}catch(e){return ok({error:String(e.message||e)},400);}
 const executionId=crypto.randomUUID(); // ARK_V45_NOTEBOOK_TRACE
 const controller=new AbortController();const abort=()=>controller.abort();request.signal?.addEventListener('abort',abort,{once:true});if(request.signal?.aborted)abort();const timeout=setTimeout(()=>controller.abort(),45000);
 try{
 const r=await fetch(base+'/api/v2/execute',{method:'POST',redirect:'error',headers:headers(env),signal:controller.signal,
  body:JSON.stringify({language:rt.language,version:rt.version,files:ordered,stdin:data.stdin,args:Array.isArray(data.args)?data.args.filter(x=>typeof x==='string').slice(0,64):[],run_timeout:15000,compile_timeout:20000})});
 if(!r.ok)return ok({error:'Runner HTTP '+r.status},502);
 const rd=r.body?.getReader();if(!rd)return ok({error:'Runner không trả dữ liệu'},502);const chunks=[];let size=0;while(true){const {done,value}=await rd.read();if(done)break;size+=value.byteLength;if(size>2*1024*1024){await rd.cancel();return ok({error:'Output runner quá lớn để chuyển qua Cloudflare. Hãy ghi ra file hoặc giảm output.'},413);}chunks.push(value);}
 const buf=new Uint8Array(size);let at=0;for(const c of chunks){buf.set(c,at);at+=c.byteLength;}const j=JSON.parse(new TextDecoder().decode(buf));
 return ok({execution_id:executionId,compile:j.compile?{output:String(j.compile.output||''),code:j.compile.code??null,signal:j.compile.signal??null,status:j.compile.status??null}:null,run:j.run?{output:String(j.run.output||''),code:j.run.code??null,signal:j.run.signal??null,status:j.run.status??null}:null,language:j.language||rt.language,version:j.version||rt.version});
 }catch(e){return ok({error:e.name==='AbortError'?'Chạy/biên dịch quá thời gian':'Không kết nối được runner: '+String(e.message||e)},502);}finally{clearTimeout(timeout);request.signal?.removeEventListener('abort',abort);}
}

