// ARK AI V4: curated catalog + dynamic provider manifests.
// Presets WITHOUT a profile are suggestions, not functioning connectors.
const GROUPS = {
  "Google": "gmail:Gmail,drive:Google Drive,docs:Google Docs,sheets:Google Sheets,google_calendar:Google Calendar,slides:Google Slides,google_forms:Google Forms,google_tasks:Google Tasks,google_contacts:Google Contacts,youtube:YouTube,google_analytics:Google Analytics,search_console:Search Console",
  "Microsoft": "outlook:Outlook Mail,outlook_calendar:Outlook Calendar,onedrive:OneDrive,word:Word Online,excel:Excel Online,sharepoint:SharePoint,teams:Microsoft Teams,onenote:OneNote,microsoft_todo:Microsoft To Do",
  "Công việc": "notion:Notion,slack:Slack,trello:Trello,asana:Asana,clickup:ClickUp,jira:Jira,confluence:Confluence,linear:Linear,monday:Monday.com,airtable:Airtable,coda:Coda,basecamp:Basecamp",
  "Lập trình & Cloud": "github:GitHub,gitlab:GitLab,bitbucket:Bitbucket,azure_devops:Azure DevOps,cloudflare:Cloudflare,vercel:Vercel,netlify:Netlify,supabase:Supabase,firebase:Firebase,sentry:Sentry,datadog:Datadog,postman:Postman",
  "Thiết kế": "figma:Figma,canva:Canva,miro:Miro,framer:Framer,webflow:Webflow",
  "CRM & hỗ trợ": "hubspot:HubSpot,salesforce:Salesforce,pipedrive:Pipedrive,zoho_crm:Zoho CRM,zendesk:Zendesk,intercom:Intercom,freshdesk:Freshdesk",
  "Liên lạc": "discord:Discord,telegram:Telegram,whatsapp:WhatsApp Business,twilio:Twilio,zoom:Zoom",
  "Thương mại": "shopify:Shopify,woocommerce:WooCommerce,stripe:Stripe,paypal:PayPal,square:Square",
  "Lưu trữ": "dropbox:Dropbox,box:Box,nextcloud:Nextcloud",
  "Mạng xã hội": "linkedin:LinkedIn,x:X,facebook_pages:Facebook Pages,instagram_business:Instagram Business,reddit:Reddit",
  "Tự động hóa": "zapier:Zapier,make:Make,n8n:n8n"
};

const google = (scopes, operations) => ({
  auth_url: "https://accounts.google.com/o/oauth2/v2/auth",
  token_url: "https://oauth2.googleapis.com/token",
  scopes, token_auth: "body", pkce: 1,
  extra_params: { access_type: "offline", prompt: "consent" },
  client_id_env: "GOOGLE_CONNECT_CLIENT_ID", client_secret_env: "GOOGLE_CONNECT_CLIENT_SECRET",
  ...operations
});
const microsoft = (scopes, operations) => ({
  auth_url: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  token_url: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
  scopes: `offline_access User.Read ${scopes}`, pkce: 1,
  client_id_env: "MICROSOFT_CLIENT_ID", client_secret_env: "MICROSOFT_CLIENT_SECRET",
  api_base: "https://graph.microsoft.com", ...operations
});

export const PROFILES = {
  github: {
    auth_url: "https://github.com/login/oauth/authorize",
    token_url: "https://github.com/login/oauth/access_token",
    scopes: "read:user", token_auth: "body", pkce: 0,
    api_base: "https://api.github.com",
    operations: [{ id: "profile", label: "Thông tin tài khoản", method: "GET", path: "/user" }, { id: "repos", label: "Kho mã nguồn", method: "GET", path: "/user/repos?per_page=20", note: "Phạm vi repo còn phụ thuộc scope được cấp" }]
  },
  notion: {
    auth_url: "https://api.notion.com/v1/oauth/authorize",
    token_url: "https://api.notion.com/v1/oauth/token",
    scopes: "", token_auth: "basic", pkce: 0,
    extra_params: { owner: "user" }, api_base: "https://api.notion.com",
    operations: [{ id: "search", label: "Tìm các trang được chia sẻ", method: "POST", path: "/v1/search", body: { page_size: 20 }, headers: { "Notion-Version": "2022-06-28" } }]
  },
  linear: {
    auth_url: "https://linear.app/oauth/authorize",
    token_url: "https://api.linear.app/oauth/token",
    scopes: "read", scope_separator: "comma", pkce: 0,
    api_base: "https://api.linear.app",
    operations: [{ id: "viewer", label: "Tài khoản Linear", method: "POST", path: "/graphql", body: { query: "query { viewer { id name } }" } }, { id: "issues", label: "Issue gần đây", method: "POST", path: "/graphql", body: { query: "query { issues(first: 20) { nodes { id title url } } }" } }]
  },
  slack: {
    auth_url: "https://slack.com/oauth/v2/authorize",
    token_url: "https://slack.com/api/oauth.v2.access",
    scope_param: "user_scope", scopes: "channels:read", scope_separator: "comma", pkce: 0,
    token_auth: "body", token_response: "slack_user", api_base: "https://slack.com",
    operations: [{ id: "channels", label: "Danh sách kênh", method: "GET", path: "/api/conversations.list?limit=20" }]
  },
  outlook: microsoft("Mail.Read", { operations: [{ id: "messages", label: "Email gần đây", method: "GET", path: "/v1.0/me/messages?$top=10&$select=subject,from,receivedDateTime" }] }),
  outlook_calendar: microsoft("Calendars.Read", { operations: [{ id: "events", label: "Sự kiện lịch", method: "GET", path: "/v1.0/me/events?$top=10" }] }),
  onedrive: microsoft("Files.Read", { operations: [{ id: "files", label: "Danh sách file", method: "GET", path: "/v1.0/me/drive/root/children?$top=20" }] }),
  google_calendar: google("https://www.googleapis.com/auth/calendar.readonly", { api_base: "https://www.googleapis.com", operations: [{ id: "events", label: "Sự kiện lịch", method: "GET", path: "/calendar/v3/calendars/primary/events?maxResults=10&singleEvents=true&orderBy=startTime&timeMin={timeMin}", params: ["timeMin"] }] }),
  sheets: google("https://www.googleapis.com/auth/drive.metadata.readonly https://www.googleapis.com/auth/spreadsheets.readonly", { api_base: "https://www.googleapis.com", operations: [{ id: "files", label: "Bảng tính", method: "GET", path: "/drive/v3/files?q=mimeType%3D%27application%2Fvnd.google-apps.spreadsheet%27%20and%20trashed%3Dfalse&fields=files(id,name,webViewLink)&pageSize=20" }, { id: "values", label: "Đọc vùng dữ liệu", method: "GET", path: "/sheets/v4/spreadsheets/{spreadsheetId}/values/{range}", params: ["spreadsheetId", "range"] }] }),
  dropbox: {
    auth_url: "https://www.dropbox.com/oauth2/authorize",
    token_url: "https://api.dropboxapi.com/oauth2/token",
    scopes: "files.metadata.read", pkce: 1, token_auth: "body",
    extra_params: { token_access_type: "offline" }, api_base: "https://api.dropboxapi.com",
    operations: [{ id: "files", label: "Thư mục gốc", method: "POST", path: "/2/files/list_folder", body: { path: "", recursive: false } }]
  },
  discord: {
    auth_url: "https://discord.com/oauth2/authorize",
    token_url: "https://discord.com/api/oauth2/token",
    scopes: "identify guilds", pkce: 0, token_auth: "body",
    api_base: "https://discord.com",
    operations: [{ id: "profile", label: "Tài khoản Discord", method: "GET", path: "/api/users/@me" }, { id: "servers", label: "Máy chủ đã tham gia", method: "GET", path: "/api/users/@me/guilds" }]
  }
};

const slug = id => String(id || "").toUpperCase().replace(/[^A-Z0-9]/g, "_");
// ARK_GOOGLE_SHARED_OAUTH_KEYS_V1
const ARK_GOOGLE_IDS = new Set(['gmail', 'drive', 'docs', 'sheets', 'google_calendar', 'slides', 'google_forms', 'google_tasks', 'google_contacts', 'youtube', 'google_analytics', 'search_console']);
export function envKeys(p) {
  const k = String(p.id || '').toUpperCase().replace(/[^A-Z0-9]/g, '_');
  if (p.client_id_env || p.client_secret_env) return {
    id: p.client_id_env || `CONNECT_${k}_CLIENT_ID`,
    secret: p.client_secret_env || `CONNECT_${k}_CLIENT_SECRET`
  };
  if (p.id === 'figma') return { id: 'FIGMA_CLIENT_ID', secret: 'FIGMA_CLIENT_SECRET' };
  if (ARK_GOOGLE_IDS.has(p.id)) return {
    id: 'GOOGLE_CONNECT_CLIENT_ID', secret: 'GOOGLE_CONNECT_CLIENT_SECRET'
  };
  return { id: `CONNECT_${k}_CLIENT_ID`, secret: `CONNECT_${k}_CLIENT_SECRET` };
}
const defaultEntry = (id, name, category) => ({
  id, name, category, description: "", status: "catalog", source: "preset",
  integration: ["gmail", "drive", "docs", "figma"].includes(id) ? "native" : PROFILES[id] ? "oauth2" : "draft",
  ...(PROFILES[id] || {})
});
export const PRESETS = Object.entries(GROUPS).flatMap(([category, items]) => items.split(",").map(x => {
  const cut = x.indexOf(":"); return defaultEntry(x.slice(0, cut), x.slice(cut + 1), category);
}));
const PRESET_MAP = new Map(PRESETS.map(p => [p.id, p]));
export const NATIVE = new Set(["gmail", "drive", "docs", "figma"]);

const parse = (v, fallback) => { try { return JSON.parse(v); } catch { return fallback; } };
export function rowAsPlatform(row) {
  return { id: row.id, name: row.name, category: row.category, description: row.description,
    integration: "oauth2", status: row.status, source: PRESET_MAP.has(row.id) ? "override" : "custom",
    auth_url: row.auth_url, token_url: row.token_url, api_base: row.api_base, scopes: row.scopes,
    token_auth: row.token_auth, scope_param: row.scope_param, scope_separator: row.scope_separator,
    pkce: Number(row.pkce) || 0, extra_params: parse(row.extra_params, {}), operations: parse(row.operations, []) };
}
export async function platformById(env, id) {
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(String(id || ""))) return null;
  const row = await env.DB.prepare("SELECT * FROM connector_platforms WHERE id=?").bind(id).first();
  return row ? rowAsPlatform(row) : (PRESET_MAP.get(id) || null);
}
export function presetFor(id) { return PRESET_MAP.get(id) || null; }

export async function catalogFor(env, email, admin = false) {
  const [custom, policy, accounts, hidden] = await Promise.all([
    env.DB.prepare("SELECT * FROM connector_platforms").all(),
    env.DB.prepare("SELECT provider,enabled FROM connector_provider_settings").all(),
    env.DB.prepare("SELECT provider FROM connected_accounts WHERE user_email=?").bind(email).all(),
    env.DB.prepare("SELECT provider FROM connector_hidden").all()
  ]);
  const map = new Map(PRESETS.map(p => [p.id, p]));
  for (const row of custom.results || []) map.set(row.id, rowAsPlatform(row));
  const enabled = new Set((policy.results || []).filter(x => x.enabled === 1).map(x => x.provider));
  const connected = new Set((accounts.results || []).map(x => x.provider));
  const invisible = new Set((hidden.results || []).map(x => x.provider));
  return [...map.values()].filter(p => admin ? true : (!invisible.has(p.id) && enabled.has(p.id)))
    .map(p => {
      const keys = envKeys(p);
      const configured = p.integration === "native" ? (p.id === "figma" ? !!(env.FIGMA_CLIENT_ID && env.FIGMA_CLIENT_SECRET) : !!((env.GOOGLE_CONNECT_CLIENT_ID || env.GOOGLE_CLIENT_ID) && env.GOOGLE_CONNECT_CLIENT_SECRET)) : !!(env[keys.id] && env[keys.secret]);
      const supported = p.integration === "native" || (p.integration === "oauth2" && p.status !== "draft" && !!p.auth_url && !!p.token_url);
      return { id: p.id, name: p.name, category: p.category, description: p.description,
        integration: p.integration, status: p.status, source: p.source, enabled: enabled.has(p.id), hidden: invisible.has(p.id),
        configured: !!configured, supported, connected: connected.has(p.id), operations: (p.operations || []).map(o => ({ id: o.id, label: o.label, params: o.params || [] })),
        ...admin ? { env: keys, auth_url: p.auth_url || "", token_url: p.token_url || "", api_base: p.api_base || "", scopes: p.scopes || "", token_auth: p.token_auth || "body", scope_param: p.scope_param || "scope", scope_separator: p.scope_separator || "space", pkce: !!p.pkce, extra_params: p.extra_params || {}, full_operations: p.operations || [] } : {} };
    });
}

// Reject untrusted/unsafe URLs, including URL userinfo, ports and IPs.
const TRUSTED = new Set([
  "accounts.google.com", "oauth2.googleapis.com", "www.googleapis.com", "github.com", "api.github.com",
  "api.notion.com", "linear.app", "api.linear.app", "slack.com", "login.microsoftonline.com", "graph.microsoft.com",
  "www.dropbox.com", "api.dropboxapi.com", "discord.com"
]);
export function trustedUrl(value, env) {
  const u = new URL(String(value || ""));
  if (u.protocol !== "https:" || u.username || u.password || u.port || u.hash) throw new Error("URL phải HTTPS, không kèm tài khoản, port hoặc fragment.");
  const allowed = new Set([...TRUSTED, ...String(env.CONNECTOR_TRUSTED_HOSTS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean)]);
  if (!allowed.has(u.hostname.toLowerCase())) throw new Error("Hostname chưa được duyệt trong CONNECTOR_TRUSTED_HOSTS: " + u.hostname);
  if (/^\d+(\.\d+){3}$/.test(u.hostname) || u.hostname.includes(":")) throw new Error("Không cho dùng địa chỉ IP.");
  return u;
}
export function validateManifest(p, env) {
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(p.id || "")) throw new Error("ID phải là chữ thường/số/gạch dưới, 2–40 ký tự.");
  if (!p.name || String(p.name).length > 80) throw new Error("Tên nền tảng không hợp lệ.");
  if (!p.category || String(p.category).length > 80) throw new Error("Nhóm không hợp lệ.");
  const operations = p.operations || [];
  if (!Array.isArray(operations) || operations.length > 12) throw new Error("Tối đa 12 thao tác đọc.");
  if (p.auth_url) trustedUrl(p.auth_url, env);
  if (p.token_url) trustedUrl(p.token_url, env);
  if (p.api_base) trustedUrl(p.api_base, env);
  if (!['body','basic'].includes(p.token_auth || 'body')) throw new Error("token_auth phải là body hoặc basic.");
  if (!['scope','user_scope'].includes(p.scope_param || 'scope')) throw new Error("scope_param không hợp lệ.");
  if (!['space','comma'].includes(p.scope_separator || 'space')) throw new Error("scope_separator không hợp lệ.");
  if (Object.keys(p.extra_params || {}).some(k => !/^[a-z_]{2,35}$/.test(k))) throw new Error("OAuth params không hợp lệ.");
  for (const op of operations) {
    if (!/^[a-z][a-z0-9_]{0,30}$/.test(op.id || "")) throw new Error("ID tác vụ không hợp lệ.");
    if (!['GET','POST'].includes(op.method)) throw new Error("Chỉ GET hoặc POST dữ liệu đọc.");
    if (!/^\/[a-zA-Z0-9_/@?.=&%{}$,+()\-]{1,400}$/.test(op.path || "") || op.path.startsWith('//')) throw new Error("Path API không an toàn.");
    if (op.method === "POST") {
      const api = p.api_base ? trustedUrl(p.api_base, env) : null;
      if (!api || !new Set(["api.notion.com/v1/search","api.linear.app/graphql","api.dropboxapi.com/2/files/list_folder"]).has(api.hostname + op.path.split("?")[0]))
        throw new Error("POST chỉ được dùng với các endpoint đọc đã xác minh.");
    }
    if (/\bmutation\b/i.test(JSON.stringify(op.body || {}))) throw new Error("GraphQL mutation bị cấm.");
    if (op.body && JSON.stringify(op.body).length > 2000) throw new Error("Body quá dài.");
    if ((op.params || []).some(k => !/^[a-zA-Z][a-zA-Z0-9_]{0,30}$/.test(k))) throw new Error("Tên tham số sai.");
    if (Object.keys(op.headers || {}).some(k => !/^(Notion-Version|Accept)$/i.test(k))) throw new Error("Headers ngoài danh sách cho phép.");
  }
  return true;
}
