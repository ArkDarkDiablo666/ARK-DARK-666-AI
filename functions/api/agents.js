// Route: GET /api/agents?task=chat (công khai, chỉ đọc) — danh sách agent cho ô chọn ở giao diện.
// Đặt tại functions/api/agents.js
import { listAgentsFor } from "../../lib/gen/agents.js";

export async function onRequestGet({ request, env }) {
  const task = new URL(request.url).searchParams.get("task") || "chat";
  const list = await listAgentsFor(env, task).catch(() => []);
  const pub = list.map((a) => ({ id: a.id, name: a.name, isDefault: a.isDefault }));   // không lộ persona/tools cho client
  return new Response(JSON.stringify({ agents: pub }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}