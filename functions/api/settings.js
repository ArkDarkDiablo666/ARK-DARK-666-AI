import {readPolicy,publicPolicy} from "../../lib/user-policy-v88.js";
// ARK_USER_TABS_6_POLICY_V1_20261115
// Route: /api/settings (công khai). Trả về tab nào đang được bật do admin quyết định.
// Đặt tại functions/api/settings.js
const TABS = ["chat", "image", "video", "code", "film", "connections", "documents", "data", "marketing", "audio", "research", "library"];
const DEFAULT_TABS = { chat: true, image: true, video: false, code: true, film: false, connections: true, documents: true, data: true, marketing: true, audio: true, research: true, library: true };


export async function onRequestGet({ env }) {
  let saved = null;
  if (env.DB) {
    try {
      const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'tabs'").first();
      if (r && r.value) saved = JSON.parse(r.value);
    } catch {}
  }
  const tabs = Object.fromEntries(TABS.map((k) => [k, saved && typeof saved === "object" && typeof saved[k] === "boolean" ? saved[k] : DEFAULT_TABS[k]]));
  let userPolicy;try{userPolicy=await readPolicy(env)}catch{return Response.json({error:"Không tải được chính sách sử dụng."},{status:503,headers:{"cache-control":"no-store"}})}
  return new Response(JSON.stringify({ tabs, userPolicy:publicPolicy(userPolicy), requireLogin: env.REQUIRE_LOGIN === "1" }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}