import { verifyGoogle, logEvent } from "../../../lib/auth.js";
import { platformById } from "../../../lib/gen/connector-hub.js";
const J=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
export async function onRequestPost({request,env}) {
  if(request.headers.get("origin")!==new URL(request.url).origin) return J({error:"Origin không hợp lệ."},403);
  try {
    const user=await verifyGoogle(request.headers.get("x-google-id") || "",env);
    if(!user) return J({error:"Chưa đăng nhập."},401);
    const body=await request.json();
    const provider=String(body.provider||"");
    if(!await platformById(env,provider)) return J({error:"Nền tảng không tồn tại."},404);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM connected_accounts WHERE user_email=? AND provider=?").bind(user.email,provider),
      env.DB.prepare("UPDATE connector_pending_actions SET status='rejected' WHERE user_email=? AND provider=? AND status='pending'").bind(user.email,provider)
    ]);
    await logEvent(env,"connector_disconnect",user.email,provider);
    return J({ok:true,note:"Đã xóa token cục bộ. Nhà cung cấp có thể vẫn giữ quyền ứng dụng, hãy thu hồi tại trang bảo mật tài khoản nếu cần."});
  } catch(e) { return J({error:String(e.message||e).slice(0,250)},400); }
}
