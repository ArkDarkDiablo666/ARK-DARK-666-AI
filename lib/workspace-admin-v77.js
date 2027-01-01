/* ARK Workspace V77: server-only access policy. Never authorize via a query flag or x-google-id. */
import { userFromAdminCookie } from './admin-session.js';
import { isAdmin } from './auth.js';
import { isAccountLocked } from './account-locks.js';

export async function requireWorkspaceAdmin(request, env) {
  let user = null;
  try { user = await userFromAdminCookie(request, env); } catch { return { user: null, status: 401 }; }
  if (!user?.email) return { user: null, status: 401 };
  if (!isAdmin(user, env)) return { user: null, status: 403 };
  try { if (await isAccountLocked(env, user.email)) return { user: null, status: 403 }; }
  catch { return { user: null, status: 503 }; }
  return { user: { ...user, email: user.email.toLowerCase() }, status: 200 };
}

export function workspaceAuthError(status) {
  const label = status === 503 ? 'Không xác minh được quyền Workspace.' : status === 403 ? 'Tài khoản không có quyền Workspace Admin.' : 'Phiên Admin hết hạn. Vui lòng đăng nhập lại ở trang Admin.';
  return { error: label };
}
export function workspaceJSON(body, status=200) {
  return Response.json(body, { status, headers: { 'cache-control':'no-store', 'x-content-type-options':'nosniff' } });
}
