import { recordActivity } from "../activity.js"; // ARK_ACTIVITY_V1_CONNECTOR_CORE
import { findFigmaNodesWithToken } from "./figma-find.js";
import { inspectFigmaWithToken } from "./figma-inspect.js";

// ARK AI Multi-Connector V3
// Cloudflare Pages Functions + D1.
// Mỗi người dùng sử dụng token OAuth riêng.

import { logEvent } from "../auth.js";

import {
  ensureAccess,
  providerStatuses
} from "./connector-policy.js";

export const PROVIDERS = {
  gmail: {
    label: "Gmail",
    group: "google",
    scope: [
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/gmail.send"
    ]
  },

  drive: {
    label: "Google Drive",
    group: "google",
    scope: [
      "https://www.googleapis.com/auth/drive.metadata.readonly"
    ]
  },

  docs: {
    label: "Google Docs",
    group: "google",
    scope: [
      "https://www.googleapis.com/auth/documents",
      "https://www.googleapis.com/auth/drive.metadata.readonly"
    ]
  },

  figma: {
    label: "Figma",
    group: "figma",
    scope: [
      "file_content:read",
      "file_comments:read",
      "file_comments:write"
    ]
  }
};

export const WRITE_ACTIONS = {
  gmail_send: "gmail",
  docs_append: "docs",
  figma_comment: "figma"
};

const READ_ACTIONS = {
  gmail_search: "gmail",
  gmail_read: "gmail",
  drive_search: "drive",
  docs_search: "docs",
  docs_read: "docs",
  figma_read: "figma", figma_find: "figma",
  figma_comments: "figma"
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function requiredEnv(env) {
  if (!env.DB) {
    throw new Error("Chưa cấu hình D1 env.DB.");
  }

  if (!env.CONNECT_ENCRYPTION_KEY) {
    throw new Error(
      "Chưa cấu hình CONNECT_ENCRYPTION_KEY."
    );
  }
}

export function providerConfig(env, provider) {
  const p = PROVIDERS[provider];

  if (!p) {
    throw new Error("Dịch vụ không hỗ trợ.");
  }

  const id = p.group === "figma"
    ? env.FIGMA_CLIENT_ID
    : (
        env.GOOGLE_CONNECT_CLIENT_ID ||
        env.GOOGLE_CLIENT_ID
      );

  const secret = p.group === "figma"
    ? env.FIGMA_CLIENT_SECRET
    : env.GOOGLE_CONNECT_CLIENT_SECRET;

  if (!id || !secret) {
    throw new Error(
      `Chưa cấu hình OAuth Client ID/Secret cho ${p.label}.`
    );
  }

  return { ...p, id, secret };
}

const b64url = bytes =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

export const randomId = () =>
  b64url(
    crypto.getRandomValues(new Uint8Array(32))
  );

async function aesKey(env) {
  const s = String(
    env.CONNECT_ENCRYPTION_KEY || ""
  )
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  let bytes;

  try {
    bytes = Uint8Array.from(
      atob(s),
      c => c.charCodeAt(0)
    );
  } catch {
    throw new Error(
      "CONNECT_ENCRYPTION_KEY không phải base64."
    );
  }

  if (bytes.length !== 32) {
    throw new Error(
      "CONNECT_ENCRYPTION_KEY phải mã hóa đúng 32 bytes."
    );
  }

  return crypto.subtle.importKey(
    "raw",
    bytes,
    "AES-GCM",
    false,
    ["encrypt", "decrypt"]
  );
}

export async function seal(
  env,
  email,
  provider,
  data
) {
  const iv = crypto.getRandomValues(
    new Uint8Array(12)
  );

  const cipher = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: encoder.encode(
        email + ":" + provider
      )
    },
    await aesKey(env),
    encoder.encode(
      JSON.stringify(data)
    )
  );

  return (
    b64url(iv) +
    "." +
    b64url(new Uint8Array(cipher))
  );
}

export async function unseal(
  env,
  email,
  provider,
  ciphertext
) {
  const [iv, cipher] =
    String(ciphertext).split(".");

  const dec = v =>
    Uint8Array.from(
      atob(
        v.replace(/-/g, "+")
         .replace(/_/g, "/")
      ),
      c => c.charCodeAt(0)
    );

  const result = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: dec(iv),
      additionalData: encoder.encode(
        email + ":" + provider
      )
    },
    await aesKey(env),
    dec(cipher)
  );

  return JSON.parse(
    decoder.decode(result)
  );
}

export async function saveToken(
  env,
  email,
  provider,
  token,
  scope = "",
  keepRefresh = false
) {
  requiredEnv(env);

  const now = Date.now();

  const expires =
    now +
    Math.max(
      60,
      Number(token.expires_in) || 3600
    ) * 1000;

  const old = keepRefresh
    ? await env.DB.prepare(
        "SELECT token_cipher FROM connected_accounts " +
        "WHERE user_email=? AND provider=?"
      ).bind(email, provider).first()
    : null;

  const previous = old
    ? await unseal(
        env,
        email,
        provider,
        old.token_cipher
      )
    : {};

  // Không kế thừa refresh token từ OAuth mới
  // của một tài khoản bên ngoài khác.
  const combined = {
    ...previous,
    ...token,

    refresh_token:
      token.refresh_token ||
      (
        keepRefresh
          ? previous.refresh_token
          : ""
      ) ||
      ""
  };

  const cipher = await seal(
    env,
    email,
    provider,
    combined
  );

  await env.DB.prepare(
    `INSERT INTO connected_accounts(
       user_email,provider,token_cipher,
       scopes,expires_at,created_at,updated_at
     )
     VALUES(?,?,?,?,?,?,?)
     ON CONFLICT(user_email,provider)
     DO UPDATE SET
       token_cipher=excluded.token_cipher,
       scopes=excluded.scopes,
       expires_at=excluded.expires_at,
       updated_at=excluded.updated_at`
  )
    .bind(
      email,
      provider,
      cipher,
      scope || token.scope || previous.scope || "",
      expires,
      now,
      now
    )
    .run();
}

export async function statusFor(env, email) {
  requiredEnv(env);

  return providerStatuses(
    env,
    email,
    PROVIDERS
  );
}

export async function oauthUrl(
  env,
  provider,
  email,
  origin
) {
  requiredEnv(env);

  const p = providerConfig(env, provider);

  const state = randomId();
  const verifier = randomId();

  const hash = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(verifier)
  );

  const challenge = b64url(
    new Uint8Array(hash)
  );

  const callback =
    origin + "/api/connectors/callback";

  await env.DB.prepare(
    "INSERT INTO connector_oauth_states" +
    "(state,user_email,provider,verifier,expires_at) " +
    "VALUES(?,?,?,?,?)"
  )
    .bind(
      state,
      email,
      provider,
      verifier,
      Date.now() + 5 * 60_000
    )
    .run();

  const params = new URLSearchParams({
    response_type: "code",
    client_id: p.id,
    redirect_uri: callback,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256"
  });

  if (p.group === "figma") {
    params.set(
      "scope",
      p.scope.join(",")
    );
  } else {
    params.set(
      "scope",
      p.scope.join(" ")
    );
    params.set("access_type", "offline");
    params.set("prompt", "consent");
  }

  return (
    (
      p.group === "figma"
        ? "https://www.figma.com/oauth?"
        : "https://accounts.google.com/o/oauth2/v2/auth?"
    ) +
    params.toString()
  );
}

async function parseOAuthResponse(resp) {
  const data = await resp.json()
    .catch(() => ({}));

  if (!resp.ok || !data.access_token) {
    throw new Error(
      "OAuth token exchange/refresh thất bại " +
      "(HTTP " + resp.status + ")."
    );
  }

  return data;
}

function basic(id, secret) {
  return "Basic " + btoa(id + ":" + secret);
}

export async function exchangeCode(
  env,
  provider,
  code,
  verifier,
  origin
) {
  const p = providerConfig(env, provider);

  const callback =
    origin + "/api/connectors/callback";

  const form = new URLSearchParams({
    code,
    code_verifier: verifier,
    redirect_uri: callback,
    grant_type: "authorization_code"
  });

  let url;

  const headers = {
    "content-type":
      "application/x-www-form-urlencoded"
  };

  if (p.group === "figma") {
    url =
      "https://api.figma.com/v1/oauth/token";

    headers.authorization =
      basic(p.id, p.secret);
  } else {
    url =
      "https://oauth2.googleapis.com/token";

    form.set("client_id", p.id);
    form.set("client_secret", p.secret);
  }

  return parseOAuthResponse(
    await fetch(url, {
      method: "POST",
      headers,
      body: form
    })
  );
}

async function refreshToken(
  env,
  provider,
  credentials
) {
  const p = providerConfig(env, provider);

  if (!credentials.refresh_token) {
    throw new Error(
      "Kết nối đã hết hạn; hãy kết nối lại."
    );
  }

  const form = new URLSearchParams({
    refresh_token: credentials.refresh_token
  });

  let url;

  const headers = {
    "content-type":
      "application/x-www-form-urlencoded"
  };

  if (p.group === "figma") {
    url =
      "https://api.figma.com/v1/oauth/refresh";

    headers.authorization =
      basic(p.id, p.secret);
  } else {
    url =
      "https://oauth2.googleapis.com/token";

    form.set(
      "grant_type",
      "refresh_token"
    );

    form.set("client_id", p.id);
    form.set("client_secret", p.secret);
  }

  return parseOAuthResponse(
    await fetch(url, {
      method: "POST",
      headers,
      body: form
    })
  );
}

// Mỗi User chỉ được sử dụng token của chính họ.
export async function tokenFor(
  env,
  email,
  provider
) {
  requiredEnv(env);

  await ensureAccess(
    env,
    email,
    provider
  );

  const actor = String(email)
    .trim()
    .toLowerCase();

  const row = await env.DB.prepare(
    "SELECT token_cipher,scopes,expires_at " +
    "FROM connected_accounts " +
    "WHERE user_email=? AND provider=?"
  )
    .bind(actor, provider)
    .first();

  if (!row) {
    throw new Error(
      "Bạn chưa kết nối " + provider + "."
    );
  }

  let credentials = await unseal(
    env,
    actor,
    provider,
    row.token_cipher
  );

  if (
    Number(row.expires_at) <
    Date.now() + 90_000
  ) {
    const fresh = await refreshToken(
      env,
      provider,
      credentials
    );

    await saveToken(
      env,
      actor,
      provider,
      fresh,
      row.scopes,
      true
    );

    credentials = {
      ...credentials,
      ...fresh
    };
  }

  return credentials.access_token;
}

function clamp(v, n = 200) {
  return String(v || "").slice(0, n);
}

function emailAddress(s) {
  return /^[^\s@,<>\r\n]+@[^\s@,<>\r\n]+\.[^\s@,<>\r\n]+$/.test(s);
}

export function validateAction(
  action,
  args = {}
) {
  if (!WRITE_ACTIONS[action]) {
    throw new Error(
      "Thao tác ghi không được hỗ trợ."
    );
  }

  if (
    !args ||
    typeof args !== "object" ||
    Array.isArray(args)
  ) {
    throw new Error(
      "Tham số không hợp lệ."
    );
  }

  if (action === "gmail_send") {
    const to = clamp(args.to, 300).trim();
    const subject = clamp(args.subject, 200).trim();
    const body = clamp(args.body, 12000);

    if (
      !emailAddress(to) ||
      !subject ||
      /[\r\n]/.test(subject) ||
      !body.trim()
    ) {
      throw new Error(
        "Email nhận, tiêu đề hoặc nội dung không hợp lệ."
      );
    }

    return { to, subject, body };
  }

  if (action === "docs_append") {
    const documentId =
      clamp(args.documentId, 150).trim();

    const text = clamp(args.text, 12000);

    if (
      !/^[\w-]{15,150}$/.test(documentId) ||
      !text.trim()
    ) {
      throw new Error(
        "Google Docs ID hoặc nội dung không hợp lệ."
      );
    }

    return { documentId, text };
  }

  if (action === "figma_comment") {
    const fileKey =
      clamp(args.fileKey, 120).trim();

    const message =
      clamp(args.message, 4000).trim();

    if (
      !/^[\w-]{8,120}$/.test(fileKey) ||
      !message
    ) {
      throw new Error(
        "Figma file key hoặc nhận xét không hợp lệ."
      );
    }

    return { fileKey, message };
  }
}

// Agent chỉ tạo bản nháp.
export async function stageAction(
  env,
  email,
  action,
  args
) {
  requiredEnv(env);

  const a = validateAction(action, args);
  const provider = WRITE_ACTIONS[action];

  await ensureAccess(env, email, provider);

  const now = Date.now();
  const id = randomId();

  await env.DB.prepare(
    "INSERT INTO connector_pending_actions" +
    "(id,user_email,provider,action,arguments," +
    "status,created_at,expires_at) " +
    "VALUES(?,?,?,?,?,'pending',?,?)"
  )
    .bind(
      id,
      email,
      provider,
      action,
      JSON.stringify(a),
      now,
      now + 30 * 60_000
    )
    .run();

  await logEvent(
    env,
    "connector_pending",
    email,
    `${action} ${id.slice(0, 10)}`
  );

  return {
    id,
    action,
    args: a,
    message:
      "Đang chờ chính bạn duyệt tại " +
      "/connections.html. " +
      "Chưa thực hiện thao tác."
  };
}

export async function listPending(env, email) {
  requiredEnv(env);

  const result = await env.DB.prepare(
    "SELECT id,user_email,provider,action," +
    "arguments,created_at,expires_at " +
    "FROM connector_pending_actions " +
    "WHERE user_email=? AND status='pending' " +
    "AND expires_at>? " +
    "ORDER BY created_at DESC LIMIT 40"
  )
    .bind(
      String(email || "").trim().toLowerCase(),
      Date.now()
    )
    .all();

  return (result.results || []).map(x => ({
    id: x.id,
    provider: x.provider,
    action: x.action,
    args: JSON.parse(x.arguments),
    createdAt: x.created_at
  }));
}

async function requestApi(
  url,
  accessToken,
  init = {}
) {
  const resp = await fetch(url, {
    ...init,

    headers: {
      authorization: "Bearer " + accessToken,
      ...(init.headers || {})
    },

    redirect: "manual"
  });

  if (
    resp.status >= 300 &&
    resp.status < 400
  ) {
    throw new Error(
      "API chuyển hướng bất thường."
    );
  }

  const data = await resp.json()
    .catch(() => ({}));

  if (!resp.ok) {
    throw new Error(
      "API từ chối yêu cầu (HTTP " +
      resp.status +
      "): " +
      clamp(
        data.error?.message ||
        data.message ||
        "",
        150
      )
    );
  }

  return data;
}

const msgText = m => {
  const out = [];
  const parts = [m.payload];

  while (parts.length) {
    const p = parts.shift();

    if (!p) continue;

    if (
      p.mimeType === "text/plain" &&
      p.body?.data
    ) {
      try {
        const raw = atob(
          p.body.data
            .replace(/-/g, "+")
            .replace(/_/g, "/")
        );

        out.push(
          decoder.decode(
            Uint8Array.from(
              raw,
              c => c.charCodeAt(0)
            )
          )
        );
      } catch {}
    }

    parts.push(...(p.parts || []));
  }

  return out.join("\n").slice(0, 18000);
};

const getId = (id, what) => {
  if (
    !/^[\w-]{8,150}$/.test(
      String(id || "")
    )
  ) {
    throw new Error(
      `ID ${what} không hợp lệ.`
    );
  }

  return id;
};

function extractDoc(doc) {
  const pieces = [];

  const walk = nodes => {
    for (const n of nodes || []) {
      if (n.paragraph) {
        for (const e of n.paragraph.elements || []) {
          if (e.textRun?.content) {
            pieces.push(
              e.textRun.content
            );
          }
        }
      }

      if (n.table) {
        for (const row of n.table.tableRows || []) {
          for (const cell of row.tableCells || []) {
            walk(cell.content);
          }
        }
      }
    }
  };

  if (doc.body?.content) {
    walk(doc.body.content);
  }

  if (doc.tabs?.length) {
    for (const tab of doc.tabs) {
      walk(tab.documentTab?.body?.content);
    }
  }

  return {
    id: doc.documentId,
    title: doc.title,
    text: pieces.join("").slice(0, 30000)
  };
}

async function executeReadInternal(
  env,
  email,
  action,
  args = {}
) {
  const provider = READ_ACTIONS[action];

  if (!provider) {
    throw new Error(
      "Công cụ đọc không tồn tại."
    );
  }

  const token = await tokenFor(
    env,
    email,
    provider
  );

  if (action === "gmail_search") {
    const qs = new URLSearchParams({
      q: clamp(args.query, 250),

      maxResults: String(
        Math.min(
          20,
          Math.max(
            1,
            Number(args.limit) || 10
          )
        )
      )
    });

    return requestApi(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages?" +
      qs,
      token
    );
  }

  if (action === "gmail_read") {
    const id = getId(
      args.id,
      "email"
    );

    const data = await requestApi(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`,
      token
    );

    const heads =
      data.payload?.headers || [];

    const h = name =>
      heads.find(
        x => x.name?.toLowerCase() === name
      )?.value || "";

    return {
      id: data.id,
      from: h("from"),
      to: h("to"),
      subject: h("subject"),
      date: h("date"),
      snippet: data.snippet,
      text: msgText(data)
    };
  }

  if (
    action === "drive_search" ||
    action === "docs_search"
  ) {
    const s = clamp(
      args.query,
      120
    )
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'");

    const filter = action === "docs_search"
      ? "mimeType='application/vnd.google-apps.document' and trashed=false"
      : "trashed=false";

    const q = s
      ? filter + ` and name contains '${s}'`
      : filter;

    const params = new URLSearchParams({
      q,
      fields:
        "nextPageToken,files(id,name,mimeType,webViewLink,modifiedTime)",
      pageSize: "30"
    });

    return requestApi(
      "https://www.googleapis.com/drive/v3/files?" +
      params,
      token
    );
  }

  if (action === "docs_read") {
    const id = getId(
      args.documentId,
      "Docs"
    );

    return extractDoc(
      await requestApi(
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(id)}?includeTabsContent=true`,
        token
      )
    );
  }

  if (action === "figma_read") {
    // ARK_FIGMA_DEEP_READ_V1
    return inspectFigmaWithToken(token, args.fileKey, args.nodeId);
  }

  // ARK_FIGMA_FIND_CORE_V1
  if (action === "figma_find") {
    return findFigmaNodesWithToken(
      token,
      args.fileKey,
      args.query,
      args.limit
    );
  }

  if (action === "figma_comments") {
    const key = getId(
      args.fileKey,
      "Figma"
    );

    const data = await requestApi(
      `https://api.figma.com/v1/files/${encodeURIComponent(key)}/comments`,
      token
    );

    return {
      comments:
        (data.comments || [])
          .slice(-40)
          .map(c => ({
            id: c.id,
            message:
              clamp(c.message, 1500),
            created_at: c.created_at
          }))
    };
  }
}

async function executeWriteInternal(
  env,
  email,
  action,
  args
) {
  const provider = WRITE_ACTIONS[action];

  const token = await tokenFor(
    env,
    email,
    provider
  );

  if (action === "gmail_send") {
    const raw =
      `To: ${args.to}\r\n` +
      `Subject: ${args.subject}\r\n` +
      "MIME-Version: 1.0\r\n" +
      "Content-Type: text/plain; charset=UTF-8\r\n" +
      "\r\n" +
      args.body;

    const encoded = b64url(
      encoder.encode(raw)
    );

    const data = await requestApi(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      token,
      {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          raw: encoded
        })
      }
    );

    return {
      id: data.id,
      threadId: data.threadId,
      sent: true
    };
  }

  if (action === "docs_append") {
    const data = await requestApi(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(args.documentId)}:batchUpdate`,
      token,
      {
        method: "POST",

        headers: {
          "content-type": "application/json"
        },

        body: JSON.stringify({
          requests: [
            {
              insertText: {
                endOfSegmentLocation: {},
                text: "\n" + args.text
              }
            }
          ]
        })
      }
    );

    return {
      updated: true,
      documentId: args.documentId,
      writeControl:
        data.writeControl || null
    };
  }

  if (action === "figma_comment") {
    const data = await requestApi(
      `https://api.figma.com/v1/files/${encodeURIComponent(args.fileKey)}/comments`,
      token,
      {
        method: "POST",

        headers: {
          "content-type": "application/json"
        },

        body: JSON.stringify({
          message: args.message
        })
      }
    );

    return {
      id: data.id,
      posted: true
    };
  }
}

export async function executeRead(env,email,action,args={}) {
  const started=Date.now();const trace_id=env?._trace_id||null;
  try {
    const result=await executeReadInternal(env,email,action,args);
    await recordActivity(env,{category:'log_system',actor:email,action:'connector.read.'+action,status:'ok',trace_id,duration_ms:Date.now()-started,detail:{tool:action}});
    return result;
  } catch (e) {
    await recordActivity(env,{category:'log_system',actor:email,action:'connector.read.'+action,status:'error',trace_id,duration_ms:Date.now()-started,detail:{tool:action}});
    await recordActivity(env,{category:'log_system',actor:email,action:'connector.read_failed',status:'error',trace_id,detail:{tool:action}});
    throw e;
  }
}

async function executeWrite(env,email,action,args) {
  const started=Date.now();const trace_id=env?._trace_id||null;
  try {
    const result=await executeWriteInternal(env,email,action,args);
    await recordActivity(env,{category:'log_system',actor:email,action:'connector.write.'+action,status:'ok',trace_id,duration_ms:Date.now()-started,detail:{tool:action}});
    return result;
  } catch(e) {
    await recordActivity(env,{category:'log_system',actor:email,action:'connector.write.'+action,status:'error',trace_id,duration_ms:Date.now()-started,detail:{tool:action}});
    throw e;
  }
}

export async function decideAction(
  env,
  email,
  id,
  approve
) {
  requiredEnv(env);

  if (
    !/^[\w-]{30,80}$/.test(String(id))
  ) {
    throw new Error(
      "ID thao tác không hợp lệ."
    );
  }

  const actor = String(email || "")
    .trim()
    .toLowerCase();

  if (!actor) {
    throw new Error("Chưa đăng nhập.");
  }

  const status = approve
    ? "executing"
    : "rejected";

  const now = Date.now();

  // UPDATE có ràng buộc user_email.
  // User khác không thể duyệt thay.
  const row = await env.DB.prepare(
    "UPDATE connector_pending_actions " +
    "SET status=?,completed_at=? " +
    "WHERE id=? AND user_email=? " +
    "AND status='pending' AND expires_at>? " +
    "RETURNING user_email,provider,action,arguments"
  )
    .bind(
      status,
      now,
      id,
      actor,
      now
    )
    .first();

  if (!row) {
    throw new Error(
      "Yêu cầu không thuộc tài khoản này, " +
      "đã xử lý hoặc hết hạn."
    );
  }

  if (!approve) {
    await logEvent(
      env,
      "connector_rejected",
      actor,
      row.action
    );

    return { status: "rejected" };
  }

  try {
    await ensureAccess(
      env,
      actor,
      row.provider
    );
  } catch {
    await env.DB.prepare(
      "UPDATE connector_pending_actions " +
      "SET status='rejected',result=? " +
      "WHERE id=? AND user_email=?"
    ).bind(
      "Dịch vụ đã tắt hoặc tài khoản đã ngắt kết nối.",
      id,
      actor
    ).run();

    return {
      status: "rejected",
      message: "Không còn quyền thực hiện."
    };
  }

  try {
    const args = validateAction(
      row.action,
      JSON.parse(row.arguments)
    );

    const result = await executeWrite(
      env,
      actor,
      row.action,
      args
    );

    await env.DB.prepare(
      "UPDATE connector_pending_actions " +
      "SET status='done',result=?,completed_at=? " +
      "WHERE id=? AND user_email=?"
    )
      .bind(
        JSON.stringify(result).slice(0, 4000),
        Date.now(),
        id,
        actor
      )
      .run();

    await logEvent(
      env,
      "connector_done",
      actor,
      row.action
    );

    return {
      status: "done",
      result
    };
  } catch (e) {
    // Không retry tự động tác vụ có side effect.
    await env.DB.prepare(
      "UPDATE connector_pending_actions " +
      "SET status='unknown',result=? " +
      "WHERE id=? AND user_email=?"
    )
      .bind(
        clamp(e.message || e, 300),
        id,
        actor
      )
      .run()
      .catch(() => {});

    await logEvent(
      env,
      "connector_unknown",
      actor,
      row.action
    );

    return {
      status: "unknown",
      message:
        "Không xác định nhà cung cấp đã thực hiện chưa. " +
        "Kiểm tra trước khi thử lại."
    };
  }
}
