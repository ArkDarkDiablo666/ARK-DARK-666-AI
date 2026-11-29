// Route: /api/admin/custom-tools (chỉ admin). GET danh sách; POST tạo; PUT cập nhật (id trong body); DELETE ?id=
// Header khoá API lưu trong D1 nên route này chỉ trả cho admin.
// Đặt tại functions/api/admin/custom-tools.js
import { verifyGoogle, isAdmin } from "../../../lib/auth.js";
import { listCustomTools, createCustomTool, updateCustomTool, deleteCustomTool } from "../../../lib/gen/agents.js";
import {validateTool} from "../../../lib/ark-v45-guard.js"; // ARK_V45_TOOL_VALIDATION

const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
async function guard(request, env) { const u = await verifyGoogle(request.headers.get("x-google-id"), env).catch(() => null); return isAdmin(u, env); }

export async function onRequest({ request, env }) {
  try {
    if (!(await guard(request, env))) return J({ error: "Chỉ admin được dùng" }, 403);
    if (request.method === "GET") return J({ tools: await listCustomTools(env) });
    if (!["GET", "POST", "PUT", "DELETE"].includes(request.method)) return J({ error: "Method not allowed" }, 405);
    let body = {}; if (["POST","PUT"].includes(request.method)) { try { body=await request.json(); } catch { return J({error:"JSON không hợp lệ"},400); } if (!body || typeof body!=="object" || Array.isArray(body)) return J({error:"Body phải là object"},400); }
    if (request.method === "POST") { const invalid=validateTool(body); if(invalid)return J({error:invalid},400); return J({id:await createCustomTool(env,body)}); }
    if (request.method === "PUT") { const invalid=validateTool(body); if(invalid)return J({error:invalid},400); if(!body.id || String(body.id).length>128)return J({error:"ID không hợp lệ"},400); await updateCustomTool(env,String(body.id),body); return J({ok:true}); }
    if (request.method === "DELETE") { await deleteCustomTool(env, String(new URL(request.url).searchParams.get("id") || "")); return J({ ok: true }); }
    return J({ error: "Phương thức không hỗ trợ" }, 405);
  } catch (e) { console.error("[ARK admin custom-tools] error",e); return J({ error: "Lỗi xử lý công cụ phía máy chủ." }, 500); }
}
