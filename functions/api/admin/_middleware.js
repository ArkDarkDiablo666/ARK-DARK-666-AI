// ARK_ADMIN_SESSION_7D_V1 - protect every /api/admin/* route centrally.
// Legacy bearer headers are accepted ONLY at /api/admin/session (Google exchange).
import { userFromAdminCookie, rawSessionCookie } from "../../../lib/admin-session.js";
import { isAdmin } from "../../../lib/auth.js";
import {isAccountLocked} from "../../../lib/account-locks.js";
const j = (msg,status) => new Response(JSON.stringify({error:msg}),{status,headers:{"content-type":"application/json", "cache-control":"no-store"}});
export async function onRequest({request,env,next}) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!["GET","HEAD","OPTIONS"].includes(request.method) &&
     (!origin || origin !== url.origin || site === "cross-site")) {
    return j("Cross-origin Admin request bị từ chối",403);
  }
  if (url.pathname === "/api/admin/session") return next();
  try {
    const user = await userFromAdminCookie(request,env);
    if (!isAdmin(user,env)) return j("Phiên Admin hết hạn hoặc không có quyền",401);
    if(await isAccountLocked(env,user.email))return j("Tài khoản Admin bị khóa",403);
    const raw = rawSessionCookie(request);
    const headers = new Headers(request.headers);
    headers.set("x-google-id", "ark7d." + raw); // internal only, validated AGAIN by each route
    const forwarded = new Request(request,{headers});
    return next(forwarded);
  } catch (e) {
    console.error("ARK Admin session validation failed", e?.name || "Error");
    return j("Không xác minh được phiên Admin",503);
  }
}
