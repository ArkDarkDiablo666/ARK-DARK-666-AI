
import {
  requiredEnv,
  exchangeCode,
  saveToken,
  PROVIDERS
} from "../../../lib/gen/connector-core.js";

import {
  requireProviderEnabled
} from "../../../lib/gen/connector-policy.js";

const cookieName = "__Host-ark_connector_state";

const clearCookie =
  `${cookieName}=; Path=/; HttpOnly; Secure; ` +
  "SameSite=Lax; Max-Age=0";

const safe = v =>
  JSON.stringify(v)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028");

function page(message, ok, origin) {
  const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport"
      content="width=device-width,initial-scale=1">
<title>ARK AI · Kết nối</title>
<style>
:root { color-scheme: dark; }
body {
  font: 14px/1.6 system-ui;
  background: #0b0b0c;
  color: #f4f1f1;
  display: grid;
  place-items: center;
  min-height: 80vh;
}
main {
  padding: 24px;
  border: 1px solid #393033;
  border-radius: 16px;
  max-width: 440px;
  border-top: 3px solid #e11d2e;
}
h2 { font-size: 20px; }
</style>
</head>
<body>
<main>
  <h2>${ok ? "Đã kết nối" : "Kết nối không thành công"}</h2>
  <p id="notice"></p>
</main>
<script>
document.getElementById("notice").textContent =
  ${safe(message)};

if (window.opener) {
  window.opener.postMessage(
    {
      type: "ARK_CONNECT_DONE",
      ok: ${ok}
    },
    ${safe(origin)}
  );

  setTimeout(() => window.close(), 900);
}
</script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "set-cookie": clearCookie,
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",

      "content-security-policy":
        "default-src 'none'; " +
        "script-src 'unsafe-inline'; " +
        "style-src 'unsafe-inline'; " +
        "base-uri 'none'; form-action 'none'"
    }
  });
}

function cookieState(request) {
  const raw = request.headers.get("cookie") || "";

  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");

    if (k === cookieName) {
      return v.join("=");
    }
  }

  return "";
}

export async function onRequestGet({
  request,
  env
}) {
  const url = new URL(request.url);
  const origin = url.origin;

  try {
    requiredEnv(env);

    const state =
      url.searchParams.get("state") || "";

    const code =
      url.searchParams.get("code") || "";

    if (
      !/^[A-Za-z0-9_-]{30,100}$/.test(state) ||
      !code ||
      code.length > 3000
    ) {
      throw new Error(
        "Phiên cấp quyền đã bị hủy hoặc không hợp lệ."
      );
    }

    if (cookieState(request) !== state) {
      throw new Error(
        "Trình duyệt không khớp phiên kết nối OAuth."
      );
    }

    // OAuth state chỉ sử dụng một lần.
    // Email được lấy từ phiên khởi tạo trong D1.
    const row = await env.DB.prepare(
      "DELETE FROM connector_oauth_states " +
      "WHERE state=? AND expires_at>? " +
      "RETURNING user_email,provider,verifier"
    ).bind(
      state,
      Date.now()
    ).first();

    if (!row || !PROVIDERS[row.provider]) {
      throw new Error(
        "Phiên kết nối đã hết hạn hoặc đã sử dụng."
      );
    }

    await requireProviderEnabled(
      env,
      row.provider
    );

    const token = await exchangeCode(
      env,
      row.provider,
      code,
      row.verifier,
      origin
    );

    // Lưu token của từng người dùng riêng biệt.
    await saveToken(
      env,
      row.user_email,
      row.provider,
      token
    );

    return page(
      `Đã kết nối ${PROVIDERS[row.provider].label} ` +
      "với tài khoản của bạn.",
      true,
      origin
    );
  } catch (e) {
    return page(
      "Không thể kết nối: " +
      String(e.message || e).slice(0, 180),
      false,
      origin
    );
  }
}
