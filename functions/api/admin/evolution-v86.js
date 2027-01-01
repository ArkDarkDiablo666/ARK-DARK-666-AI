// Admin-only aggregate quality evidence from existing usage rows. No prompts,
// identity, raw provider errors or keys. No D1 mutation, external calls or model calls.
import {requireWorkspaceAdmin,workspaceAuthError,workspaceJSON} from '../../../lib/workspace-admin-v77.js';
const DAY=86400000;
export async function qualitySnapshot(env,now=Date.now()){
 const cutoff=now-7*DAY,prev=now-14*DAY;
 const sql=`SELECT CASE WHEN task IN ('chat','summarize','code','image','video','film','ui','website','studio','research','documents','data','audio','marketing','library','agent','self-review','self_review','review','patch','models','web','pptx','pdf') THEN task ELSE 'other' END AS category,
   CASE WHEN ts>=? THEN 'recent' ELSE 'previous' END AS period,
   COUNT(*) AS requests,SUM(CASE WHEN ok=0 OR status>=400 THEN 1 ELSE 0 END) AS failed,
   CAST(AVG(COALESCE(ms,0)) AS INTEGER) AS mean_ms,
   SUM(COALESCE(calls,0)) AS calls,SUM(COALESCE(tok_in,0)+COALESCE(tok_cr,0)+COALESCE(tok_cw,0)+COALESCE(tok_out,0)) AS tokens
   FROM usage WHERE ts>=? AND ts<=? GROUP BY category,period ORDER BY requests DESC LIMIT 100`;
 const r=await env.DB.prepare(sql).bind(cutoff,prev,now).all();
 const nonneg=x=>Math.max(0,Number(x)||0), by=new Map();
 for(const row of r.results||[]){const task=String(row.category||'other');if(!by.has(task))by.set(task,{task,recent:null,previous:null});const requests=nonneg(row.requests),failed=Math.min(requests,nonneg(row.failed));by.get(task)[row.period==='recent'?'recent':'previous']={requests,failed,mean_ms:nonneg(row.mean_ms),calls:nonneg(row.calls),tokens:nonneg(row.tokens),failure_rate:requests?Math.round(failed/requests*10000)/100:null};}
 const items=[...by.values()].sort((a,b)=>(b.recent?.failed||0)-(a.recent?.failed||0)||(b.recent?.requests||0)-(a.recent?.requests||0)).slice(0,30);
 return {checkedAt:now,days:7,items,scope:'Chỉ thống kê request đã được ghi trong usage (HTTP lỗi, thời gian trung bình, token). Không đo chất lượng câu trả lời hoặc xác minh nguyên nhân. Lỗi stream có thể không xuất hiện dưới dạng HTTP lỗi.'};
}
export async function onRequestGet({request,env}){
 const auth=await requireWorkspaceAdmin(request,env);if(!auth.user)return workspaceJSON(workspaceAuthError(auth.status),auth.status);
 const site=request.headers.get('sec-fetch-site');if(site==='cross-site')return workspaceJSON({error:'Request khác nguồn bị từ chối.'},403);
 try{return workspaceJSON(await qualitySnapshot(env));}catch{return workspaceJSON({error:'Không đọc được bảng usage hiện tại; kiểm tra binding DB và schema.'},503);}
}
