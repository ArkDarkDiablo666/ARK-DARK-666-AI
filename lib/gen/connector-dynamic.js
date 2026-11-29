// OAuth2 + read-only API for approved dynamic providers. No arbitrary URL proxy.
import { platformById, envKeys, trustedUrl, validateManifest } from "./connector-hub.js";
import { unseal, saveToken } from "./connector-core.js";
const encoder = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
const rnd = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
const reply = (msg, code=400) => Object.assign(new Error(msg), { status: code });

export async function activePlatform(env, id) {
  const p = await platformById(env,id);
  if (!p || p.integration !== "oauth2" || p.status === "draft") throw reply("Nền tảng chưa có adapter OAuth đã duyệt.");
  const enabled = await env.DB.prepare("SELECT enabled FROM connector_provider_settings WHERE provider=?").bind(id).first();
  const hidden = await env.DB.prepare("SELECT 1 AS ok FROM connector_hidden WHERE provider=?").bind(id).first();
  if (!enabled || Number(enabled.enabled) !== 1 || hidden) throw reply("Admin chưa bật nền tảng này.",403);
  validateManifest(p,env);
  const keys = envKeys(p);
  const client_id = env[keys.id], client_secret = env[keys.secret];
  if (!client_id || !client_secret) throw reply(`Chưa cấu hình ${keys.id} và ${keys.secret}.`);
  return { ...p, client_id, client_secret };
}

export async function dynamicOauthUrl(env, provider, email, origin) {
  const p = await activePlatform(env,provider);
  trustedUrl(p.auth_url,env); trustedUrl(p.token_url,env);
  const state = rnd(), verifier = rnd();
  const redirect_uri = `${origin}/api/connectors/oauth-callback`;
  const param = new URL(p.auth_url);
  param.searchParams.set("client_id",p.client_id);
  param.searchParams.set("redirect_uri",redirect_uri);
  param.searchParams.set("response_type","code");
  param.searchParams.set("state",state);
  const scope = String(p.scopes || "").trim();
  if (scope) param.searchParams.set(p.scope_param || "scope", (p.scope_separator === "comma" ? scope.split(/[,\s]+/).join(",") : scope.replace(/,/g," ")));
  for (const [k,v] of Object.entries(p.extra_params || {})) if (!["client_id","redirect_uri","response_type","state","code_challenge","code_challenge_method"].includes(k)) param.searchParams.set(k,String(v).slice(0,150));
  if (p.pkce) {
    const digest = await crypto.subtle.digest("SHA-256",encoder.encode(verifier));
    param.searchParams.set("code_challenge",b64url(new Uint8Array(digest)));
    param.searchParams.set("code_challenge_method","S256");
  }
  await env.DB.prepare("INSERT INTO connector_oauth_states(state,user_email,provider,verifier,expires_at) VALUES(?,?,?,?,?)")
    .bind(state,String(email).toLowerCase(),provider,verifier,Date.now()+300000).run();
  return { url:param.toString(), state };
}

async function requestToken(env,p,body) {
  const params = new URLSearchParams(body);
  const headers = { "content-type":"application/x-www-form-urlencoded", "accept":"application/json" };
  if (p.token_auth === "basic") headers.authorization="Basic "+btoa(p.client_id+":"+p.client_secret);
  else { params.set("client_id",p.client_id); params.set("client_secret",p.client_secret); }
  const r = await fetch(trustedUrl(p.token_url,env).toString(),{ method:"POST",headers,body:params,redirect:"manual",signal:AbortSignal.timeout(12000) });
  if (r.status >= 300 && r.status < 400) throw reply("Máy chủ token trả redirect bất thường.");
  const content = await r.text();
  if (content.length > 12000) throw reply("Token response quá lớn.");
  let data;
  try { data = JSON.parse(content); } catch { data = Object.fromEntries(new URLSearchParams(content)); }
  if (!r.ok || data.error || data.ok === false) throw reply("Cấp token thất bại: HTTP "+r.status+" "+String(data.error || data.error_description || "").slice(0,100));
  const token = p.token_response === "slack_user" ? data.authed_user : data;
  if (!token?.access_token) throw reply("Provider không trả access_token cho User.");
  return { ...token, expires_in: Number(token.expires_in)>0 ? Number(token.expires_in) : 2147483647 };
}
export async function exchangeDynamic(env,provider,code,verifier,origin) {
  const p = await activePlatform(env,provider);
  return requestToken(env,p,{
    grant_type:"authorization_code", code, redirect_uri:origin+"/api/connectors/oauth-callback",
    ...(p.pkce ? { code_verifier:verifier } : {})
  });
}
async function refreshDynamic(env,p,old) {
  if (!old.refresh_token) throw reply("Cần kết nối lại, không có refresh token.");
  const fresh = await requestToken(env,p,{ grant_type:"refresh_token",refresh_token:old.refresh_token });
  return { ...old, ...fresh, refresh_token:fresh.refresh_token || old.refresh_token };
}
export async function dynamicTokenFor(env,email,provider) {
  const actor=String(email||"").trim().toLowerCase();
  if (!actor) throw reply("Bạn chưa đăng nhập.",401);
  const p=await activePlatform(env,provider);
  const row=await env.DB.prepare("SELECT token_cipher,scopes,expires_at FROM connected_accounts WHERE user_email=? AND provider=?")
    .bind(actor,provider).first();
  if (!row) throw reply("Bạn chưa kết nối tài khoản "+p.name,403);
  let creds=await unseal(env,actor,provider,row.token_cipher);
  if (Number(row.expires_at) < Date.now()+90000) {
    creds=await refreshDynamic(env,p,creds);
    await saveToken(env,actor,provider,creds,row.scopes,true);
  }
  return { token:creds.access_token,platform:p };
}
// POST is only allowed for documented read-only endpoints with static payloads.
const SAFE_POST = new Set([
  "api.notion.com/v1/search",
  "api.linear.app/graphql",
  "api.dropboxapi.com/2/files/list_folder"
]);
export async function executeDynamicRead(env,email,provider,operation,values={}) {
  const { token, platform:p }=await dynamicTokenFor(env,email,provider);
  const op=(p.operations || []).find(x=>x.id===operation);
  if (!op) throw reply("Thao tác đọc chưa được cấu hình.");
  const missing=(op.params || []).filter(k=>!(k in values) || String(values[k]).length===0);
  if (missing.length) throw reply("Thiếu tham số: "+missing.join(", "));
  let path=op.path;
  for (const k of op.params || []) {
    if (String(values[k]).length > 300) throw reply("Tham số quá dài.");
    path=path.replaceAll("{"+k+"}",encodeURIComponent(String(values[k])));
  }
  if (/\{[^}]+\}/.test(path)) throw reply("Path chứa biến chưa khai báo.");
  const base=trustedUrl(p.api_base,env);
  const url=new URL(path,base.origin);
  if (url.origin!==base.origin || !url.pathname.startsWith("/")) throw reply("URL API vượt khỏi domain cho phép.");
  const method=op.method || "GET";
  if (method==="POST" && !SAFE_POST.has(url.hostname+url.pathname)) throw reply("POST chưa được xác minh là read-only.");
  const headers={ authorization:"Bearer "+token, accept:"application/json", ...(op.headers || {}) };
  const init={ method, headers, redirect:"manual", signal:AbortSignal.timeout(12000) };
  if (method==="POST") { headers["content-type"]="application/json"; init.body=JSON.stringify(op.body || {}); }
  const r=await fetch(url.toString(),init);
  if (r.status>=300 && r.status<400) throw reply("API redirect bị chặn.");
  const content=(await r.text()).slice(0,40000);
  if (!r.ok) throw reply("API "+p.name+" trả HTTP "+r.status+" "+content.slice(0,150));
  let data; try { data=JSON.parse(content); } catch { data={ text:content }; }
  if (data?.ok===false || data?.errors) throw reply("API báo lỗi: "+JSON.stringify(data.errors || data.error || "unknown").slice(0,300));
  return { provider,operation,data };
}
