import { exchangeDynamic } from "../../../lib/gen/connector-dynamic.js";
import { saveToken } from "../../../lib/gen/connector-core.js";
const CLEAR="__Host-ark_v4_state=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0";
const safe = s => JSON.stringify(s).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028");
function resultPage(ok,message,origin) {
  const html=`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>ARK AI · OAuth</title><style>
  body{font:15px/1.6 system-ui;background:#0b0b0c;color:#f4f1f1;min-height:85vh;display:grid;place-items:center}
  main{max-width:460px;border:1px solid #2f2a2b;border-top:3px solid #e11d2e;padding:28px;border-radius:15px;background:#18181b}
  </style></head><body><main><h2>${ok?"Kết nối thành công":"Kết nối thất bại"}</h2><p id="note"></p></main>
  <script>document.getElementById("note").textContent=${safe(message)};
  if(window.opener){window.opener.postMessage({type:"ARK_CONNECT_DONE",ok:${ok}},${safe(origin)});setTimeout(()=>window.close(),850);}</script>
  </body></html>`;
  return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","set-cookie":CLEAR,"x-content-type-options":"nosniff","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}});
}
function getCookie(request) {
  const parts=(request.headers.get("cookie") || "").split(";");
  for (const item of parts) { const [name,...value]=item.trim().split("="); if(name==="__Host-ark_v4_state") return value.join("="); }
  return "";
}
export async function onRequestGet({request,env}) {
  const url=new URL(request.url), origin=url.origin;
  try {
    const state=url.searchParams.get("state") || "", code=url.searchParams.get("code") || "";
    if (!/^[a-zA-Z0-9_-]{30,100}$/.test(state) || !code || code.length>3000) throw new Error("OAuth code/state không hợp lệ hoặc bị hủy.");
    if (getCookie(request)!==state) throw new Error("Phiên trình duyệt không khớp OAuth state.");
    const row=await env.DB.prepare("DELETE FROM connector_oauth_states WHERE state=? AND expires_at>? RETURNING user_email,provider,verifier")
      .bind(state,Date.now()).first();
    if(!row) throw new Error("Phiên OAuth hết hạn hoặc đã dùng.");
    const token=await exchangeDynamic(env,row.provider,code,row.verifier,origin);
    await saveToken(env,row.user_email,row.provider,token);
    return resultPage(true,"Đã kết nối tài khoản "+row.provider+" của bạn.",origin);
  } catch(e) { return resultPage(false,String(e.message||e).slice(0,200),origin); }
}
