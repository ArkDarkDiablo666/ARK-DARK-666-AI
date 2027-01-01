// ARK_USER_TABS_6_POLICY_V1_20261115
// Route: /api/admin/settings  — GET: đọc cài đặt tab; POST {tabs:{chat:true,...}}: lưu.
// Đặt tại functions/api/admin/settings.js. Chỉ email trong ADMIN_EMAILS mới dùng được.
import { verifyGoogle, isAdmin, logEvent } from "../../../lib/auth.js";

const TABS = ["chat", "image", "video", "code", "film", "connections", "documents", "data", "marketing", "audio", "research", "library"];
const DEFAULT_TABS = { chat: true, image: true, video: false, code: true, film: false, connections: true, documents: true, data: true, marketing: true, audio: true, research: true, library: true };
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

async function ensure(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)").run();
}

async function current(env) {
  await ensure(env);
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'tabs'").first();
  let saved = null;
  try { saved = r && r.value ? JSON.parse(r.value) : null; } catch {}
  return Object.fromEntries(TABS.map((k) => [k, saved && typeof saved === "object" && typeof saved[k] === "boolean" ? saved[k] : DEFAULT_TABS[k]]));
}

export async function onRequestGet(ctx) {
  try { return await getSettings(ctx); }
  catch (e) { return json({ error: "Lỗi máy chủ: " + ((e && e.message) || e) }, 500); }
}

async function getSettings({ request, env }) {
  const me = await verifyGoogle(request.headers.get("x-google-id"), env);
  if (!isAdmin(me, env)) return json({ error: "Không có quyền admin" }, 403);
  if (!env.DB) return json({ error: "Chưa gắn D1 DB" }, 503);
  return json({ tabs: await current(env) });
}

export async function onRequestPost(ctx) {
  try { return await saveSettings(ctx); }
  catch (e) { return json({ error: "Lỗi máy chủ: " + ((e && e.message) || e) }, 500); }
}

async function saveSettings({ request, env }) {
  const me = await verifyGoogle(request.headers.get("x-google-id"), env);
  if (!isAdmin(me, env)) return json({ error: "Không có quyền admin" }, 403);
  if (!env.DB) return json({ error: "Chưa gắn D1 DB" }, 503);
  const body = await request.json().catch(() => null);
  if (!body || !body.tabs || typeof body.tabs !== "object" || Array.isArray(body.tabs)) return json({ error: "Dữ liệu không hợp lệ" }, 400);
  if (Object.entries(body.tabs).some(
    ([k,v]) => !TABS.includes(k) || typeof v !== "boolean"
  )) return json({
    error:"Cài đặt tab phải là true/false hợp lệ"
  },400);

  const previous = await current(env);

  const tabs = Object.fromEntries(
    TABS.map(k => [
      k,
      Object.prototype.hasOwnProperty.call(
        body.tabs, k
      ) ? body.tabs[k] : previous[k]
    ])
  );
  if (!Object.values(tabs).some(Boolean)) return json({ error: "Cần bật ít nhất một tab" }, 400);
  await ensure(env);
  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES ('tabs', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(JSON.stringify(tabs)).run();
  await logEvent(env, "settings_update", me.email, JSON.stringify(tabs));
  return json({ ok: true, tabs });
}