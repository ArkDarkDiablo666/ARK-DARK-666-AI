
import { verifyGoogle } from "../../lib/auth.js";

import {
  startPair,
  pairPlugin,
  listSessions,
  listJobs,
  createJob,
  getJob,
  approveJob,
  pollPlugin,
  finishPlugin
} from "../../lib/gen/figma-live-core.js";

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers":
        "content-type,x-google-id"
    }
  });
}

export async function onRequest({
  request,
  env
}) {
  if (request.method === "OPTIONS") {
    return json({ ok: true });
  }

  try {
    if (!env.DB) {
      throw Error("Thiếu D1 binding DB.");
    }

    if (
      !["GET", "POST"].includes(request.method)
    ) {
      return json({
        error: "Method not allowed"
      }, 405);
    }

    if (
      Number(
        request.headers.get("content-length") || 0
      ) > 100000
    ) {
      return json({
        error: "Payload quá lớn."
      }, 413);
    }

    const body = request.method === "POST"
      ? await request.json()
      : {};

    const op = request.method === "GET"
      ? new URL(request.url).searchParams.get("op")
      : String(body.op || "");

    // Các lệnh Plugin dùng session + secret riêng.
    if (op === "plugin_pair") {
      return json(
        await pairPlugin(
          env,
          body.code,
          body.fileKey
        )
      );
    }

    if (op === "plugin_poll") {
      return json(
        await pollPlugin(
          env,
          body.sessionId,
          body.pluginKey
        )
      );
    }

    if (op === "plugin_result") {
      return json(
        await finishPlugin(
          env,
          body.sessionId,
          body.pluginKey,
          body.jobId,
          body.ok === true,
          body.result
        )
      );
    }

    // Các lệnh từ Website phải xác thực Google.
    if (
      request.method === "POST" &&
      request.headers.get("origin") !==
        new URL(request.url).origin
    ) {
      return json({
        error: "Origin không hợp lệ."
      }, 403);
    }

    const user = await verifyGoogle(
      request.headers.get("x-google-id") || "",
      env
    ).catch(() => null);

    if (!user) {
      return json({
        error: "Cần đăng nhập ARK AI."
      }, 401);
    }

    const owner = user.email;

    if (op === "sessions") {
      return json({
        sessions: await listSessions(env, owner)
      });
    }

    if (op === "jobs") {
      return json({
        jobs: await listJobs(env, owner)
      });
    }

    if (op === "start") {
      return json(
        await startPair(
          env,
          owner,
          body.fileKey
        )
      );
    }

    if (op === "create") {
      return json(
        await createJob(
          env,
          owner,
          body.sessionId,
          body.action,
          body.args
        )
      );
    }

    if (op === "status") {
      return json(
        await getJob(
          env,
          owner,
          body.jobId
        )
      );
    }

    if (op === "approve") {
      return json(
        await approveJob(
          env,
          owner,
          body.jobId,
          body.approve === true
        )
      );
    }

    return json({
      error: "Lệnh không được hỗ trợ."
    }, 400);

  } catch (error) {
    return json({
      error: String(
        error.message || error
      ).slice(0, 350)
    }, error.status || 500);
  }
}
