
// ARK_FIGMA_FIND_LIMIT_V3
// Search safely with caching and HTTP 429 cooldown.

import {
  parseFigmaReference
} from "./figma-inspect.js";

const MAX_BYTES = 4_000_000;
const MAX_REQUESTS = 3;
const MAX_MS = 14_000;

const CACHE_MS = 90_000;
const CACHE_MAX = 12;

const cache = new Map();
const cooldown = new Map();

const containers = new Set([
  "CANVAS",
  "FRAME",
  "SECTION",
  "GROUP",
  "COMPONENT",
  "COMPONENT_SET",
  "INSTANCE"
]);

const norm = x =>
  String(x ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[_–—-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

class TooLarge extends Error {}

class RateLimited extends Error {
  constructor(data) {
    super("Figma HTTP 429");
    this.data = data;
  }
}

// Phan biet token cua tung nguoi dung.
// Khong luu token goc trong cache key.

async function authKey(token) {
  const bytes = new TextEncoder().encode(token);

  const hash = await crypto.subtle.digest(
    "SHA-256",
    bytes
  );

  return Array.from(
    new Uint8Array(hash),
    b => b.toString(16).padStart(2, "0")
  ).join("");
}

// Doc thong tin gioi han Figma.

function parseLimit(res) {
  const raw = res.headers.get("retry-after");
  const seconds = Number(raw);

  const wait =
    Number.isFinite(seconds) && seconds > 0
      ? Math.ceil(seconds)
      : 60;

  return {
    retryAfterSeconds: Math.min(
      wait,
      31 * 86400
    ),

    planTier:
      res.headers.get("x-figma-plan-tier") ||
      "unknown",

    rateLimitType:
      res.headers.get("x-figma-rate-limit-type") ||
      "unknown",

    rateLimited: true
  };
}

// Doc phan hoi co gioi han dung luong.

async function boundedRead(response) {
  const length = Number(
    response.headers.get("content-length") || 0
  );

  if (length > MAX_BYTES) {
    throw new TooLarge(
      "Phan hoi Figma qua lon."
    );
  }

  const reader = response.body?.getReader();

  if (!reader) {
    const raw = await response.text();

    if (
      new TextEncoder().encode(raw).byteLength >
      MAX_BYTES
    ) {
      throw new TooLarge("Nhanh qua lon.");
    }

    return JSON.parse(raw);
  }

  let size = 0;
  const chunks = [];

  while (true) {
    const { done, value } =
      await reader.read();

    if (done) break;

    size += value.byteLength;

    if (size > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      throw new TooLarge("Nhanh qua lon.");
    }

    chunks.push(value);
  }

  const merged = new Uint8Array(size);
  let position = 0;

  for (const chunk of chunks) {
    merged.set(chunk, position);
    position += chunk.byteLength;
  }

  return JSON.parse(
    new TextDecoder().decode(merged)
  );
}

// Gui request, tuan thu cooldown va cache.

async function requestJson(token, key, url) {
  const now = Date.now();

  const cd = cooldown.get(key);

  if (cd && cd.until > now) {
    throw new RateLimited({
      ...cd.data,

      retryAfterSeconds: Math.ceil(
        (cd.until - now) / 1000
      ),

      fromCooldown: true
    });
  }

  const cacheKey = key + ":" + url;
  const cached = cache.get(cacheKey);

  if (cached && cached.until > now) {
    return {
      data: cached.data,
      cached: true
    };
  }

  const ctrl = new AbortController();

  const timer = setTimeout(
    () => ctrl.abort(),
    10000
  );

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`
      },

      signal: ctrl.signal,
      redirect: "manual"
    });

    if (response.status === 429) {
      const data = parseLimit(response);

      cooldown.set(key, {
        until:
          Date.now() +
          data.retryAfterSeconds * 1000,

        data
      });

      if (cooldown.size > 100) {
        cooldown.delete(
          cooldown.keys().next().value
        );
      }

      throw new RateLimited(data);
    }

    if (
      response.status === 401 ||
      response.status === 403
    ) {
      throw new Error(
        `Figma HTTP ${response.status}: ` +
        "OAuth het han hoac thieu quyen."
      );
    }

    if (response.status === 404) {
      throw new Error(
        "Figma HTTP 404: file/node khong ton tai " +
        "hoac chua chia se tai khoan."
      );
    }

    if (!response.ok) {
      throw new Error(
        `Figma HTTP ${response.status}`
      );
    }

    const data = await boundedRead(response);

    cache.set(cacheKey, {
      until: Date.now() + CACHE_MS,
      data
    });

    if (cache.size > CACHE_MAX) {
      cache.delete(
        cache.keys().next().value
      );
    }

    return {
      data,
      cached: false
    };

  } finally {
    clearTimeout(timer);
  }
}

// Tim layer theo tung nhanh.

export async function findFigmaNodesWithToken(
  token,
  reference,
  query,
  limit = 30
) {
  if (!token) {
    throw new Error(
      "Chua co tai khoan Figma ket noi."
    );
  }

  const { fileKey } =
    parseFigmaReference(reference);

  const text = norm(query);

  if (!text || text.length > 100) {
    throw new Error(
      "Ten layer khong hop le."
    );
  }

  const max = Math.max(
    1,
    Math.min(50, Number(limit) || 30)
  );

  const targetCount =
    text.includes("sidebar") ? 2 : 1;

  const words = text.split(" ").filter(Boolean);

  const base =
    "https://api.figma.com/v1/files/" +
    encodeURIComponent(fileKey);

  const key = await authKey(token);
  const started = Date.now();

  let requests = 0;
  let cacheHits = 0;
  let name = "";
  let reason = "";

  const skipped = [];
  const found = [];
  const pending = [];

  const scanned = new Set();
  const queued = new Set();

  const invoke = async url => {
    const value = await requestJson(
      token,
      key,
      url
    );

    if (value.cached) {
      cacheHits++;
    } else {
      requests++;
    }

    return value.data;
  };

  function scan(root, path = [], page = "") {
    if (
      !root?.id ||
      scanned.has(root.id)
    ) {
      return;
    }

    scanned.add(root.id);

    const nm = String(root.name ?? "");
    const next = [...path, nm];

    const p =
      root.type === "CANVAS"
        ? nm
        : page;

    const title = norm(nm);

    if (
      title.includes(text) ||
      words.every(w => title.includes(w))
    ) {
      const box =
        root.absoluteBoundingBox ||
        root.absoluteRenderBounds;

      found.push({
        id: root.id,
        name: nm,
        type: root.type,
        page: p,

        path: next
          .slice(-9)
          .join(" / "),

        x: box
          ? Math.round(box.x)
          : null,

        y: box
          ? Math.round(box.y)
          : null
      });
    }

    if (
      containers.has(root.type) &&
      !Array.isArray(root.children) &&
      !queued.has(root.id)
    ) {
      queued.add(root.id);

      pending.push({
        id: root.id,
        path: next,
        page: p
      });
    }

    for (const child of root.children || []) {
      scan(child, next, p);
    }
  }

  function hasEnough() {
    if (targetCount === 1) {
      return found.length > 0;
    }

    const pageCounts = new Map();

    for (const m of found) {
      pageCounts.set(
        m.page,
        (pageCounts.get(m.page) || 0) + 1
      );
    }

    return [...pageCounts.values()].some(
      n => n >= targetCount
    );
  }

  function limitedResult(error) {
    return {
      source: "figma_rest_api",
      status: "rate_limited",
      complete: false,

      fileKey,
      fileName: name || null,
      query,

      matches: found.slice(0, max),

      requests,
      cacheHits,
      scannedNodes: scanned.size,
      remainingBranches: pending.length,

      ...error.data,

      note:
        "Figma HTTP 429. Dung truy van. " +
        "KHONG goi lai figma_find hay figma_read " +
        "truoc Retry-After. " +
        "Chua the ket luan layer khong ton tai. " +
        "Kiem tra seat va plan cua file."
    };
  }

  try {
    let root;

    // Uu tien cay cap 2.

    try {
      const data = await invoke(
        `${base}?depth=2`
      );

      root = data.document;
      name = data.name || "";

    } catch (error) {
      if (
        !(error instanceof TooLarge) &&
        error.name !== "AbortError"
      ) {
        throw error;
      }

      const data = await invoke(
        `${base}?depth=1`
      );

      root = data.document;
      name = data.name || "";
    }

    if (!root) {
      throw new Error(
        "Figma khong tra ve DOCUMENT."
      );
    }

    scan(root);

    // Chi mo them toi da 3 request/lượt.

    while (
      !hasEnough() &&
      pending.length &&
      requests < MAX_REQUESTS &&
      Date.now() - started < MAX_MS
    ) {
      pending.sort(
        (a, b) =>
          Number(
            norm(b.path.join(" "))
              .includes(words[0])
          ) -
          Number(
            norm(a.path.join(" "))
              .includes(words[0])
          )
      );

      const task = pending.shift();

      try {
        const url =
          `${base}/nodes?ids=` +
          encodeURIComponent(task.id) +
          "&depth=1";

        const data = await invoke(url);

        const node =
          data.nodes?.[task.id]?.document;

        if (!node) {
          skipped.push(task.id);
          continue;
        }

        for (const child of node.children || []) {
          scan(child, task.path, task.page);
        }

      } catch (error) {
        if (error instanceof RateLimited) {
          throw error;
        }

        if (
          error instanceof TooLarge ||
          error.name === "AbortError"
        ) {
          skipped.push(task.id);
          continue;
        }

        throw error;
      }
    }

    reason = hasEnough()
      ? "found_candidates"
      : pending.length
        ? "request_limit_or_time"
        : "searched_available_tree";

    const complete =
      reason === "searched_available_tree" &&
      !skipped.length;

    found.sort(
      (a, b) =>
        a.page.localeCompare(b.page) ||
        (a.x ?? -1e10) - (b.x ?? -1e10)
    );

    return {
      source: "figma_rest_api",
      status: "ok",

      fileKey,
      fileName: name,
      query,

      matches: found.slice(0, max),

      totalMatchesInScannedArea: found.length,
      requests,
      cacheHits,
      scannedNodes: scanned.size,

      reason,
      complete,

      remainingBranches: pending.length,
      skippedBranches: skipped.slice(0, 10),

      note: complete
        ? "Da quet het cac nhanh kha dung."
        : "Ket qua MOT PHAN. " +
          "Neu thieu layer, chon Frame trong Figma " +
          "va Copy link to selection. " +
          "Khong ket luan layer khong ton tai."
    };

  } catch (error) {
    if (error instanceof RateLimited) {
      return limitedResult(error);
    }

    throw error;
  }
}
