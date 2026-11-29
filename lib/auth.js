import {isAccountLocked} from "./account-locks.js"; // ARK_DIRECT_5IN1_20261115
import { userFromAdminToken } from "./admin-session.js"; // ARK_ADMIN_SESSION_7D_V1
// Xác thực đăng nhập Google và phân quyền admin. Dùng chung cho các Pages Function.
// Biến môi trường:
//   GOOGLE_CLIENT_ID  Client ID kiểu "Web application" trong Google Cloud Console
//   ADMIN_EMAILS      danh sách email admin, cách nhau bằng dấu phẩy
//   REQUIRE_LOGIN     "1" để bắt buộc đăng nhập mới được dùng app

const tokenCache = new Map();   // token -> { user, exp }  (nhớ trong một instance Worker)
const touched = new Map();      // email -> thời điểm cập nhật gần nhất

// Nhận cả ID token (JWT, bắt đầu bằng "eyJ") và access token (OAuth, bắt đầu bằng "ya29.").
// Access token được kiểm tra qua tokeninfo: aud phải trùng GOOGLE_CLIENT_ID và có email đã xác minh.
async function verifyGoogleOriginal(token, env) {
  if (typeof token === "string" && token.startsWith("ark7d.")) {
    return userFromAdminToken(env, token.slice(6));
  }
  if (typeof token !== "string" || !token || !env?.GOOGLE_CLIENT_ID) return null;
  const hit = tokenCache.get(token);
  if (hit && hit.exp > Date.now()) return hit.user;

  const isId = token.startsWith("eyJ");
  const url = "https://oauth2.googleapis.com/tokeninfo?" + (isId ? "id_token=" : "access_token=") + encodeURIComponent(token);
  const r = await fetch(url).catch(() => null);
  if (!r || !r.ok) return null;
  const j = await r.json().catch(() => null);
  if (!j || typeof j !== "object") return null;

  const audOk = (j.aud || j.azp || j.issued_to) === env.GOOGLE_CLIENT_ID;
  const verified = j.email_verified === "true" || j.email_verified === true || j.verified_email === true || j.verified_email === "true";
  if (!audOk || !verified || !j.email) return null;

  const user = { email: j.email.toLowerCase(), name: j.name || j.email, sub: j.sub || j.user_id || "", picture: j.picture || "" };
  const ttl = isId ? Number(j.exp) * 1000 - Date.now() : Number(j.expires_in) * 1000;
  const exp = Math.min(Date.now() + 5 * 60e3, Date.now() + Math.max(0, ttl));
  tokenCache.set(token, { user, exp });
  if (tokenCache.size > 500) tokenCache.clear();
  return user;
}

export function isAdmin(user, env) {
  if (!user) return false;
  const list = (env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(user.email);
}

// Ghi người dùng lần đầu (tạo sự kiện "signup") và cập nhật lần cuối truy cập, tối đa 1 lần / 10 phút
export async function touchUser(env, user) {
  if (!env.DB) return;
  const now = Date.now();
  if (touched.has(user.email) && now - touched.get(user.email) < 10 * 60e3) return;
  const ins = await env.DB.prepare(
    "INSERT OR IGNORE INTO users (email,name,sub,picture,first_seen,last_seen) VALUES (?,?,?,?,?,?)"
  ).bind(user.email, user.name, user.sub, user.picture, now, now).run();
  if (ins.meta && ins.meta.changes) await logEvent(env, "signup", user.email, "");
  await env.DB.prepare("UPDATE users SET name=?, picture=?, last_seen=? WHERE email=?")
    .bind(user.name, user.picture, now, user.email).run();
  touched.set(user.email, now);   // chỉ nhớ khi đã ghi được; lỗi thì lần gọi sau thử lại
}

export async function logEvent(env, kind, actor, detail) {
  if (!env.DB) return;
  await env.DB.prepare("INSERT INTO events (ts,kind,actor,detail) VALUES (?,?,?,?)")
    .bind(Date.now(), kind, actor || null, String(detail || "").slice(0, 2000)).run().catch(() => {});
}
export async function verifyGoogle(token,env){
 const user=await verifyGoogleOriginal(token,env);
 if(!user)return null;
 if(await isAccountLocked(env,user.email))return null;
 return user;
}
