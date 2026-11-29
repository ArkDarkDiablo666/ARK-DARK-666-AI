// ARK_ADMIN_SESSION_7D_V1 - opaque, revocable 7-day session stored as SHA-256 in D1.
// Do not put raw Google tokens or the session cookie into browser storage/logs.
const COOKIE = "__Host-ark_admin_sid";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const encoder = new TextEncoder();
const hex = (u8) => Array.from(u8, b => b.toString(16).padStart(2, "0")).join("");
const digest = async (value) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));

export function rawSessionCookie(request) {
  const cookies = request.headers.get("cookie") || "";
  const hit = cookies.match(/(?:^|;\s*)__Host-ark_admin_sid=([0-9a-f]{64})(?:;|$)/);
  return hit ? hit[1] : "";
}
export function cookieHeader(token) {
  return `${COOKIE}=${token}; Path=/; Max-Age=604800; Secure; HttpOnly; SameSite=Strict`;
}
export function clearCookieHeader() {
  return `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict`;
}
export async function userFromAdminToken(env, token) {
  if (!env.DB || !/^[0-9a-f]{64}$/.test(String(token || ""))) return null;
  const now = Date.now();
  const row = await env.DB.prepare(
    "SELECT email, sub, expires_at FROM ark_admin_sessions WHERE token_hash=? AND expires_at>?"
  ).bind(await digest(token), now).first();
  if (!row || !row.email || !Number.isFinite(Number(row.expires_at))) return null;
  return { email: String(row.email).toLowerCase(), sub: String(row.sub || ""), name: String(row.email) };
}
export async function userFromAdminCookie(request, env) {
  return userFromAdminToken(env, rawSessionCookie(request));
}
export async function createAdminSession(env, user) {
  if (!env.DB) throw new Error("Missing D1 DB binding");
  if (!user?.email) throw new Error("Missing verified admin identity");
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO ark_admin_sessions(token_hash,email,sub,created_at,expires_at) VALUES(?,?,?,?,?)"
  ).bind(await digest(token), String(user.email).toLowerCase(), String(user.sub || ""), now, now + TTL_MS).run();
  // Best effort, never log or expose session tokens.
  await env.DB.prepare("DELETE FROM ark_admin_sessions WHERE expires_at<=?").bind(now).run().catch(() => {});
  return { token, expiresAt: now + TTL_MS };
}
export async function revokeAdminSession(request, env) {
  const token = rawSessionCookie(request);
  if (token && env.DB) {
    await env.DB.prepare("DELETE FROM ark_admin_sessions WHERE token_hash=?")
      .bind(await digest(token)).run();
  }
}
export const ARK_ADMIN_SESSION_VERSION = "ARK_ADMIN_SESSION_7D_V1";
