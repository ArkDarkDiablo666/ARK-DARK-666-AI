import { verifyGoogle } from "../../lib/auth.js";
import {
  ensureAccess,
  providerEnabled
} from "../../lib/gen/connector-policy.js";

const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const randomCode = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(12)),
    n => chars[n % chars.length]
  ).join("");

const randomToken = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(32)),
    b => b.toString(16).padStart(2, "0")
  ).join("");

const hash = async s =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(s)
      )
    ),
    b => b.toString(16).padStart(2, "0")
  ).join("");

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type":
        "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST,OPTIONS",
      "access-control-allow-headers": "content-type"
    }
  });

const sameOrigin = r =>
  r.headers.get("origin") ===
  new URL(r.url).origin;

async function userFrom(request, env) {
  if (!sameOrigin(request)) {
    throw Error("Yêu cầu phải từ trang ARK AI.");
  }

  const user = await verifyGoogle(
    request.headers.get("x-google-id") || "",
    env
  );

  if (!user?.email) {
    throw Error("Hãy đăng nhập ARK AI.");
  }

  return user.email.trim().toLowerCase();
}

function fileKey(value) {
  let url;

  try {
    url = new URL(String(value || ""));
  } catch {
    throw Error("Link Figma không hợp lệ.");
  }

  if (
    url.protocol !== "https:" ||
    !["figma.com", "www.figma.com"]
      .includes(url.hostname)
  ) {
    throw Error("Cần link figma.com chính thức.");
  }

  const match = url.pathname.match(
    /^\/(?:design|file)\/([A-Za-z0-9_-]{8,120})(?:\/|$)/
  );

  if (!match) {
    throw Error("Link không có fileKey.");
  }

  return match[1];
}

async function pluginSession(env, token) {
  if (
    !/^[a-f0-9]{64}$/.test(String(token || ""))
  ) {
    throw Error("Phiên plugin không hợp lệ.");
  }

  const row = await env.DB.prepare(
    "SELECT * FROM figma_bridge_sessions " +
    "WHERE token_hash=? AND expires_at>?"
  ).bind(
    await hash(token),
    Date.now()
  ).first();

  if (!row) {
    throw Error(
      "Phiên plugin đã hết hạn. Mở lại plugin."
    );
  }

  return row;
}

export const onRequestOptions = () =>
  new Response(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST,OPTIONS",
      "access-control-allow-headers": "content-type"
    }
  });

export async function onRequestPost({
  request,
  env
}) {
  try {
    if (!env.DB) {
      throw Error("Thiếu D1 binding DB.");
    }

    const body = await request.json();
    const op = String(body?.op || "");
    const now = Date.now();

    if (op === "start") {
      const code = randomCode();
      const token = randomToken();
      const id = crypto.randomUUID();

      await env.DB.prepare(
        "INSERT INTO figma_bridge_sessions" +
        "(id,code,token_hash,created_at,expires_at) " +
        "VALUES(?,?,?,?,?)"
      ).bind(
        id,
        code,
        await hash(token),
        now,
        now + 2 * 3600 * 1000
      ).run();

      return json({ code, token });
    }

    if (op === "claim") {
      const email = await userFrom(
        request,
        env
      );

      await ensureAccess(
        env,
        email,
        "figma"
      );

      const code = String(
        body.code || ""
      ).trim().toUpperCase();

      if (!/^[A-Z2-9]{12}$/.test(code)) {
        throw Error(
          "Mã ghép nối không hợp lệ."
        );
      }

      const key = fileKey(body.url);

      const row = await env.DB.prepare(
        "UPDATE figma_bridge_sessions " +
        "SET user_email=?,file_key=?,code=NULL " +
        "WHERE code=? AND user_email IS NULL " +
        "AND created_at>? RETURNING id"
      ).bind(
        email,
        key,
        code,
        now - 10 * 60 * 1000
      ).first();

      if (!row) {
        throw Error(
          "Mã đã hết hạn hoặc đã sử dụng."
        );
      }

      return json({
        ok: true,
        fileKey: key
      });
    }

    if (op === "status") {
      const email = await userFrom(
        request,
        env
      );

      const row = await env.DB.prepare(
        "SELECT status,result " +
        "FROM figma_edit_jobs " +
        "WHERE id=? AND user_email=?"
      ).bind(
        String(body.id || ""),
        email
      ).first();

      return json(
        row || { error: "Không có lệnh." },
        row ? 200 : 404
      );
    }

    const session = await pluginSession(
      env,
      body.token
    );

    if (!session.user_email) {
      return json({ paired: false });
    }

    if (!await providerEnabled(env, "figma")) {
      throw Error("Admin đã tắt Figma.");
    }

    if (op === "poll") {
      await env.DB.prepare(
        "UPDATE figma_edit_jobs " +
        "SET status='queued',session_id=NULL,updated_at=? " +
        "WHERE status='offered' AND updated_at<?"
      ).bind(
        now,
        now - 15 * 60 * 1000
      ).run();

      const row = await env.DB.prepare(
        `UPDATE figma_edit_jobs
         SET status='offered',
             session_id=?,
             updated_at=?
         WHERE id=(
           SELECT id
           FROM figma_edit_jobs
           WHERE user_email=?
             AND file_key=?
             AND status='queued'
           ORDER BY created_at
           LIMIT 1
         )
         AND status='queued'
         RETURNING id,payload`
      ).bind(
        session.id,
        now,
        session.user_email,
        session.file_key
      ).first();

      return json({
        paired: true,
        fileKey: session.file_key,
        job: row
          ? {
              id: row.id,
              ...JSON.parse(row.payload)
            }
          : null
      });
    }

    if (
      op === "reserve" ||
      op === "reject"
    ) {
      const next = op === "reserve"
        ? "executing"
        : "rejected";

      const row = await env.DB.prepare(
        "UPDATE figma_edit_jobs " +
        "SET status=?,updated_at=? " +
        "WHERE id=? AND session_id=? " +
        "AND status='offered' " +
        "RETURNING id"
      ).bind(
        next,
        now,
        String(body.id || ""),
        session.id
      ).first();

      if (!row) {
        throw Error(
          "Lệnh đã được xử lý hoặc không thuộc phiên này."
        );
      }

      return json({ ok: true });
    }

    if (op === "finish") {
      const next = body.success === true
        ? "done"
        : "unknown";

      const row = await env.DB.prepare(
        "UPDATE figma_edit_jobs " +
        "SET status=?,result=?,updated_at=? " +
        "WHERE id=? AND session_id=? " +
        "AND status='executing' " +
        "RETURNING id"
      ).bind(
        next,
        String(body.result || "").slice(0, 500),
        now,
        String(body.id || ""),
        session.id
      ).first();

      if (!row) {
        throw Error(
          "Không hoàn tất được trạng thái lệnh."
        );
      }

      return json({
        ok: true,
        status: next
      });
    }

    throw Error("Thao tác không hỗ trợ.");

  } catch (error) {
    return json({
      error: String(
        error.message || error
      )
    }, 400);
  }
}
