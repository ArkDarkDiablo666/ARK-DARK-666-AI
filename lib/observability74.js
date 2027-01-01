// OTLP/HTTP JSON của Langfuse v4; không thu prompt, câu trả lời, đối số tool hoặc danh tính.
const EXPORT_TIMEOUT_MS = 3000;
const MAX_SPANS = 64;
const MAX_REPLY_BYTES = 8192;
const TASKS = new Set(['chat','image','code','ui','review','research','summarize','route','site-intent','site-plan','site-build','studio-analyze','studio-build','video','video-plan','video-poll','frame-note','work','agent','mcp','browser','sandbox']);
const token = (v, n = 160) => typeof v === 'string' && new RegExp('^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,' + (n - 1) + '}$').test(v) ? v : '';
const taskName = (v) => TASKS.has(v) ? v : 'other';
const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x.toString(16).padStart(2, '0')).join('');
const nano = (ms) => String(BigInt(ms) * 1000000n);

function config(env) {
  const missing = ['LANGFUSE_SECRET_KEY', 'LANGFUSE_PROJECT_ID'].filter(k => !String(env[k] || '').trim());
  if (env.LANGFUSE_ENABLED === '0') return { state: 'disabled', missing };
  if (missing.length) return { state: 'missing', missing };
  let url;
  try {
    url = new URL(env.LANGFUSE_BASE_URL || 'https://cloud.langfuse.com');
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || !url.hostname.includes('.') || /^(?:\d|\[)|\.(?:local|internal|localhost|lan|test|invalid)$/i.test(url.hostname)) throw new Error();
    url.pathname = url.pathname.replace(/\/$/, '') + '/api/public/otel/v1/traces';
  } catch { return { state: 'invalid', missing }; }
  if (String(env.LANGFUSE_PROJECT_ID).length > 200 || /[\r\n]/.test(String(env.LANGFUSE_PROJECT_ID)) || String(env.LANGFUSE_SECRET_KEY).length > 2000 || /[\r\n]/.test(String(env.LANGFUSE_SECRET_KEY))) return { state: 'invalid', missing };
  return { state: 'configured', missing, url: url.href, secret: String(env.LANGFUSE_SECRET_KEY), project: String(env.LANGFUSE_PROJECT_ID), environment: token(env.LANGFUSE_ENVIRONMENT || 'production', 60) || 'production' };
}

export function langfuseStatus74(env) {
  const c = config(env);
  return {
    configured: c.state === 'configured', enabled: c.state === 'configured', state: c.state,
    missing: c.missing, transport: 'otlp-http-json', liveVerified: false,
    message: ({ disabled: 'Langfuse đang tắt.', missing: 'Chưa đủ cấu hình Langfuse.', invalid: 'Cấu hình Langfuse không hợp lệ.', configured: 'Đã có cấu hình Langfuse; chưa kiểm tra kết nối thực tế.' })[c.state]
  };
}

function attribute(key, value) {
  return { key, value: typeof value === 'boolean' ? { boolValue: value } : typeof value === 'number' ? { intValue: String(Math.round(value)) } : { stringValue: String(value) } };
}

async function exportSpans(c, spans) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXPORT_TIMEOUT_MS);
  try {
    const response = await fetch(c.url, {
      method: 'POST', redirect: 'manual', signal: controller.signal,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.secret, 'langfuse-project-id': c.project, 'x-langfuse-ingestion-version': '4' },
      body: JSON.stringify({ resourceSpans: [{ resource: { attributes: [attribute('service.name', 'ark-ai'), attribute('deployment.environment.name', c.environment)] }, scopeSpans: [{ scope: { name: 'ark-ai.observability', version: '74' }, spans }] }] })
    });
    if (!response.ok) { await response.body?.cancel().catch(() => {}); return { ok: false, status: response.status }; }
    // OTLP có thể trả HTTP 200 kèm partialSuccess; không gán nhãn đã nhận nếu có span bị từ chối.
    let data = '', bytes = 0;
    const reader = response.body?.getReader(), decoder = new TextDecoder();
    if (reader) {
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          bytes += part.value.byteLength;
          if (bytes > MAX_REPLY_BYTES) { await reader.cancel(); return { ok: false, status: 502 }; }
          data += decoder.decode(part.value, { stream: true });
        }
        data += decoder.decode();
      } finally { reader.releaseLock(); }
    }
    if (data) {
      let result;
      try { result = JSON.parse(data); } catch { return { ok: false, status: 502 }; }
      if (Number(result?.partialSuccess?.rejectedSpans || 0) > 0) return { ok: false, status: 422 };
    }
    return { ok: true, status: response.status };
  } catch { return { ok: false, status: 0 }; }
  finally { clearTimeout(timer); }
}

function session(env, name, task) {
  const c = config(env);
  if (c.state !== 'configured') return null;
  let complete;
  const result = new Promise(resolve => { complete = resolve; }).then(spans => exportSpans(c, spans));
  // Đăng ký từ đầu để Worker giữ lượt xuất nền sống tới lúc stream kết thúc.
  const keepAlive = typeof env._arkWaitUntil74 === 'function';
  if (keepAlive) env._arkWaitUntil74(result.then(() => {}).catch(() => {}));
  return { id: hex(16), root: '', name: token(name) || 'ark.operation', task: taskName(task), environment: c.environment, count: 0, active: 0, ended: false, spans: [], complete, result, keepAlive };
}

function usageAttributes(items) {
  const sum = { input: 0, output: 0, cache_read: 0, cache_write: 0, images: 0 };
  for (const item of items || []) {
    for (const [field, key] of [['in','input'],['out','output'],['cr','cache_read'],['cw','cache_write'],['units','images']]) {
      const n = Number(item?.[field]);
      if (Number.isFinite(n) && n > 0) sum[key] += n;
    }
  }
  return Object.entries(sum).filter(([, n]) => n > 0).map(([key, value]) => attribute(key === 'images' ? 'ark.images.count' : 'gen_ai.usage.' + key + '_tokens', value));
}

function begin(env, meta) {
  let trace = env._arkTrace74;
  if (!trace) trace = session(env, meta.name || 'ark.operation', meta.task);
  if (!trace || trace.count >= MAX_SPANS || trace.ended && !trace.active) return null;
  trace.count++; trace.active++;
  const start = Date.now(), id = hex(8), root = !trace.root;
  if (root) trace.root = id;
  const base = [attribute('langfuse.trace.name', trace.name), attribute('langfuse.environment', trace.environment), attribute('ark.task', trace.task), attribute('langfuse.observation.type', ['generation','tool'].includes(meta.type) ? meta.type : 'span')];
  for (const [key, value] of [['gen_ai.request.model', meta.model], ['ark.model.format', meta.format], ['ark.tool.server', meta.server], ['ark.tool.name', meta.tool]]) if (token(value)) base.push(attribute(key, value));
  if (typeof meta.stream === 'boolean') base.push(attribute('ark.stream', meta.stream));
  if (Number.isInteger(meta.attempt) && meta.attempt >= 0) base.push(attribute('ark.attempt', meta.attempt));
  let ended = false, firstByte;
  return {
    trace,
    firstByte() { if (firstByte == null) firstByte = Date.now() - start; },
    finish({ failed = false, cancelled = false, status = 0, usage = [] } = {}) {
      if (ended) return trace.keepAlive ? Promise.resolve() : trace.result;
      ended = true;
      const attributes = [...base, ...usageAttributes(usage), attribute('langfuse.observation.level', failed ? 'ERROR' : cancelled ? 'WARNING' : 'DEFAULT')];
      if (Number.isInteger(status) && status >= 100 && status <= 599) attributes.push(attribute('http.response.status_code', status));
      if (failed || cancelled) attributes.push(attribute('langfuse.observation.status_message', cancelled ? 'Đã hủy thao tác' : 'Thao tác không thành công'));
      if (cancelled) attributes.push(attribute('ark.cancelled', true));
      if (firstByte != null) attributes.push(attribute('ark.response_first_byte_ms', firstByte));
      trace.spans.push({ traceId: trace.id, spanId: id, ...(root ? {} : { parentSpanId: trace.root }), name: token(meta.name) || 'ark.operation', kind: 1, startTimeUnixNano: nano(start), endTimeUnixNano: nano(Math.max(start, Date.now())), attributes, status: { code: failed ? 2 : 1 } });
      trace.active--;
      if (root) trace.ended = true;
      if (trace.ended && trace.active === 0) trace.complete(trace.spans);
      return trace.keepAlive || !root ? Promise.resolve() : trace.result;
    }
  };
}

function streamBody(body, span, finishMeta) {
  const reader = body.getReader();
  return new ReadableStream({
    async pull(controller) {
      try {
        const part = await reader.read();
        if (part.done) { controller.close(); reader.releaseLock(); void span.finish(finishMeta()).catch(() => {}); }
        else { span.firstByte(); controller.enqueue(part.value); }
      } catch (error) {
        controller.error(error);
        void span.finish({ ...finishMeta(), failed: true }).catch(() => {});
        try { reader.releaseLock(); } catch {}
      }
    },
    async cancel(reason) {
      try { await reader.cancel(reason); }
      finally { void span.finish({ ...finishMeta(), cancelled: true }).catch(() => {}); try { reader.releaseLock(); } catch {} }
    }
  }, { highWaterMark: 0 });
}

export function startRequestTrace74(env, ctx, meta = {}) {
  if (typeof ctx?.waitUntil === 'function') env._arkWaitUntil74 = ctx.waitUntil.bind(ctx);
  const root = begin(env, { name: 'ark.generate', task: taskName(meta.task), stream: !!meta.stream });
  if (!root) return response => response;
  env._arkTrace74 = root.trace;
  return response => {
    const detail = () => ({ status: response.status, failed: response.status >= 400 });
    if (response.body) return new Response(streamBody(response.body, root, detail), { status: response.status, statusText: response.statusText, headers: response.headers });
    void root.finish(detail()).catch(() => {});
    return response;
  };
}

// Gói kết quả/luồng gốc; không tee, không đọc trước và không chờ exporter trên đường streaming.
export async function observeOperation74(env, meta, operation) {
  const span = begin(env, meta);
  if (!span) return operation();
  const before = env._sink?.items?.length || 0;
  const finishMeta = result => ({ status: Number(result?.status) || 0, failed: !!(result?.error || result?.isError || result?.authError || result?.unknownJob || meta.nullIsError && result == null), usage: (env._sink?.items || []).slice(before) });
  try {
    const result = await operation();
    if (result?.body && typeof result.body.getReader === 'function') return { ...result, body: streamBody(result.body, span, () => finishMeta(result)) };
    await span.finish(finishMeta(result));
    return result;
  } catch (error) {
    await span.finish({ failed: true, cancelled: error?.name === 'AbortError', status: Number(error?.status) || 0 });
    throw error;
  }
}
