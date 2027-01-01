// Read-only admin view; restricted machine status sink. No commands or model data.
const phases=new Set(['queued','synced','developing','review','ready','waiting_ci','waiting_staging','complete','rejected','blocked','cancelled','uncertain']);
const errors=new Set(['','operation_blocked','service_unavailable','stale_operation_requires_review']);
const hex=(v,n)=>typeof v==='string'&&(v===''||v.length===n&&/^[a-f0-9]+$/.test(v));
const int=(x,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const json=(v,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export function validate105(b,now=Date.now()){
 if(!b||b.schema!=='ark105-status'||typeof b.id!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(b.id)||!phases.has(b.phase)||!int(b.revision,1)||!int(b.updated,1)||b.updated*1000>now+60000||!int(b.total,1,4)||!int(b.milestone,0,b.total)||!hex(b.base,40)||!hex(b.head,40)||!hex(b.candidateHash,64)||!int(b.pr,0)||!int(b.ci,0)||!int(b.staging,0)||!errors.has(b.error)||typeof b.inflight!=='boolean')throw Error('Invalid status');
 if(b.phase==='complete'&&(!b.base||!b.head||!b.ci||!b.staging||!b.pr||!b.candidateHash||b.milestone!==b.total))throw Error('Incomplete evidence');
 return Object.fromEntries(['schema','id','phase','revision','updated','milestone','total','base','head','pr','ci','staging','error','inflight','candidateHash'].map(k=>[k,b[k]]));
}
export async function save105(e,o,b,now=Date.now()){
 const v=validate105(b,now),raw=JSON.stringify(v),p=(q,...a)=>e.DB.prepare(q).bind(...a);
 // Never replace a newer observation with stale telemetry. Equal revision must agree.
 await p(`INSERT INTO ark105_upgrade_status(owner,id,revision,phase,observed,received,status_json) VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner,id) DO UPDATE SET revision=excluded.revision,phase=excluded.phase,observed=excluded.observed,received=excluded.received,status_json=excluded.status_json WHERE excluded.revision>ark105_upgrade_status.revision`,o,v.id,v.revision,v.phase,v.updated*1000,now,raw).run();
 const row=await p('SELECT revision,status_json FROM ark105_upgrade_status WHERE owner=? AND id=?',o,v.id).first();
 if(row.revision===v.revision&&row.status_json!==raw)return {saved:false,conflict:true};
 return {saved:true,stale:row.revision>v.revision};
}
export async function status105(e,o){const rows=(await e.DB.prepare('SELECT status_json,received FROM ark105_upgrade_status WHERE owner=? ORDER BY received DESC LIMIT 20').bind(o).all()).results||[];return {enabled:e.ARK105_STATUS_ENABLED==='1',jobs:rows.map(x=>({...JSON.parse(x.status_json),received:x.received})),scope:'Trạng thái do máy nâng cấp báo cáo; không phải quyền triển khai hay xác nhận production.'};}
async function match(a,b){const enc=new TextEncoder(),x=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(a))),y=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(b)));let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;}
export async function receive105(request,e,boundedBytes){
 if(request.method!=='POST')return json({error:'Method not allowed'},405);if(e.ARK105_STATUS_ENABLED!=='1')return json({error:'Not found'},404);if(request.headers.has('origin')||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'Forbidden'},403);
 const t=String(e.ARK105_STATUS_TOKEN||''),a=request.headers.get('authorization')||'';if(t.length<32||t.length>256||[e.ARK103_FEED_TOKEN,e.ARK104_CI_RECEIPT_TOKEN].includes(t)||!e.DB)return json({error:'Status unavailable'},503);if(a.length>280||!await match(a,'Bearer '+t))return json({error:'Unauthorized'},401);
 const o=String(e.ARK101_MONITOR_OWNER||'').trim().toLowerCase();if(!o||!String(e.ADMIN_EMAILS||'').toLowerCase().split(',').map(x=>x.trim()).includes(o))return json({error:'Status unavailable'},503);
 try{const l=await e.DB.prepare('SELECT locked FROM ark_account_locks WHERE email=?').bind(o).first();if(l?.locked)return json({error:'Forbidden'},403);let b;try{b=JSON.parse(new TextDecoder().decode(await boundedBytes(request.body,8192)));validate105(b);}catch(x){return json({error:'Invalid status'},x?.status===413?413:400);}const r=await save105(e,o,b);return json(r,r.saved?200:409);}catch{return json({error:'Status unavailable; apply migration 0105'},503);}
}
