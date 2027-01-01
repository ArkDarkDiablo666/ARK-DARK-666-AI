export class Bad extends Error{constructor(message,status=400){super(message);this.status=status}}
export const fail=(m,s)=>{throw new Bad(m,s)};
export const str=(v,n,label,required=true)=>{if(typeof v!=='string'||v.length>n||(required&&!v.trim()))fail(label+' không hợp lệ (tối đa '+n+' ký tự).');return v};
export const ident=v=>{if(typeof v!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)))fail('ID không hợp lệ.');return v};
export const email=v=>{const s=str(v,254,'Email').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))fail('Email không hợp lệ.');return s};
export const first=(db,q,...a)=>db.prepare(q).bind(...a).first();
export const all=async(db,q,...a)=>(await db.prepare(q).bind(...a).all()).results||[];
export const run=(db,q,...a)=>db.prepare(q).bind(...a).run();
export const count=r=>Number(r?.meta?.changes||0);
export const uid=()=>crypto.randomUUID();
export const now=()=>Date.now();
export async function hash(s){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('')}
// Quota is an application policy, separate from runtime isolation and provider limits.
// Worker owner is authenticated by Pages + the service secret, or loaded from an existing job.
export async function quota(env,o,k,limit){
 const owner=String(o||'').toLowerCase(),admins=String(env.ADMIN_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
 if(admins.includes(owner)){const locked=await first(env.DB,'SELECT locked FROM ark_account_locks WHERE email=?',owner);if(locked?.locked)fail('Tài khoản Admin đã bị khóa.',403);return;}
 const day=Math.floor(now()/86400000);const r=await run(env.DB,'INSERT INTO ark66_quota(owner,day,kind,n) VALUES(?,?,?,1) ON CONFLICT(owner,day,kind) DO UPDATE SET n=n+1 WHERE n<?',o,day,k,limit);if(!count(r))fail('Đã đạt giới hạn '+k+' trong ngày.',429);const g=await run(env.DB,'INSERT INTO ark66_quota(owner,day,kind,n) VALUES(?,?,?,1) ON CONFLICT(owner,day,kind) DO UPDATE SET n=n+1 WHERE n<?','@global',day,k,limit*20);if(!count(g))fail('Đã đạt ngân sách thao tác toàn hệ thống trong ngày.',429)}
export function chunks(s){const a=[];for(let i=0;i<s.length;i+=1000){a.push(s.slice(i,i+1200));if(i+1200>=s.length)break}return a}
export function lexical(q,s){const words=x=>new Set(String(x).toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]{2,}/gu)||[]);const a=words(q),b=words(s);return [...a].filter(x=>b.has(x)).length/Math.max(1,a.size)}
export function allowedUrl(raw,origins){let u;try{u=new URL(raw)}catch{return null}if(u.protocol!=='https:'||u.username||u.password||u.port||!origins.includes(u.origin)||u.search||u.hash)return null;const h=u.hostname.toLowerCase();if(!/^[a-z0-9.-]+$/.test(h)||!h.includes('.')||/^\d+(?:\.\d+){3}$/.test(h)||/(?:^|\.)(?:localhost|local|internal|lan|home|test|invalid)$/.test(h))return null;return u.href;}
export function parseJson(s){try{return JSON.parse(s)}catch{const m=String(s).match(/```(?:json)?\s*([\s\S]*?)```/i);if(m)try{return JSON.parse(m[1])}catch{}return null}}
export function validModel(id,models){return models.find(m=>m.id===id&&(!m.kind||m.kind==='text'))||null}
export const j=(x,status=200)=>Response.json(x,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
