/* Only an authenticated Admin can request Workspace HTML. Handle ALL HTTP methods to block static-asset fallback for HEAD. */
import {requireWorkspaceAdmin} from './workspace-admin-v77.js';
const deny=(status)=>new Response(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ARK AI · Workspace</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#101012;color:#f1f1f3;font:14px system-ui,sans-serif}.card{max-width:460px;margin:16px;border:1px solid #353538;border-radius:12px;padding:25px;background:#1a1a1d}a{color:#ff586b}</style></head><body><main class="card"><h1>Workspace dành cho Admin</h1><p>Để sử dụng Workspace, hãy mở tab Workspace trong trang Quản trị ARK AI bằng tài khoản đã được cấp quyền.</p><a href="/admin">Về trang Quản trị</a></main></body></html>`, {status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-frame-options':'SAMEORIGIN','content-security-policy':"frame-ancestors 'self'",'x-content-type-options':'nosniff'}});
export async function onRequest({request,env}){
  const gate=await requireWorkspaceAdmin(request,env);
  if(gate.status!==200)return deny(gate.status);
  if(request.method!=='GET')return new Response('Method Not Allowed',{status:405,headers:{allow:'GET','cache-control':'no-store'}});
  if(!env.ASSETS?.fetch)return deny(503);
  const url=new URL(request.url);url.pathname='/ark-workspace-v65';url.search='';
  const response=await env.ASSETS.fetch(new Request(url, {method:'GET'}));
  if(!response.ok)return deny(503);
  const headers=new Headers(response.headers);
  headers.set('cache-control','private, no-store, max-age=0');headers.set('vary','Cookie');
  headers.set('x-content-type-options','nosniff');headers.set('x-frame-options','SAMEORIGIN');
  headers.set('content-security-policy',"frame-ancestors 'self'");
  return new Response(response.body,{status:response.status,headers});
}
// onRequest also receives HEAD/OPTIONS/etc. Admin page URLs must never fall back to public static HTML.
export const onRequestGet=onRequest;
export const onRequestHead=onRequest;

