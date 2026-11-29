// ARK_DIRECT_5IN1_20261115
import {verifyGoogle,isAdmin} from '../../../lib/auth.js';
import {emailOf,isAccountLocked} from '../../../lib/account-locks.js';
import {userFromAdminCookie} from '../../../lib/admin-session.js';

const J=(v,s=200)=>new Response(JSON.stringify(v),{
 status:s,
 headers:{
  'content-type':'application/json; charset=utf-8',
  'cache-control':'no-store'
 }
});

async function actor(req,env){
 let u=null;
 u=await userFromAdminCookie(req,env);
 if(!u){
  const t=req.headers.get('x-google-id')||'';
  if(t)u=await verifyGoogle(t,env);
 }
 return u&&isAdmin(u,env)&&
  !(await isAccountLocked(env,u.email))?u:null;
}

export async function onRequestGet({request,env}){
 try{
  const me=await actor(request,env);
  if(!me)return J({error:'Cần quyền Admin'},403);
  const q=new URL(request.url).searchParams;

  if(q.has('history')){
   const email=emailOf(q.get('history'));
   const r=await env.DB.prepare(
    'SELECT action,reason,actor,ts FROM ark_account_lock_history WHERE email=? ORDER BY id DESC LIMIT 40'
   ).bind(email).all();
   return J({history:r.results||[]});
  }

  const term='%'+String(q.get('q')||'')
   .toLowerCase().slice(0,100)
   .replace(/[%_\\]/g,'\\$&')+'%';

  const rows=await env.DB.prepare(`
   WITH e AS (
    SELECT LOWER(email) email FROM users WHERE email IS NOT NULL
    UNION
    SELECT LOWER(email) FROM ark_account_locks
   )
   SELECT e.email,
     COALESCE(l.locked,0) locked,
     COALESCE(l.reason,'') reason,
     l.updated_at
   FROM e
   LEFT JOIN ark_account_locks l ON l.email=e.email
   WHERE e.email LIKE ? ESCAPE '\\'
   ORDER BY locked DESC,e.email
   LIMIT 300
  `).bind(term).all();

  return J({users:rows.results||[]});
 }catch(e){
  console.error('account-lock list',e?.name);
  return J({
   error:'Không tải được tài khoản; kiểm tra D1/migration'
  },503);
 }
}

export async function onRequestPost({request,env}){
 const url=new URL(request.url);
 const origin=request.headers.get('origin');
 const site=request.headers.get('sec-fetch-site');

 if(origin!==url.origin||site==='cross-site')
  return J({error:'Sai nguồn yêu cầu'},403);

 try{
  const me=await actor(request,env);
  if(!me)return J({error:'Cần quyền Admin'},403);

  const b=await request.json();
  const email=emailOf(b.email);
  const action=String(b.action||'');

  if(!['lock','unlock'].includes(action))
   return J({error:'Thao tác không hợp lệ'},400);

  if(email===me.email.toLowerCase()||isAdmin({email},env))
   return J({
    error:'Không được khóa/mở khóa tài khoản Admin'
   },403);

  const reason=String(b.reason||'').trim().slice(0,400);
  if(action==='lock'&&!reason)
   return J({error:'Cần nhập lý do khóa'},400);

  const now=Date.now();

  await env.DB.batch([
   env.DB.prepare(`
    INSERT INTO ark_account_locks
     (email,locked,reason,updated_at,updated_by)
    VALUES(?,?,?,?,?)
    ON CONFLICT(email) DO UPDATE SET
     locked=excluded.locked,
     reason=excluded.reason,
     updated_at=excluded.updated_at,
     updated_by=excluded.updated_by
   `).bind(email,action==='lock'?1:0,reason,now,me.email),
   env.DB.prepare(`
    INSERT INTO ark_account_lock_history
     (email,action,reason,actor,ts)
    VALUES(?,?,?,?,?)
   `).bind(email,action,reason,me.email,now)
  ]);

  return J({ok:true});
 }catch(e){
  console.error('account-lock update',e?.name);
  return J({
   error:'Không cập nhật được; kiểm tra D1/phiên Admin'
  },503);
 }
}
