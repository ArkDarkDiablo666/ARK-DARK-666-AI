import {requireWorkspaceAdmin,workspaceAuthError} from '../../lib/workspace-admin-v77.js';
import { createCollabTicket, consumeCollabTicket, collabCookie, validCollabDocument, } from '../../lib/collab-session-v74.js';

const json = (body, status = 200, headers = {}) => Response.json(body, { status,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
const sameOrigin = request => request.headers.get('origin') === new URL(request.url).origin && request.headers.get('sec-fetch-site') !== 'cross-site';
const configured = env => !!env.DB && !!env.ARK66_CLOUD && String(env.ARK66_SERVICE_SECRET || '').length >= 32;

export async function onRequestPost({ request, env }) {
  try {
    if (!sameOrigin(request)) return json({ error: 'Origin không hợp lệ.' }, 403);
    if (!configured(env)) return json({ error: 'Chưa cấu hình D1 hoặc Cloud Engine cho cộng tác.' }, 503);
    const gate = await requireWorkspaceAdmin(request,env);
    if(gate.status!==200)return json(workspaceAuthError(gate.status),gate.status);
    const user=gate.user;
    const raw = await request.text();
    if (raw.length > 512) return json({ error: 'Yêu cầu quá lớn.' }, 413);
    let body; try { body = JSON.parse(raw); } catch { return json({ error: 'JSON không hợp lệ.' }, 400); }
    if (!validCollabDocument(body?.id)) return json({ error: 'Tài liệu không hợp lệ.' }, 400);
    const ticket = await createCollabTicket(env, user.email, body.id);
    return json({ ready: true, expiresAt: ticket.expiresAt }, 200, { 'set-cookie': collabCookie(body.id, ticket.token) });
  } catch (error) {
    return json({ error: error?.status ? error.message : 'Không tạo được phiên cộng tác. Kiểm tra migration 0074 và D1.' }, error?.status || 503);
  }
}

export async function onRequestGet({ request, env }) {
  try {
    if (!sameOrigin(request) || request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Forbidden', { status: 403 });
    const id = new URL(request.url).searchParams.get('id');
    if (!validCollabDocument(id)) return new Response('Invalid document', { status: 400 });
    if (!configured(env)) return new Response('Unavailable', { status: 503 });
    const gate=await requireWorkspaceAdmin(request,env);
    if(gate.status!==200)return new Response('Unauthorized',{status:gate.status});
    let session = await consumeCollabTicket(request, env, id);
    // One-use ticket is required; a valid Admin cookie alone cannot replay a socket.
    if (!session?.owner) return new Response('Unauthorized', {status:401});
    if (String(session.owner).toLowerCase()!==gate.user.email) return new Response('Forbidden', {status:403});
    // Cloud Worker kiểm tra lại ACL tài liệu khi kết nối và mỗi delta/presence.
    return env.ARK66_CLOUD.fetch('https://ark66.internal/collab69', { method: 'GET', headers: {
      upgrade: 'websocket', 'x-ark66-secret': env.ARK66_SERVICE_SECRET,
      'x-ark-owner': session.owner.toLowerCase(), 'x-ark-document': id.toLowerCase(),
      'x-ark-collab-expiry': String(session.expires_at)
    } });
  } catch { return new Response('Unavailable', { status: 503 }); }
}
