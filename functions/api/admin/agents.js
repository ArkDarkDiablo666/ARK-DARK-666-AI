// Route: /api/admin/agents — CRUD agent cho admin (GET danh sách đầy đủ, POST tạo, PUT sửa, DELETE xoá).
// Đặt tại functions/api/admin/agents.js
import { verifyGoogle, isAdmin, logEvent } from "../../../lib/auth.js";
import { availableAgents, createAgent, updateAgent, deleteAgent } from "../../../lib/gen/agents.js";
import { validateAgent } from "../../../lib/ark-v45-guard.js"; // ARK_V45_AGENT_VALIDATION

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json; charset=utf-8" } });

async function requireAdmin(request, env) {
  const user = await verifyGoogle(request.headers.get("x-google-id"), env).catch(() => null);
  return user && isAdmin(user, env) ? user : null;
}

export async function onRequestGet({ request, env }) {
  const user = await requireAdmin(request, env);
  if (!user) return json({ error: "Không có quyền" }, 403);
  return json({ agents: await availableAgents(env) });
}

export async function onRequestPost({ request, env }) {
  const user = await requireAdmin(request, env);
  if (!user) return json({ error: "Không có quyền" }, 403);
  const body = await request.json().catch(() => ({}));
  const invalid = validateAgent(body); if (invalid) return json({error:invalid},400);
  try {
    const id = await createAgent(env, body);
    await logEvent(env, "agent_create", user.email, JSON.stringify({ id, name: body.name, tasks: body.tasks }));
    return json({ id });
  } catch (e) { return json({ error: e.message }, 500); }
}

export async function onRequestPut({ request, env }) {
  const user = await requireAdmin(request, env);
  if (!user) return json({ error: "Không có quyền" }, 403);
  const body = await request.json().catch(() => ({}));
  if (!body.id || typeof body.id!=="string" || body.id.length>128) return json({error:"ID không hợp lệ"},400);
  const invalid = validateAgent(body); if(invalid)return json({error:invalid},400);
  try {
    await updateAgent(env, body.id, body);
    await logEvent(env, "agent_update", user.email, JSON.stringify({ id: body.id }));
    return json({ ok: true });
  } catch (e) { return json({ error: e.message }, 500); }
}

export async function onRequestDelete({ request, env }) {
  const user = await requireAdmin(request, env);
  if (!user) return json({ error: "Không có quyền" }, 403);
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return json({ error: "Thiếu id" }, 400);
  try {
    await deleteAgent(env, id);
    await logEvent(env, "agent_delete", user.email, JSON.stringify({ id }));
    return json({ ok: true });
  } catch (e) { return json({ error: e.message }, 500); }
}