
// ARK FIGMA LIVE V1 - D1 Bridge
// Khong dung Figma REST API de doc canvas.

const encoder = new TextEncoder();

const digest = async value => {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(value)
  );

  return [...new Uint8Array(hash)]
    .map(x => x.toString(16).padStart(2, "0"))
    .join("");
};

const randomId = bytes => {
  const arr = crypto.getRandomValues(
    new Uint8Array(bytes)
  );

  return btoa(String.fromCharCode(...arr))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
};

function fail(message, status = 400) {
  return Object.assign(new Error(message), {
    status
  });
}

const validId = value =>
  typeof value === "string" &&
  /^[A-Za-z0-9_-]{12,90}$/.test(value);

const validNodeId = value =>
  typeof value === "string" &&
  /^[0-9]+:[0-9]+$/.test(value);

const ACTIONS = new Set([
  "find",
  "selection",
  "inspect",
  "set_text",
  "set_fill",
  "move",
  "resize",
  "rename"
]);

const WRITES = new Set([
  "set_text",
  "set_fill",
  "move",
  "resize",
  "rename"
]);

export function fileKey(input) {
  let value = String(input || "").trim();

  if (value.startsWith("http")) {
    let url;

    try {
      url = new URL(value);
    } catch {
      throw fail("URL Figma không hợp lệ.");
    }

    if (
      url.protocol !== "https:" ||
      !["figma.com", "www.figma.com"].includes(
        url.hostname
      )
    ) {
      throw fail("Chỉ nhận URL Figma chính thức.");
    }

    const match = url.pathname.match(
      /^\/(?:design|file)\/([A-Za-z0-9_-]{8,120})(?:\/|$)/
    );

    if (!match) {
      throw fail("Không tìm thấy file key.");
    }

    value = match[1];
  }

  if (!/^[A-Za-z0-9_-]{8,120}$/.test(value)) {
    throw fail("File key không hợp lệ.");
  }

  return value;
}

async function checkEnabled(env) {
  if (!env.DB) {
    throw fail("Thiếu D1 binding DB.", 503);
  }

  const row = await env.DB.prepare(
    "SELECT enabled FROM connector_provider_settings " +
    "WHERE provider='figma'"
  ).first();

  if (!row || Number(row.enabled) !== 1) {
    throw fail(
      "Admin chưa bật nền tảng Figma.",
      403
    );
  }
}

async function ownerSession(env, id, owner) {
  if (!validId(id)) {
    throw fail("Session ID không hợp lệ.");
  }

  const row = await env.DB.prepare(
    "SELECT * FROM figma_live_sessions " +
    "WHERE id=? AND owner_email=?"
  ).bind(id, owner).first();

  if (
    !row ||
    row.expires_at < Date.now()
  ) {
    throw fail(
      "Phiên không tồn tại hoặc đã hết hạn.",
      404
    );
  }

  return row;
}

async function pluginSession(
  env,
  id,
  secret
) {
  if (!validId(id) || !validId(secret)) {
    throw fail(
      "Thông tin Plugin không hợp lệ.",
      401
    );
  }

  const row = await env.DB.prepare(
    "SELECT * FROM figma_live_sessions WHERE id=?"
  ).bind(id).first();

  if (
    !row ||
    row.state !== "active" ||
    row.expires_at < Date.now() ||
    !row.plugin_hash ||
    row.plugin_hash !== await digest(secret)
  ) {
    throw fail(
      "Phiên Plugin không hợp lệ.",
      401
    );
  }

  await checkEnabled(env);

  return row;
}

// ===================================================
// TAO MA GHEP - USER
// ===================================================

export async function startPair(
  env,
  owner,
  input
) {
  await checkEnabled(env);

  const key = fileKey(input);
  const id = randomId(18);
  const code = randomId(15);
  const now = Date.now();

  await env.DB.prepare(
    "INSERT INTO figma_live_sessions " +
    "(id,owner_email,file_key,pair_hash,state," +
    "created_at,pair_expires_at,expires_at) " +
    "VALUES(?,?,?,?,?,?,?,?)"
  ).bind(
    id,
    owner,
    key,
    await digest(code),
    "pairing",
    now,
    now + 600000,
    now + 7200000
  ).run();

  return {
    sessionId: id,
    fileKey: key,
    pairCode: code,
    expiresInSeconds: 600
  };
}

// ===================================================
// GHEP PLUGIN - ONE TIME CODE
// ===================================================

export async function pairPlugin(
  env,
  code,
  inputKey
) {
  await checkEnabled(env);

  const supplied = String(code || "").trim();

  if (!validId(supplied)) {
    throw fail("Mã ghép không hợp lệ.", 401);
  }

  const row = await env.DB.prepare(
    "SELECT * FROM figma_live_sessions " +
    "WHERE pair_hash=? AND state='pairing' " +
    "AND pair_expires_at>?"
  ).bind(
    await digest(supplied),
    Date.now()
  ).first();

  if (
    !row ||
    row.file_key !== fileKey(inputKey)
  ) {
    throw fail(
      "Mã ghép sai, hết hạn hoặc khác file.",
      401
    );
  }

  const pluginKey = randomId(32);

  const updated = await env.DB.prepare(
    "UPDATE figma_live_sessions " +
    "SET state='active',plugin_hash=?," +
    "pair_hash='',last_seen=? " +
    "WHERE id=? AND state='pairing'"
  ).bind(
    await digest(pluginKey),
    Date.now(),
    row.id
  ).run();

  if (!updated.meta?.changes) {
    throw fail("Mã ghép đã sử dụng.", 409);
  }

  return {
    sessionId: row.id,
    pluginKey,
    fileKey: row.file_key
  };
}

// ===================================================
// PHIEN DANG HOAT DONG
// ===================================================

export async function listSessions(
  env,
  owner
) {
  await checkEnabled(env);

  const data = await env.DB.prepare(
    "SELECT id,file_key,state,last_seen,expires_at " +
    "FROM figma_live_sessions " +
    "WHERE owner_email=? AND expires_at>? " +
    "ORDER BY created_at DESC LIMIT 15"
  ).bind(
    owner,
    Date.now()
  ).all();

  return data.results || [];
}

// ===================================================
// DANH SACH JOB
// ===================================================

export async function listJobs(
  env,
  owner
) {
  const data = await env.DB.prepare(
    "SELECT id,session_id,action,args_json," +
    "state,created_at,result_json " +
    "FROM figma_live_jobs " +
    "WHERE owner_email=? " +
    "ORDER BY created_at DESC LIMIT 25"
  ).bind(owner).all();

  return (data.results || []).map(job => ({
    id: job.id,
    session_id: job.session_id,
    action: job.action,
    args: JSON.parse(job.args_json),
    state: job.state,
    created_at: job.created_at,
    result: job.result_json
      ? JSON.parse(job.result_json)
      : null
  }));
}

// ===================================================
// VALIDATE VA TAO LENH
// ===================================================

export async function createJob(
  env,
  owner,
  sessionId,
  action,
  args = {}
) {
  await checkEnabled(env);

  const session = await ownerSession(
    env,
    sessionId,
    owner
  );

  if (
    session.state !== "active" ||
    Date.now() - session.last_seen > 90000
  ) {
    throw fail(
      "Figma Plugin chưa trực tuyến.",
      409
    );
  }

  if (!ACTIONS.has(action)) {
    throw fail("Lệnh không hỗ trợ.");
  }

  if (
    !args ||
    typeof args !== "object" ||
    Array.isArray(args)
  ) {
    throw fail("Tham số không hợp lệ.");
  }

  const a = {};

  if (action === "find") {
    a.query = String(args.query || "")
      .trim()
      .slice(0, 100);

    a.scope =
      args.scope === "selection"
        ? "selection"
        : "current_page";

    if (!a.query) {
      throw fail("Thiếu tên layer cần tìm.");
    }
  }

  if (action === "inspect" || WRITES.has(action)) {
    a.nodeId = String(args.nodeId || "")
      .replace(/^(\d+)-(\d+)$/, "$1:$2");

    if (!validNodeId(a.nodeId)) {
      throw fail(
        "Cần node ID thực, dạng 97:1588."
      );
    }
  }

  if (action === "set_text") {
    a.text = String(args.text ?? "").slice(0, 4000);
  }

  if (action === "set_fill") {
    a.color = String(args.color || "")
      .trim()
      .toUpperCase();

    if (!/^#[0-9A-F]{6}$/.test(a.color)) {
      throw fail("Màu phải dạng #RRGGBB.");
    }
  }

  if (action === "move" || action === "resize") {
    const keys = action === "move"
      ? ["x", "y"]
      : ["width", "height"];

    for (const key of keys) {
      const value = Number(args[key]);

      if (
        !Number.isFinite(value) ||
        Math.abs(value) > 100000 ||
        (action === "resize" && value < 1)
      ) {
        throw fail(key + " không hợp lệ.");
      }

      a[key] = value;
    }
  }

  if (action === "rename") {
    a.name = String(args.name || "")
      .trim()
      .slice(0, 120);

    if (!a.name) {
      throw fail("Thiếu tên layer.");
    }
  }

  const id = randomId(18);
  const now = Date.now();

  const state = WRITES.has(action)
    ? "pending_approval"
    : "queued";

  await env.DB.prepare(
    "INSERT INTO figma_live_jobs " +
    "(id,session_id,owner_email,action,args_json," +
    "state,created_at,updated_at,expires_at) " +
    "VALUES(?,?,?,?,?,?,?,?,?)"
  ).bind(
    id,
    session.id,
    owner,
    action,
    JSON.stringify(a),
    state,
    now,
    now,
    now + 600000
  ).run();

  return {
    jobId: id,
    action,
    state,
    fileKey: session.file_key,
    message: WRITES.has(action)
      ? "Chờ User duyệt trong ARK AI Connections."
      : "Đã gửi tới Plugin. Kiểm tra status."
  };
}

// ===================================================
// KIEM TRA TRANG THAI
// ===================================================

export async function getJob(
  env,
  owner,
  id
) {
  if (!validId(id)) {
    throw fail("Job ID không hợp lệ.");
  }

  const row = await env.DB.prepare(
    "SELECT * FROM figma_live_jobs " +
    "WHERE id=? AND owner_email=?"
  ).bind(id, owner).first();

  if (!row) {
    throw fail("Không tìm thấy lệnh.", 404);
  }

  return {
    jobId: row.id,
    action: row.action,
    state: row.state,
    args: JSON.parse(row.args_json),
    result: row.result_json
      ? JSON.parse(row.result_json)
      : null
  };
}

// ===================================================
// USER DUYET / TU CHOI
// ===================================================

export async function approveJob(
  env,
  owner,
  id,
  yes
) {
  const job = await getJob(env, owner, id);

  if (job.state !== "pending_approval") {
    throw fail("Lệnh không còn chờ duyệt.", 409);
  }

  const row = await env.DB.prepare(
    "SELECT expires_at FROM figma_live_jobs " +
    "WHERE id=? AND owner_email=?"
  ).bind(id, owner).first();

  if (!row || row.expires_at < Date.now()) {
    throw fail("Lệnh đã hết hạn.", 409);
  }

  const state = yes ? "queued" : "rejected";

  const result = await env.DB.prepare(
    "UPDATE figma_live_jobs " +
    "SET state=?,updated_at=? " +
    "WHERE id=? AND owner_email=? " +
    "AND state='pending_approval'"
  ).bind(
    state,
    Date.now(),
    id,
    owner
  ).run();

  if (!result.meta?.changes) {
    throw fail("Lệnh đã được xử lý.", 409);
  }

  return {
    jobId: id,
    state
  };
}

// ===================================================
// PLUGIN POLLING
// ===================================================

export async function pollPlugin(
  env,
  id,
  secret
) {
  const session = await pluginSession(
    env,
    id,
    secret
  );

  if (
    Date.now() - Number(session.last_seen) > 20000
  ) {
    await env.DB.prepare(
      "UPDATE figma_live_sessions " +
      "SET last_seen=? WHERE id=?"
    ).bind(
      Date.now(),
      id
    ).run();
  }

  const job = await env.DB.prepare(
    "SELECT id,action,args_json " +
    "FROM figma_live_jobs " +
    "WHERE session_id=? AND state='queued' " +
    "AND expires_at>? " +
    "ORDER BY created_at LIMIT 1"
  ).bind(
    id,
    Date.now()
  ).first();

  if (!job) {
    return { job: null };
  }

  const changed = await env.DB.prepare(
    "UPDATE figma_live_jobs " +
    "SET state='running',updated_at=? " +
    "WHERE id=? AND state='queued'"
  ).bind(
    Date.now(),
    job.id
  ).run();

  if (!changed.meta?.changes) {
    return { job: null };
  }

  return {
    job: {
      id: job.id,
      action: job.action,
      args: JSON.parse(job.args_json)
    }
  };
}

// ===================================================
// PLUGIN TRA KET QUA
// ===================================================

export async function finishPlugin(
  env,
  id,
  secret,
  jobId,
  ok,
  result
) {
  await pluginSession(env, id, secret);

  if (!validId(jobId)) {
    throw fail("Job ID không hợp lệ.");
  }

  const json = JSON.stringify(result ?? null);

  if (
    encoder.encode(json).byteLength > 70000
  ) {
    throw fail(
      "Kết quả quá lớn, hãy thu hẹp phạm vi.",
      413
    );
  }

  const state = ok ? "done" : "failed";

  const updated = await env.DB.prepare(
    "UPDATE figma_live_jobs " +
    "SET state=?,result_json=?,updated_at=? " +
    "WHERE id=? AND session_id=? " +
    "AND state='running'"
  ).bind(
    state,
    json,
    Date.now(),
    jobId,
    id
  ).run();

  if (!updated.meta?.changes) {
    throw fail(
      "Job đã xử lý hoặc không tồn tại.",
      409
    );
  }

  return { ok: true };
}
