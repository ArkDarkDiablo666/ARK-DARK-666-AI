import { verifyGoogle } from '../../../lib/auth.js';
import { recordActivity } from '../../../lib/activity.js';

const validActions = new Set([
  'ui.mode_open','ui.file_selected','ui.file_remove_click',
  'ui.link_add_click','ui.link_remove_click','ui.connector_open',
  'ui.login','ui.logout','ui.agent_open','ui.memory_open',
  'ui.upload_menu_open',
  'ui.file_attached','ui.file_removed','ui.library_file_deleted',
  'ui.library_file_edited','ui.library_file_reused','ui.link_added',
  'ui.link_removed','ui.links_cleared',
  'ui.connector_connect','ui.connector_disconnect','ui.connector_read',
  'ui.connector_toggle','ui.connector_visibility','ui.connector_delete',
  'ui.connector_configure','ui.connector_approve','ui.connector_refresh',
  'ui.conversation_new','ui.conversation_delete_click','ui.conversation_export'
]);
const json = (x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{'content-type':'application/json','cache-control':'no-store'}});
export async function onRequestPost({request,env}) {
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({error:'Origin không hợp lệ'},403);
  if (!env.DB) return json({error:'Chưa cấu hình D1'},503);
  const size = Number(request.headers.get('content-length')||0);
  if (size > 2048) return json({error:'Payload quá lớn'},413);
  const user = await verifyGoogle(request.headers.get('x-google-id') || '',env).catch(()=>null);
  if (!user) return json({error:'Chưa đăng nhập'},401);
  let body;
  try { body = await request.json(); } catch { return json({error:'JSON sai'},400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({error:'Payload sai'},400);
  const action = String(body.action||'');
  if (!validActions.has(action)) return json({error:'Hành động không hợp lệ'},400);
  const detail = {};
  if (action==='ui.mode_open' && /^(chat|image|code|video|film|connections)$/.test(body.mode||'')) detail.mode=body.mode;
  if (action==='ui.file_selected') detail.files=Math.min(20,Math.max(0,Number(body.files)||0));
  // ARK_ACTIVITY_V4_METADATA: counts only, never accept user-supplied actor/category.
  if (action==='ui.file_attached'||action==='ui.file_removed'||action==='ui.library_file_deleted'||action==='ui.library_file_reused') detail.files=Math.min(60,Math.max(0,Math.trunc(Number(body.files)||1)));
  if (action==='ui.link_added'||action==='ui.link_removed'||action==='ui.links_cleared') detail.links=Math.min(30,Math.max(0,Math.trunc(Number(body.links)||1)));
  // Client-supplied actions are user logs only. Cannot spoof system requests.
  await recordActivity(env,{category:'log_user',actor:user.email,action,status:action.startsWith('ui.')&&/^(ui\.(file_attached|file_removed|library_file_deleted|library_file_edited|library_file_reused|link_added|link_removed|links_cleared))$/.test(action)?'ok':'attempt',detail});
  return json({ok:true});
}
