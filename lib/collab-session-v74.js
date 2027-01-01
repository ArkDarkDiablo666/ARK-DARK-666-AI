// Vé một lần, ngắn hạn cho WebSocket; không đưa Google token vào URL hoặc JavaScript.
export const COLLAB_TICKET_TTL = 120000;
const DOCUMENT_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const TOKEN = /^[a-f0-9]{64}$/;
const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const digest = async value => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
export const validCollabDocument = id => typeof id === 'string' && DOCUMENT_ID.test(id);
export const collabCookieName = id => '__Secure-ark_collab_' + id.replaceAll('-', '').toLowerCase();
export const collabCookie = (id, token) => `${collabCookieName(id)}=${token}; Path=/api/ark-collab-v69; Max-Age=120; Secure; HttpOnly; SameSite=Strict`;
const schemas = new WeakMap();
export async function ensureCollabTicketSchema(db) {
  if (!schemas.has(db)) schemas.set(db, db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS ark74_collab_tickets (token_hash TEXT PRIMARY KEY, owner TEXT NOT NULL, document_id TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS ark74_collab_tickets_owner_expiry ON ark74_collab_tickets(owner, expires_at)'),
    db.prepare('CREATE INDEX IF NOT EXISTS ark74_collab_tickets_expiry ON ark74_collab_tickets(expires_at)')
  ]).catch(error => { schemas.delete(db); throw error; }));
  return schemas.get(db);
}

export async function createCollabTicket(env, owner, id, at = Date.now()) {
  if (!env.DB || !validCollabDocument(id) || !owner) throw Object.assign(Error('Chưa cấu hình phiên cộng tác.'), { status: 503 });
  await ensureCollabTicketSchema(env.DB);
  const token = hex(crypto.getRandomValues(new Uint8Array(32))), expiresAt = at + COLLAB_TICKET_TTL;
  await env.DB.prepare('DELETE FROM ark74_collab_tickets WHERE expires_at<=?').bind(at).run();
  const result = await env.DB.prepare(`INSERT INTO ark74_collab_tickets(token_hash,owner,document_id,created_at,expires_at)
    SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM ark74_collab_tickets WHERE owner=? AND expires_at>?)<24`)
    .bind(await digest(token), owner.toLowerCase(), id.toLowerCase(), at, expiresAt, owner.toLowerCase(), at).run();
  if (!result.meta?.changes) throw Object.assign(Error('Đang mở quá nhiều phiên cộng tác. Thử lại sau ít phút.'), { status: 429 });
  return { token, expiresAt };
}

export async function consumeCollabTicket(request, env, id, at = Date.now()) {
  if (!env.DB || !validCollabDocument(id)) return null;
  const name = collabCookieName(id) + '=';
  const entry = (request.headers.get('cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith(name));
  const token = entry?.slice(name.length) || '';
  if (!TOKEN.test(token)) return null;
  // Claim nguyên tử: hai kết nối đồng thời không thể dùng chung một vé.
  return env.DB.prepare('DELETE FROM ark74_collab_tickets WHERE token_hash=? AND document_id=? AND expires_at>? RETURNING owner,expires_at')
    .bind(await digest(token), id.toLowerCase(), at).first();
}
