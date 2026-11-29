import { userFromAdminCookie } from "../../../lib/admin-session.js";
import { verifyGoogle, isAdmin, logEvent } from "../../../lib/auth.js";
import { recordActivity } from "../../../lib/activity.js"; // ARK_ACTIVITY_V1_CATALOG
import { catalogFor, platformById, NATIVE, presetFor, validateManifest, trustedUrl, envKeys } from "../../../lib/gen/connector-hub.js";

const J = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const plain = x => x && typeof x === "object" && !Array.isArray(x);

async function draftWithAI(env, prompt) {
  if (!env.ANTHROPIC_API_KEY) throw new Error("Cần ANTHROPIC_API_KEY để dùng AI setup.");
  const system = `Bạn đang tạo BẢN NHÁP cấu hình một nhà cung cấp OAuth2 cho ARK AI. TUYỆT ĐỐI KHÔNG khẳng định URL đã được xác minh nếu không có dữ liệu xác minh. Chỉ trả một JSON thuần, KHÔNG Markdown. Schema:
{"id":"slug_lowercase","name":"Tên","category":"Nhóm","description":"Mô tả","auth_url":"https://...","token_url":"https://...","api_base":"https://...","scopes":"","token_auth":"body|basic","scope_param":"scope","scope_separator":"space|comma","pkce":false,"extra_params":{},"operations":[{"id":"list","label":"Tác vụ đọc","method":"GET","path":"/v1/..."}],"verification_notes":"Những điều phải xác minh với tài liệu chính thức"}
Nếu chưa chắc endpoint, để chuỗi rỗng và giải thích trong verification_notes. Không dùng URL http, IP nội bộ, khoá/token thật. Chỉ thao tác ĐỌC; không POST tới endpoint có side effects, không GraphQL mutation. Không tự nhận là đã deploy hay kết nối được.`;
  const base = String(env.API_BASE_URL || env.AI_BASE_URL || "https://api.anthropic.com/v1").replace(/\/+$/, "");
  const resp = await fetch(base + "/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: env.CLAUDE_MODEL || env.AI_MODEL || "claude-sonnet-5-5", max_tokens: 2000, temperature: 0.1, system, messages: [{ role: "user", content: prompt.slice(0, 2000) }] }),
    redirect: "manual"
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error?.message || `AI HTTP ${resp.status}`);
  const raw = (data.content || []).map(x => x.text || "").join("");
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("AI chưa tạo được JSON hợp lệ.");
  return JSON.parse(raw.slice(a, b + 1));
}

async function saveManifest(env, p) {
  if (!plain(p)) throw new Error("Thiếu bản cấu hình.");
  if (NATIVE.has(p.id)) throw new Error("Không được thay thế adapter gốc.");
  const manifest = {
    id: String(p.id || "").trim().toLowerCase(), name: String(p.name || "").trim(), category: String(p.category || "Khác").trim(),
    description: String(p.description || "").slice(0, 500), auth_url: String(p.auth_url || "").trim(), token_url: String(p.token_url || "").trim(),
    api_base: String(p.api_base || "").trim(), scopes: String(p.scopes || "").slice(0, 800),
    token_auth: p.token_auth || "body", scope_param: p.scope_param || "scope", scope_separator: p.scope_separator || "space", pkce: !!p.pkce,
    extra_params: plain(p.extra_params) ? p.extra_params : {}, operations: Array.isArray(p.operations) ? p.operations : []
  };
  validateManifest(manifest, env);
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO connector_platforms
    (id,name,category,description,auth_url,token_url,api_base,scopes,token_auth,scope_param,scope_separator,pkce,extra_params,operations,status,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    name=excluded.name,category=excluded.category,description=excluded.description,auth_url=excluded.auth_url,
    token_url=excluded.token_url,api_base=excluded.api_base,scopes=excluded.scopes,token_auth=excluded.token_auth,
    scope_param=excluded.scope_param,scope_separator=excluded.scope_separator,pkce=excluded.pkce,
    extra_params=excluded.extra_params,operations=excluded.operations,status='draft',updated_at=excluded.updated_at`)
    .bind(manifest.id,manifest.name,manifest.category,manifest.description,manifest.auth_url,manifest.token_url,manifest.api_base,
      manifest.scopes,manifest.token_auth,manifest.scope_param,manifest.scope_separator,manifest.pkce ? 1 : 0,
      JSON.stringify(manifest.extra_params),JSON.stringify(manifest.operations),"draft",now,now).run();
  await env.DB.prepare("INSERT INTO connector_provider_settings(provider,enabled,updated_at) VALUES(?,0,?) ON CONFLICT(provider) DO UPDATE SET enabled=0,updated_at=excluded.updated_at").bind(manifest.id,now).run();
  return manifest.id;
}

async function route(request, env, admin, email) {
  
  // ARK_CONNECTOR_SCOPED_CATALOG_V8

  if (request.method === "GET") {
    const view =
      new URL(request.url)
        .searchParams.get("view") || "user";

    if (!["admin", "user"].includes(view)) {
      return J({
        error: "View không hợp lệ."
      }, 400);
    }

    if (view === "admin" && !admin) {
      return J({
        error:
          "Phiên đăng nhập không có quyền Admin. " +
          "Hãy đăng nhập lại trang Admin."
      }, 403);
    }

    const visibleAdmin =
      view === "admin" && admin;

    return J({
      admin: visibleAdmin,
      email,
      platforms: await catalogFor(
        env,
        email,
        visibleAdmin
      )
    });
  }

  if (request.method !== "POST") return J({ error: "Method not allowed" }, 405);
  if (request.headers.get("origin") !== new URL(request.url).origin) return J({ error: "Origin không hợp lệ." }, 403);
  if (!admin) return J({ error: "Chỉ Admin quản lý nền tảng." }, 403);
  if (Number(request.headers.get("content-length") || 0) > 50000) return J({ error: "Payload quá lớn." }, 413);
  const b = await request.json();
  if (!plain(b)) throw new Error("JSON sai định dạng.");
  const op = b.op, id = String(b.id || "");
  if (op === "ai_draft") {
    const draft = await draftWithAI(env, String(b.prompt || ""));
    return J({ draft, warning: "Bản nháp AI CHƯA xác minh. Cần đối chiếu tài liệu OAuth và duyệt trước khi bật." });
  }
  if (op === "save") {
    const saved = await saveManifest(env, b.platform);
    await logEvent(env, "connector_manifest_draft", email, saved);
    return J({ ok: true, id: saved, status: "draft" });
  }
  const p = await platformById(env, id);
  if (!p) return J({ error: "Không tìm thấy nền tảng." }, 404);
  if (op === "approve") {
    if (p.integration !== "oauth2" || p.source === "preset" || p.status !== "draft") throw new Error("Chỉ duyệt được manifest tùy chỉnh ở trạng thái draft.");
    if (!p.auth_url || !p.token_url || !p.api_base) throw new Error("Chưa có đủ Auth URL, Token URL và API Base.");
    validateManifest(p, env);
    await env.DB.prepare("UPDATE connector_platforms SET status='approved',updated_at=? WHERE id=?").bind(Date.now(),id).run();
    await logEvent(env,"connector_manifest_approved",email,id);
    return J({ ok:true, status:"approved" });
  }
  if (op === "toggle") {
    if (typeof b.enabled !== "boolean") throw new Error("enabled phải boolean.");
    if (b.enabled) {
      if (p.integration === "draft" || p.status === "draft") throw new Error("Phải hoàn thiện và duyệt cấu hình trước khi bật.");
      if (p.integration === "oauth2") {
        for (const url of [p.auth_url, p.token_url, p.api_base]) if (url) trustedUrl(url, env);
        const keys = envKeys(p);
        if (!env[keys.id] || !env[keys.secret]) throw new Error(`Thiếu Cloudflare secrets: ${keys.id}, ${keys.secret}`);
      }
    }
    await env.DB.prepare("INSERT INTO connector_provider_settings(provider,enabled,updated_at) VALUES(?,?,?) ON CONFLICT(provider) DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at").bind(id,b.enabled?1:0,Date.now()).run();
    await logEvent(env,"connector_toggle",email,`${id}:${b.enabled}`);
    return J({ ok:true, enabled:b.enabled });
  }
  if (op === "hide" || op === "unhide") {
    if (op === "hide") {
      await env.DB.prepare("INSERT OR IGNORE INTO connector_hidden(provider) VALUES(?)").bind(id).run();
      await env.DB.prepare("INSERT INTO connector_provider_settings(provider,enabled,updated_at) VALUES(?,0,?) ON CONFLICT(provider) DO UPDATE SET enabled=0,updated_at=excluded.updated_at").bind(id,Date.now()).run();
    } else await env.DB.prepare("DELETE FROM connector_hidden WHERE provider=?").bind(id).run();
    await logEvent(env,"connector_visibility",email,`${id}:${op}`);
    return J({ ok:true });
  }
  if (op === "delete") {
    if (NATIVE.has(id)) throw new Error("Không được xóa adapter gốc. Có thể tắt.");
    if (p.source === "preset") throw new Error("Nền tảng mặc định chỉ có thể ẩn, không thể xóa hẳn.");
    await env.DB.batch([
      env.DB.prepare("DELETE FROM connector_platforms WHERE id=?").bind(id),
      env.DB.prepare("DELETE FROM connected_accounts WHERE provider=?").bind(id),
      env.DB.prepare("DELETE FROM connector_oauth_states WHERE provider=?").bind(id),
      env.DB.prepare("DELETE FROM connector_provider_settings WHERE provider=?").bind(id),
      env.DB.prepare("DELETE FROM connector_hidden WHERE provider=?").bind(id)
    ]);
    await logEvent(env,"connector_manifest_deleted",email,id);
    return J({ ok:true, note:"Đã xóa cấu hình và token cục bộ; chưa thu hồi token trên nhà cung cấp." });
  }
  throw new Error("Lệnh không hỗ trợ.");
}

export async function onRequest({ request, env }) {
  try {
    if (!env.DB) throw new Error("Chưa có D1 env.DB.");
    // ARK_CATALOG_COOKIE_REAL_V4_20261115
    // Cookie Admin chỉ quản lý catalog, không thay OAuth người dùng.
    const targetUrl = new URL(request.url);
    const useAdminCookie =
      (request.method === "GET" &&
       targetUrl.searchParams.get("view") === "admin") ||
       request.method === "POST";

    const cookieUser = useAdminCookie
      ? await userFromAdminCookie(request,env)
          .catch(() => null)
      : null;

    const verifiedAdmin =
      cookieUser && isAdmin(cookieUser,env)
        ? cookieUser
        : null;

    const user = verifiedAdmin || await verifyGoogle(
      request.headers.get("x-google-id") || "",env
    ).catch(() => null);
    if (!user) return J({ error:"Chưa đăng nhập ARK AI." },401);
    const bodyCopy = request.method === 'POST' ? request.clone() : null;
    // ARK_ACTIVITY_V4_CATALOG_ERRORS
    let response;
    try { response = await route(request,env,isAdmin(user,env),user.email); }
    catch (err) { response = J({error:String(err?.message||err).slice(0,250)},400); }
    if (bodyCopy && isAdmin(user,env)) {
      const body = await bodyCopy.json().catch(()=>({}));
      const op = String(body?.op||'').slice(0,40).replace(/[^a-z0-9_]/gi,'');
      if (op) await recordActivity(env,{category:op==='ai_draft'?'request_system':'log_user',actor:user.email,action:op==='ai_draft'?'admin.ai.connector_draft':'admin.connector.'+op,
        status:response.ok?'ok':'error',detail:{provider:String(body?.id||'').slice(0,80)}});
    }
    return response;
  } catch(e) { return J({ error:String(e.message||e).slice(0,250) },400); }
}
