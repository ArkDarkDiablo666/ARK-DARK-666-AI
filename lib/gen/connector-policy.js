
// ARK AI Connector V3
// Admin quản lý dịch vụ, User quản lý OAuth riêng.

import { isAdmin } from "../auth.js";

export const CONNECTOR_IDS = Object.freeze([
  "gmail",
  "drive",
  "docs",
  "figma"
]);

const ALLOWED = new Set(CONNECTOR_IDS);

function valid(id) {
  if (!ALLOWED.has(id)) {
    throw new Error("Nhà cung cấp không được hỗ trợ.");
  }
  return id;
}

export function adminEmail(email, env) {
  return isAdmin({
    email: String(email || "").trim().toLowerCase()
  }, env);
}

export async function providerEnabled(env, provider) {
  valid(provider);

  if (!env.DB) {
    throw new Error("Chưa cấu hình D1 env.DB.");
  }

  const row = await env.DB.prepare(
    "SELECT enabled FROM connector_provider_settings " +
    "WHERE provider=?"
  ).bind(provider).first();

  return Number(row?.enabled) === 1;
}

export async function requireProviderEnabled(env, provider) {
  if (!await providerEnabled(env, provider)) {
    throw new Error(
      "Admin chưa cho phép kết nối " + provider + "."
    );
  }
}

export async function setProviderEnabled(
  env,
  actor,
  provider,
  enabled
) {
  valid(provider);

  if (!adminEmail(actor, env)) {
    throw new Error(
      "Chỉ Admin được bật/tắt nhà cung cấp."
    );
  }

  if (typeof enabled !== "boolean") {
    throw new Error("enabled phải là boolean.");
  }

  await env.DB.prepare(
    "INSERT INTO connector_provider_settings" +
    "(provider,enabled,updated_at) VALUES(?,?,?) " +
    "ON CONFLICT(provider) DO UPDATE SET " +
    "enabled=excluded.enabled," +
    "updated_at=excluded.updated_at"
  ).bind(
    provider,
    enabled ? 1 : 0,
    Date.now()
  ).run();

  return { provider, enabled };
}

export async function accessInfo(env, email, provider) {
  valid(provider);

  const user = String(email || "")
    .trim()
    .toLowerCase();

  if (!user) {
    throw new Error("Bạn chưa đăng nhập ARK AI.");
  }

  if (!env.DB) {
    throw new Error("Chưa cấu hình D1 env.DB.");
  }

  const [enabled, connected] = await Promise.all([
    providerEnabled(env, provider),

    env.DB.prepare(
      "SELECT 1 AS ok FROM connected_accounts " +
      "WHERE user_email=? AND provider=?"
    ).bind(user, provider).first()
  ]);

  return {
    enabled,
    connected: !!connected,
    permitted: enabled && !!connected
  };
}

export async function ensureAccess(env, email, provider) {
  const a = await accessInfo(
    env,
    email,
    provider
  );

  if (!a.enabled) {
    throw new Error(
      "Dịch vụ " + provider + " đã bị Admin tắt."
    );
  }

  if (!a.connected) {
    throw new Error(
      "Bạn chưa kết nối tài khoản " +
      provider +
      " của chính mình."
    );
  }

  return a;
}

export async function providerStatuses(
  env,
  email,
  providers
) {
  const user = String(email || "")
    .trim()
    .toLowerCase();

  if (!user) {
    throw new Error("Bạn chưa đăng nhập ARK AI.");
  }

  const [settings, accounts] = await Promise.all([
    env.DB.prepare(
      "SELECT provider,enabled " +
      "FROM connector_provider_settings"
    ).all(),

    env.DB.prepare(
      "SELECT provider FROM connected_accounts " +
      "WHERE user_email=?"
    ).bind(user).all()
  ]);

  const enabled = new Set(
    (settings.results || [])
      .filter(x => Number(x.enabled) === 1)
      .map(x => x.provider)
  );

  const connected = new Set(
    (accounts.results || [])
      .map(x => x.provider)
  );

  return CONNECTOR_IDS.map(id => {
    const p = providers[id];

    const configured = !!(
      p.group === "figma"
        ? env.FIGMA_CLIENT_ID &&
          env.FIGMA_CLIENT_SECRET
        : (
            env.GOOGLE_CONNECT_CLIENT_ID ||
            env.GOOGLE_CLIENT_ID
          ) &&
          env.GOOGLE_CONNECT_CLIENT_SECRET
    );

    return {
      id,
      name: p.label,
      enabled: enabled.has(id),
      configured,

      // Chỉ trả trạng thái tài khoản
      // của người dùng đang đăng nhập.
      connected: connected.has(id),

      available: enabled.has(id) && configured
    };
  });
}
