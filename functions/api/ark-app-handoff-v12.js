// ARK_APP_HANDOFF_V12
import {verifyGoogle,isAdmin} from '../../lib/auth.js';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const b64=/^[A-Za-z0-9_-]+$/;
const valid=(x,n)=>typeof x==='string'&&x.length===n&&b64.test(x);
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export async function onRequest({request,env}){
 if(request.method!=='POST')return reply({error:'Method not allowed'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Origin/Content-Type không hợp lệ'},403);
 if(!env.DB)return reply({error:'Thiếu D1 binding DB'},503);
 let b;try{const raw=await request.text();if(raw.length>15000)return reply({error:'Too large'},413);b=JSON.parse(raw);}catch{return reply({error:'JSON không hợp lệ'},400);}
 if(!['admin','user'].includes(b?.role)||!valid(b.state,32))return reply({error:'State/role không hợp lệ'},400);
 const now=Date.now();
 try{
  if(b.action==='publish'){
   if(!valid(b.verifier,43)||!valid(b.iv,16)||typeof b.data!=='string'||b.data.length<24||b.data.length>12000||!b64.test(b.data))return reply({error:'Payload không hợp lệ'},400);
   const token=request.headers.get('x-google-id')||'';
   if(token.length<10||token.length>6000||token.startsWith('ark7d.'))return reply({error:'Cần đăng nhập Google'},401);
   const who=await verifyGoogle(token,env).catch(()=>null);if(!who?.email)return reply({error:'Phiên Google không hợp lệ'},401);
   if(b.role==='admin'&&!isAdmin(who,env))return reply({error:'Không có quyền Admin'},403);
   await env.DB.prepare('DELETE FROM ark_app_handoff_v12 WHERE expires_at<=?').bind(now).run();
   const r=await env.DB.prepare('INSERT OR IGNORE INTO ark_app_handoff_v12(state,role,verifier,iv,payload,expires_at) VALUES(?,?,?,?,?,?)').bind(b.state,b.role,b.verifier,b.iv,b.data,now+300000).run();
   if(!r.meta?.changes)return reply({error:'State đã được sử dụng'},409);
   return reply({ok:true});
  }
  if(b.action==='claim'){
   if(!valid(b.proof,43))return reply({error:'Proof không hợp lệ'},400);
   const verifier=encode(await crypto.subtle.digest('SHA-256',decode(b.proof)));
   // Single statement consumes the encrypted handoff only for its intended app.
   const row=await env.DB.prepare('DELETE FROM ark_app_handoff_v12 WHERE state=? AND role=? AND verifier=? AND expires_at>? RETURNING iv,payload').bind(b.state,b.role,verifier,now).first();
   return row?reply({ok:true,iv:row.iv,data:row.payload}):reply({ok:false,pending:true},202);
  }
  return reply({error:'Action không hợp lệ'},400);
 }catch{return reply({error:'Kênh chuyển phiên chưa sẵn sàng; kiểm tra migration D1 V12'},503);}
}
