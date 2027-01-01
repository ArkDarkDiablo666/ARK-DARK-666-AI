import {requireWorkspaceAdmin,workspaceAuthError,workspaceJSON} from '../../../lib/workspace-admin-v77.js';
// Bounded, manual sample: never return user names, prompts, errors or credentials.
export async function performanceSnapshot97(env,now=Date.now()){
 const rows=(await env.DB.prepare(`SELECT CASE WHEN task IN ('chat','code','image','video','film','ui','documents','data','marketing','audio','research','library','summarize') THEN task ELSE 'other' END AS task,ms,ok,status,calls,COALESCE(tok_in,0)+COALESCE(tok_cr,0)+COALESCE(tok_cw,0)+COALESCE(tok_out,0) AS tokens FROM usage WHERE ts BETWEEN ? AND ? ORDER BY ts DESC,id DESC LIMIT 1000`).bind(now-86400000,now).all()).results||[];
 const grouped=new Map();for(const r of rows){if(!grouped.has(r.task))grouped.set(r.task,[]);grouped.get(r.task).push(r)}
 const num=x=>Math.max(0,Number(x)||0);const groups=[...grouped].map(([task,rs])=>{const times=rs.filter(r=>r.ms!=null&&Number.isFinite(Number(r.ms))&&Number(r.ms)>=0).map(r=>Number(r.ms)).sort((a,b)=>a-b);const n=times.length;return {task,requests:rs.length,failed:rs.filter(r=>r.ok===0||Number(r.status)>=400).length,measured:n,p50:n?times[Math.ceil(n*.5)-1]:null,p95:n?times[Math.ceil(n*.95)-1]:null,calls:rs.reduce((a,r)=>a+num(r.calls),0),tokens:rs.reduce((a,r)=>a+num(r.tokens),0)}}).sort((a,b)=>b.requests-a.requests);
 return {checkedAt:now,sample:rows.length,maxSample:1000,hours:24,groups,scope:'Tối đa 1000 request gần nhất trong 24 giờ đã ghi vào usage. p50/p95 chỉ tính các bản ghi có ms; không phải TTFT, token/s hay chất lượng model.'};
}
export async function onRequestGet({request,env}){
 const a=await requireWorkspaceAdmin(request,env);if(a.status!==200)return workspaceJSON(workspaceAuthError(a.status),a.status);if(request.headers.get('sec-fetch-site')==='cross-site')return workspaceJSON({error:'Request khác nguồn bị từ chối.'},403);
 try{return workspaceJSON(await performanceSnapshot97(env))}catch{return workspaceJSON({error:'Không đọc được dữ liệu usage. Kiểm tra D1 và schema.'},503)}
}
