import { verifyGoogle, logEvent } from "../../../lib/auth.js";
import { executeDynamicRead } from "../../../lib/gen/connector-dynamic.js";
const J=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
export async function onRequestPost({request,env}) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return J({error:"Origin không hợp lệ"},403);
  try {
    const user=await verifyGoogle(request.headers.get("x-google-id") || "",env);
    if(!user) return J({error:"Chưa đăng nhập"},401);
    const b=await request.json();
    const result=await executeDynamicRead(env,user.email,b.provider,b.operation,b.params||{});
    await logEvent(env,"connector_dynamic_read",user.email,b.provider+":"+b.operation);
    return J(result);
  } catch(e) { return J({error:String(e.message||e).slice(0,250)},Number(e.status)||400); }
}
