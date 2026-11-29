
import {
  verifyGoogle
} from "../../../lib/auth.js";

import {
  requiredEnv,
  oauthUrl,
  PROVIDERS
} from "../../../lib/gen/connector-core.js";

import {
  requireProviderEnabled
} from "../../../lib/gen/connector-policy.js";

const json = (
  body,
  status = 200,
  extra = {}
) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json",
    "cache-control": "no-store",
    ...extra
  }
});

export async function onRequestPost({
  request,
  env
}) {
  const origin = new URL(request.url).origin;

  if (
    request.headers.get("origin") !== origin
  ) {
    return json({
      error: "Origin không hợp lệ."
    }, 403);
  }

  try {
    requiredEnv(env);

    const user = await verifyGoogle(
      request.headers.get("x-google-id") || "",
      env
    );

    if (!user) {
      return json({
        error: "Chưa đăng nhập ARK AI."
      }, 401);
    }

    const body = await request.json();

    if (!PROVIDERS[body?.provider]) {
      return json({
        error: "Nhà cung cấp không hỗ trợ."
      }, 400);
    }

    // Admin phải bật dịch vụ trước.
    await requireProviderEnabled(
      env,
      body.provider
    );

    // OAuth state gắn với chính email User.
    const url = await oauthUrl(
      env,
      body.provider,
      user.email,
      origin
    );

    const state = new URL(url)
      .searchParams.get("state");

    if (!state) {
      throw new Error(
        "Không tạo được OAuth state."
      );
    }

    // Ràng buộc callback với trình duyệt
    // khởi tạo luồng OAuth.
    const cookie =
      `__Host-ark_connector_state=${state}; ` +
      "Path=/; HttpOnly; Secure; " +
      "SameSite=Lax; Max-Age=300";

    return json(
      { url },
      200,
      { "set-cookie": cookie }
    );
  } catch (e) {
    return json({
      error: String(e.message || e)
    }, 400);
  }
}
