// Route: /api/admin/skills (chỉ admin). GET danh sách; POST tạo; PUT cập nhật (id trong body); DELETE ?id=
// Đặt tại functions/api/admin/skills.js
import { verifyGoogle, isAdmin } from "../../../lib/auth.js";
import { listSkills, createSkill, updateSkill, deleteSkill, getSkillTabs, setSkillTabs } from "../../../lib/gen/agents.js";
import {validateSkill} from "../../../lib/ark-v45-guard.js"; // ARK_V45_SKILL_VALIDATION

const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
async function guard(request, env) { const u = await verifyGoogle(request.headers.get("x-google-id"), env).catch(() => null); return isAdmin(u, env); }

export async function onRequest({ request, env }) {
  if (!(await guard(request, env))) return J({ error: "Chỉ admin được dùng" }, 403);
  try {
    // tabs: { <skillId>: "chat,code" | "all" } = tab nào đang áp dụng skill này trực tiếp (không qua agent)
    if (request.method === "GET") return J({ skills: await listSkills(env), tabs: await getSkillTabs(env) });
    if (!["GET", "POST", "PUT", "DELETE"].includes(request.method)) return J({error:"Method not allowed"},405);
    const body = ["POST", "PUT"].includes(request.method) ? await request.json() : {};
    if (request.method === "POST") { const invalid=validateSkill(body); if(invalid)return J({error:invalid},400); const id = await createSkill(env, body); if (body.tabs !== undefined) await setSkillTabs(env, id, body.tabs); return J({ id }); }
    if (request.method === "PUT") { const invalid=validateSkill(body); if(invalid)return J({error:invalid},400); const id = String(body.id || ""); if(!id || id.length>128)return J({error:"ID không hợp lệ"},400); await updateSkill(env, id, body); if (body.tabs !== undefined) await setSkillTabs(env, id, body.tabs); return J({ ok: true }); }
    if (request.method === "DELETE") { await deleteSkill(env, String(new URL(request.url).searchParams.get("id") || "")); return J({ ok: true }); }
    return J({ error: "Phương thức không hỗ trợ" }, 405);
  } catch (e) { console.error("[ARK admin skills] API failure", e); return J({ error: "Không thể xử lý yêu cầu skill." }, 500); }
}