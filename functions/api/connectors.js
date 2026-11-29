
import {
  verifyGoogle,
  isAdmin
} from "../../lib/auth.js";

import {
  requiredEnv,
  statusFor,
  listPending
} from "../../lib/gen/connector-core.js";

const json = (body, status = 200) =>
  new Response(
    JSON.stringify(body),
    {
      status,
      headers: {
        "content-type":
          "application/json; charset=utf-8",
        "cache-control": "no-store"
      }
    }
  );

export async function onRequestGet({
  request,
  env
}) {
  try {
    requiredEnv(env);

    const user = await verifyGoogle(
      request.headers.get("x-google-id") || "",
      env
    );

    if (!user) {
      return json({
        error: "Bạn cần đăng nhập ARK AI."
      }, 401);
    }

    return json({
      admin: isAdmin(user, env),

      providers: await statusFor(
        env,
        user.email
      ),

      // Mỗi User chỉ thấy các thao tác của mình.
      pending: await listPending(
        env,
        user.email
      )
    });
  } catch (e) {
    return json({
      error: String(e.message || e)
    }, 500);
  }
}
