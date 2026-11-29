
import {
  verifyGoogle,
  isAdmin,
  logEvent
} from "../../../lib/auth.js";

import {
  requiredEnv,
  decideAction,
  PROVIDERS
} from "../../../lib/gen/connector-core.js";

import {
  setProviderEnabled
} from "../../../lib/gen/connector-policy.js";

const json = (
  body,
  status = 200
) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type":
      "application/json; charset=utf-8",
    "cache-control": "no-store"
  }
});

export async function onRequestPost({
  request,
  env
}) {
  if (
    request.headers.get("origin") !==
    new URL(request.url).origin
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

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return json({
        error: "JSON không hợp lệ."
      }, 400);
    }

    const op = body.op;

    // Admin chỉ bật/tắt nhà cung cấp.
    // Không dùng token của Admin cho User.
    if (op === "enable") {
      if (!isAdmin(user, env)) {
        return json({
          error:
            "Chỉ Admin được cấu hình dịch vụ."
        }, 403);
      }

      const result = await setProviderEnabled(
        env,
        user.email,
        body.provider,
        body.enabled
      );

      await logEvent(
        env,
        "connector_enable",
        user.email,
        `${result.provider}:${result.enabled}`
      );

      return json(result);
    }

    if (
      op === "disconnect" &&
      !PROVIDERS[body.provider]
    ) {
      return json({
        error: "Dịch vụ không được hỗ trợ."
      }, 400);
    }

    if (op === "disconnect") {
      const provider = body.provider;

      // Xóa token chỉ của tài khoản đăng nhập.
      await env.DB.prepare(
        "DELETE FROM connected_accounts " +
        "WHERE user_email=? AND provider=?"
      ).bind(
        user.email,
        provider
      ).run();

      await env.DB.prepare(
        "UPDATE connector_pending_actions " +
        "SET status='rejected' " +
        "WHERE user_email=? AND provider=? " +
        "AND status='pending'"
      ).bind(
        user.email,
        provider
      ).run();

      await logEvent(
        env,
        "connector_disconnect",
        user.email,
        provider
      );

      return json({ ok: true });
    }

    // Chính User duyệt thao tác của họ.
    if (op === "approve" || op === "reject") {
      return json(
        await decideAction(
          env,
          user.email,
          body.id,
          op === "approve"
        )
      );
    }

    if (op === "share" || op === "select") {
      return json({
        error:
          "Không còn chia sẻ tài khoản Admin. " +
          "Mỗi User kết nối OAuth riêng."
      }, 400);
    }

    return json({
      error: "Thao tác không hỗ trợ."
    }, 400);
  } catch (e) {
    return json({
      error: String(e.message || e)
    }, 400);
  }
}
