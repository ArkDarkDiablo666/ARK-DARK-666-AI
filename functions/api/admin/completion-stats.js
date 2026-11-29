// ARK_COMPLETION_ADMIN_STATS_V1 - protected admin-only summary of server job state.
import { verifyGoogle, isAdmin } from '../../../lib/auth.js';
const J=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export async function onRequestGet({request,env}) {
  const user=await verifyGoogle(request.headers.get('x-google-id')||'',env).catch(()=>null);
  if(!isAdmin(user,env))return J({error:'Chỉ Admin được xem thống kê.'},403);
  if(!env.DB)return J({error:'Thiếu binding D1 DB'},503);
  try{
    const total=await env.DB.prepare('SELECT status,mode,COUNT(*) AS count,AVG(attempts) AS avg_attempts FROM ark_completion_jobs GROUP BY status,mode').all();
    const last=await env.DB.prepare('SELECT mode,status,attempts,created_at,updated_at FROM ark_completion_jobs ORDER BY created_at DESC LIMIT 30').all();
    const latency=await env.DB.prepare('SELECT duration_ms FROM ark_completion_attempts WHERE duration_ms>=0 ORDER BY created_at DESC LIMIT 500').all();
    const nums=(latency.results||[]).map(x=>Number(x.duration_ms)).filter(Number.isFinite).sort((a,b)=>a-b);
    const p95=nums.length?nums[Math.ceil(nums.length*.95)-1]:null;
    const recovery=await env.DB.prepare("SELECT COUNT(*) AS recovered FROM ark_completion_jobs WHERE status='passed' AND attempts>1").first();
    return J({ok:true,groups:total.results||[],recent:last.results||[],p95LatencyMs:p95,passedAfterRetry:Number(recovery?.recovered||0),scope:'Toàn hệ thống, không chứa nội dung prompt của người dùng'});
  }catch(e){console.error('[ARK Completion Stats]',e?.name);return J({error:'Không đọc được số liệu. Kiểm tra migration.'},503);}
}
