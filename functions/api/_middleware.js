// Khoá cả trang: nếu đặt biến SITE_PASSWORD thì phải nhập mật khẩu mới vào được (kể cả /api).
// Không đặt SITE_PASSWORD thì trang mở tự do như trước.
const enc = new TextEncoder();
async function token(pw) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(`${pw}|ptv-v1`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const page = (err) => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Đăng nhập</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#f4f1f1;font-family:"Segoe UI",system-ui,sans-serif}
form{width:min(360px,90vw);background:#18181b;border:1px solid #2f2a2b;border-radius:20px;padding:28px;box-shadow:0 0 60px rgba(225,29,46,.15)}
h1{margin:0 0 4px;font-size:22px}p{margin:0 0 18px;color:#a3999a;font-size:14px}
input{width:100%;padding:12px 14px;border-radius:12px;border:1px solid #2f2a2b;background:#0b0b0c;color:inherit;font-size:16px}
input:focus{outline:2px solid #e11d2e;outline-offset:1px}
button{width:100%;margin-top:14px;padding:12px;border:0;border-radius:12px;background:#e11d2e;color:#fff;font-weight:700;font-size:16px;cursor:pointer}
button:hover{background:#ff3b4a}.err{color:#ff6b6b;margin:10px 0 0;font-size:14px}
</style></head><body><form method="post" action="/__login">
<h1>ARK AI</h1><p>Nhập mật khẩu để tiếp tục.</p>
<input type="password" name="password" placeholder="Mật khẩu" autocomplete="current-password" autofocus required>
<button type="submit">Vào</button>${err ? '<p class="err">Sai mật khẩu, thử lại.</p>' : ""}
</form></body></html>`;
const html = (body, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });

export async function onRequest({ request, env, next }) {
  const pw = env.SITE_PASSWORD;
  if (!pw) return next();
  const want = await token(pw);
  const url = new URL(request.url);

  if (url.pathname === "/__login" && request.method === "POST") {
    const given = String((await request.formData()).get("password") || "");
    if (!same(await token(given), want)) { await new Promise((r) => setTimeout(r, 800)); return html(page(true), 401); }
    return new Response(null, {
      status: 303,
      headers: { Location: "/", "Set-Cookie": `ptv_auth=${want}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax` },
    });
  }

  const jr = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json", "cache-control": "no-store", ...h } });
  // Đăng nhập qua chính /api/generate (đường này chắc chắn đi qua Functions)
  const login = request.headers.get("x-site-login");
  if (url.pathname === "/api/generate" && request.method === "POST" && login !== null) {
    let given = "";
    try { given = decodeURIComponent(login); } catch {}
    if (!same(await token(given), want)) { await new Promise((r) => setTimeout(r, 800)); return jr({ error: "Sai mật khẩu" }, 401); }
    return jr({ ok: true }, 200, { "Set-Cookie": `ptv_auth=${want}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax` });
  }
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ptv_auth=([0-9a-f]+)/);
  if (m && same(m[1], want)) return url.pathname === "/api/generate" && request.method === "GET" ? jr({ ok: true }) : next();
  if (url.pathname.startsWith("/api/")) return new Response(JSON.stringify({ error: "Chưa đăng nhập" }), { status: 401, headers: { "content-type": "application/json" } });
  return html(page(false), 401);
}