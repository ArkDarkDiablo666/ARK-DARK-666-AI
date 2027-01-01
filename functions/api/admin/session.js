// ARK_ADMIN_SESSION_7D_V1 - Cloudflare Pages Functions /api/admin/session
import { verifyGoogle, isAdmin } from "../../../lib/auth.js";
import {isAccountLocked} from "../../../lib/account-locks.js";
import {
  userFromAdminCookie, createAdminSession, revokeAdminSession,
  cookieHeader, clearCookieHeader
} from "../../../lib/admin-session.js";

const j = (value, status=200, headers={}) => new Response(JSON.stringify(value), {
  status, headers: {"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff", ...headers}
});
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  return site !== "cross-site" && origin === new URL(request.url).origin;
}
export async function onRequestGet({request,env}) {
  try {
    const user = await userFromAdminCookie(request,env);
    if (!isAdmin(user,env)) return j({error:"Chưa đăng nhập Admin"},401);
    if (await isAccountLocked(env,user.email)) return j({error:"Tài khoản Admin đã bị khóa"},403);
    return j({ok:true, email:user.email, days:7});
  } catch { return j({error:"Chưa cấu hình phiên Admin trong D1"},503); }
}
export async function onRequestPost({request,env}) {
  if (!sameOrigin(request)) return j({error:"Origin không hợp lệ"},403);
  if (!env.DB) return j({error:"Thiếu D1 DB cho phiên Admin"},503);
  try {
    const google = request.headers.get("x-google-id") || "";
    // Google access token only during session creation. Never persisted in browser storage.
    if (!google || google.startsWith("ark7d.")) return j({error:"Thiếu token Google hợp lệ"},401);
    const user = await verifyGoogle(google,env);
    if (!isAdmin(user,env)) return j({error:"Google account không có quyền Admin"},403);
    const session = await createAdminSession(env,user);
    return j({ok:true,email:user.email,days:7,expiresAt:session.expiresAt},200,
      {"Set-Cookie":cookieHeader(session.token)});
  } catch { return j({error:"Không tạo được phiên Admin. Kiểm tra migration D1."},503); }
}
export async function onRequestDelete({request,env}) {
  if (!sameOrigin(request)) return j({error:"Origin không hợp lệ"},403);
  try { await revokeAdminSession(request,env); }
  catch { return j({error:"Không thu hồi được phiên Admin"},503); }
  return j({ok:true},200,{"Set-Cookie":clearCookieHeader()});
}
