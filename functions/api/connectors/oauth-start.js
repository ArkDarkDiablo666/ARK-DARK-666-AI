import { verifyGoogle } from "../../../lib/auth.js";
import { dynamicOauthUrl } from "../../../lib/gen/connector-dynamic.js";
const J = (x,s=200,h={}) => new Response(JSON.stringify(x),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...h}});
export async function onRequestPost({request,env}) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return J({error:"Origin không hợp lệ."},403);
  try {
    const user=await verifyGoogle(request.headers.get("x-google-id") || "",env);
    if (!user) return J({error:"Chưa đăng nhập."},401);
    const body=await request.json();
    const {url,state}=await dynamicOauthUrl(env,body.provider,user.email,new URL(request.url).origin);
    return J({url},200,{"set-cookie":`__Host-ark_v4_state=${state}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=300`});
  } catch(e) { return J({error:String(e.message||e).slice(0,250)},400); }
}
