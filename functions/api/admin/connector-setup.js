// ARK CONNECTOR SETUP WIZARD V1 - Read-only diagnostics. Never returns any OAuth secret value.
import { userFromAdminCookie } from "../../../lib/admin-session.js";
import { isAdmin } from "../../../lib/auth.js";
import { catalogFor, envKeys, trustedUrl } from "../../../lib/gen/connector-hub.js";
import { PROVIDERS, executeRead } from "../../../lib/gen/connector-core.js";
import { executeDynamicRead } from "../../../lib/gen/connector-dynamic.js";

const reply = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
});
const GOOGLE = new Set(["gmail", "drive", "docs", "sheets", "google_calendar", "slides", "google_forms", "google_tasks", "google_contacts", "youtube", "google_analytics", "search_console"]);
const DOCS = Object.freeze({
  Google: "https://console.cloud.google.com/apis/credentials",
  Microsoft: "https://entra.microsoft.com/",
  github: "https://github.com/settings/developers",
  figma: "https://www.figma.com/developers/",
  notion: "https://www.notion.so/profile/integrations",
  slack: "https://api.slack.com/apps",
  dropbox: "https://www.dropbox.com/developers/apps",
  discord: "https://discord.com/developers/applications",
  linear: "https://linear.app/settings/api"
});
function group(id, category) {
  if (GOOGLE.has(id)) return "Google";
  if (category === "Microsoft") return "Microsoft";
  return id;
}
function encryptionKeyValid(env) {
  const value = String(env.CONNECT_ENCRYPTION_KEY || "").replace(/-/g, "+").replace(/_/g, "/");
  try {
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
    return atob(value).length === 32;
  } catch { return false; }
}
const NATIVE_ENDPOINTS = Object.freeze({
  google: { auth: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token" },
  figma: { auth: "https://www.figma.com/oauth", token: "https://api.figma.com/v1/oauth/token" }
});
function requiredSecrets(p, env) {
  const googleNative = GOOGLE.has(p.id) && p.integration === "native";
  const figmaNative = p.id === "figma" && p.integration === "native";
  const keys = envKeys(p);
  const ids = figmaNative ? ["FIGMA_CLIENT_ID"] : googleNative ? ["GOOGLE_CONNECT_CLIENT_ID", "GOOGLE_CLIENT_ID"] : [keys.id];
  const secrets = figmaNative ? ["FIGMA_CLIENT_SECRET"] : [keys.secret];
  const haveId = ids.some(key => !!env[key]);
  const haveSecret = secrets.every(key => !!env[key]);
  return { id: ids, secret: secrets, idPresent: haveId, secretPresent: haveSecret,
    encryptionKey: "CONNECT_ENCRYPTION_KEY", encryptionPresent: !!env.CONNECT_ENCRYPTION_KEY,
    encryptionFormatValid: encryptionKeyValid(env), complete: haveId && haveSecret && encryptionKeyValid(env) };
}
function profileCheck(p, env) {
  if (p.integration === "native") return { declared: !!PROVIDERS[p.id], reason: PROVIDERS[p.id] ? "Adapter gốc có trong mã nguồn; vẫn cần thử OAuth và API thực tế." : "Không tìm thấy adapter trong connector-core." };
  if (p.integration !== "oauth2" || p.status === "draft") return { declared: false, reason: "Chưa có manifest OAuth2 đã duyệt." };
  if (!p.auth_url || !p.token_url || !p.api_base) return { declared: false, reason: "Thiếu Auth URL, Token URL hoặc API Base URL." };
  try {
    for (const value of [p.auth_url, p.token_url, p.api_base]) trustedUrl(value, env);
  } catch { return { declared: false, reason: "Endpoint chưa được xác nhận nằm trong danh sách host cho phép." }; }
  if (!Array.isArray(p.operations) || !p.operations.length) return { declared: false, reason: "Chưa khai báo thao tác API đọc đã được phép." };
  return { declared: true, reason: "Manifest OAuth và thao tác đọc đã khai báo; chưa chứng minh API hoạt động." };
}
function safeText(x, max = 1000) { return String(x ?? "").slice(0, max); }

export async function onRequestGet({ request, env }) {
  try {
    if (!env.DB) return reply({ error: "Chưa cấu hình D1 binding DB." }, 503);
    const user = await userFromAdminCookie(request, env);
    if (!user) return reply({ error: "Phiên Admin chưa hợp lệ hoặc hết hạn." }, 401);
    if (!isAdmin(user, env)) return reply({ error: "Không có quyền Admin." }, 403);
    if (new URL(request.url).searchParams.get("probe") === "1") return reply({ ok: true });
    // Catalog is the authoritative set, not a fabricated list of supported adapters.
    const listing = await catalogFor(env, user.email, true);
    const only = new URL(request.url).searchParams.get("id") || "";
    if (only && !/^[a-z][a-z0-9_]{1,39}$/.test(only)) return reply({ error: "ID nền tảng không hợp lệ." }, 400);
    if (only && !listing.some(x => x.id === only)) return reply({ error: "Không tìm thấy nền tảng." }, 404);
    const rows = [];
    for (const item of listing) {
      if (only && item.id !== only) continue;
      // catalogFor(admin=true) has already loaded the manifests. Avoid one D1 query per platform.
      const p = { ...item, operations: Array.isArray(item.full_operations) ? item.full_operations : item.operations,
        client_id_env: item.env?.id, client_secret_env: item.env?.secret };
      const credentials = requiredSecrets(p, env);
      const adapter = profileCheck(p, env);
      const oauthSetup = credentials.complete && adapter.declared;
      const nativeScopes = Array.isArray(PROVIDERS[p.id]?.scope) ? PROVIDERS[p.id].scope.join(" ") : "";
      const nativeEndpoint = p.integration === "native" ? NATIVE_ENDPOINTS[p.id === "figma" ? "figma" : "google"] : null;
      const family = group(p.id, p.category);
      const redirect = p.integration === "native" ? "/api/connectors/callback" : "/api/connectors/oauth-callback";
      const operations = (p.operations || []).filter(o => o && (o.method === "GET" || o.method === "POST"))
        .map(o => ({ id: safeText(o.id, 40), label: safeText(o.label, 120), method: o.method,
          params: Array.isArray(o.params) ? o.params.filter(x => typeof x === "string").slice(0,8) : [],
          requiresParams: !!(o.params && o.params.length) }));
      rows.push({
        id: p.id, name: safeText(p.name, 100), category: safeText(p.category, 70), family,
        catalog: true, enabled: !!item.enabled, hidden: !!item.hidden,
        integration: p.integration, source: p.source, status: p.status,
        credentials, adapter,
        oauthConfigured: oauthSetup,
        hasStoredConnection: !!item.connected,
        // A stored OAuth token is NOT a proven working connection.
        connectionTest: "not_tested",
        scopes: safeText(nativeScopes || p.scopes, 1600), authUrl: safeText(nativeEndpoint?.auth || p.auth_url, 500),
        tokenUrl: safeText(nativeEndpoint?.token || p.token_url, 500), apiBase: safeText(p.api_base, 500),
        redirectUri: new URL(redirect, request.url).origin + redirect,
        docsUrl: DOCS[family] || DOCS[p.id] || "",
        operations,
        note: p.integration === "draft" ? "Chỉ có tên trong danh mục; cần tạo và duyệt adapter." : adapter.reason
      });
    }
    return reply({ version: "ARK_CONNECTOR_SETUP_WIZARD_V1", checkedAt: Date.now(),
      platforms: rows, totals: { catalog: rows.length, oauth: rows.filter(x => x.oauthConfigured).length,
        adapters: rows.filter(x => x.adapter.declared).length,
        tested: 0 // No server-side actual read test is performed here.
      }});
  } catch (e) {
    console.error("[ARK connector setup] diagnostics failed", String(e?.message || e).slice(0,220));
    return reply({ error: "Không đọc được cấu hình connector. Kiểm tra binding D1 hoặc nhật ký hệ thống." }, 503);
  }
}

// Tests are real read-only API calls against *only this Admin's connected account*.
// No result payload or OAuth token is returned to the browser. No DB schema changes.
export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) return reply({ error: "Thiếu D1 binding DB." }, 503);
    const user = await userFromAdminCookie(request, env);
    if (!user) return reply({ error: "Phiên Admin không hợp lệ." }, 401);
    if (!isAdmin(user, env)) return reply({ error: "Không có quyền Admin." }, 403);
    if (request.headers.get("origin") !== new URL(request.url).origin)
      return reply({ error: "Origin không hợp lệ." }, 403);
    if (Number(request.headers.get("content-length") || 0) > 2000)
      return reply({ error: "Yêu cầu quá lớn." }, 413);
    const b = await request.json().catch(() => null);
    if (!b || typeof b !== "object" || Array.isArray(b) || typeof b.id !== "string" ||
      !/^[a-z][a-z0-9_]{1,39}$/.test(b.id)) return reply({ error: "ID nền tảng không hợp lệ." }, 400);
    const list = await catalogFor(env, user.email, true);
    const p = list.find(x => x.id === b.id);
    if (!p) return reply({ error: "Nền tảng không tồn tại." }, 404);
    if (!p.enabled || p.hidden) return reply({ error: "Nền tảng đang tắt hoặc bị ẩn." }, 409);
    if (!p.connected) return reply({ error: "Admin chưa kết nối tài khoản OAuth riêng cho nền tảng này." }, 409);
    if (!p.supported || !p.configured) return reply({ error: "Adapter hoặc OAuth Secrets chưa sẵn sàng." }, 409);
    const raw = b.params && typeof b.params === "object" && !Array.isArray(b.params) ? b.params : {};
    let operation = "";
    let params = {};
    if (p.integration === "native") {
      const actions = { gmail: "gmail_search", drive: "drive_search", docs: "docs_search", figma: "figma_comments" };
      operation = actions[p.id];
      if (!operation) return reply({ error: "Adapter gốc chưa có phép thử đọc an toàn." }, 422);
      if (p.id === "figma") {
        if (typeof raw.fileKey !== "string" || !/^[A-Za-z0-9_-]{12,128}$/.test(raw.fileKey))
          return reply({ error: "Figma cần fileKey hợp lệ (12–128 ký tự)." }, 422);
        params = { fileKey: raw.fileKey };
      } else params = { query: "", limit: 1 };
      await executeRead(env, user.email, operation, params);
    } else if (p.integration === "oauth2") {
      const choices = (p.full_operations || []).filter(o => o && (o.method === "GET" || o.method === "POST"));
      const op = typeof b.operation === "string" ? choices.find(x => x.id === b.operation) : choices[0];
      if (!op) return reply({ error: "Chưa khai báo thao tác đọc để thử." }, 422);
      operation = op.id;
      const requirements = op.params === undefined ? [] : op.params;
      if (!Array.isArray(requirements) || requirements.length > 8) return reply({ error: "Schema tham số chưa hợp lệ." }, 422);
      for (const key of requirements) {
        if (typeof key !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(key) ||
          typeof raw[key] !== "string" || !raw[key].trim() || raw[key].length > 300)
          return reply({ error: "Thiếu hoặc sai tham số đọc: " + String(key).slice(0,32) }, 422);
        params[key] = raw[key];
      }
      await executeDynamicRead(env, user.email, p.id, operation, params);
    } else return reply({ error: "Nền tảng chưa có adapter hỗ trợ." }, 422);
    return reply({ ok: true, provider: p.id, operation, checkedAt: Date.now(),
      note: "Đã đọc API thực tế thành công; nội dung dữ liệu không được trả về." });
  } catch (e) {
    console.warn("[ARK connector setup] read-only test failed", String(e?.name || "Error"));
    return reply({ error: "Đọc thử thất bại. Kiểm tra token, scopes, quyền của tài khoản, API và nhật ký hệ thống." }, 502);
  }
}
