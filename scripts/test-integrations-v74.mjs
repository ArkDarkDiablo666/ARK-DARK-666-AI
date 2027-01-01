import assert from 'node:assert/strict';
import { langfuseStatus74, observeOperation74, startRequestTrace74 } from '../lib/observability74.js';
import { mcp67, mcpCatalog } from '../ark66-worker/mcp67.js';

const originalFetch = globalThis.fetch;
const encoder = new TextEncoder();
let passed = 0;
const test = async (name, run) => { await run(); passed++; console.log('PASS', name); };
const cfg = () => ({ LANGFUSE_SECRET_KEY: 'fixture-secret-not-a-live-key', LANGFUSE_PROJECT_ID: 'fixture-project', LANGFUSE_ENVIRONMENT: 'test' });
const spans = payload => payload.resourceSpans[0].scopeSpans[0].spans;
const attrs = span => Object.fromEntries(span.attributes.map(item => [item.key, item.value.stringValue ?? item.value.intValue ?? item.value.boolValue]));
const cleanTelemetry = payload => { const text = JSON.stringify(payload); for (const value of ['fixture-secret-not-a-live-key', 'private-user@example.com', 'private-input', 'private-output', 'private-tool-argument']) assert.ok(!text.includes(value), 'Telemetry chứa dữ liệu riêng tư'); };
const tool = (name, readOnly = true) => ({ name, description: 'Tool kiểm thử', inputSchema: { type: 'object', properties: { path: { type: 'string' } }, additionalProperties: false }, annotations: { readOnlyHint: readOnly } });

function mcpFixture({ pages = [[tool('get_me')], [tool('get_file_contents')]], mode = 'json', failCall = false, endless = false, oversized = false, redirect = false, denied = false, resultSize = 0, stallCall = false } = {}) {
  const requests = [];
  globalThis.fetch = async (url, init) => {
    const headers = new Headers(init.headers);
    if (init.method === 'DELETE') { requests.push({ url, method: 'DELETE', headers }); return new Response(null, { status: 204 }); }
    const body = JSON.parse(init.body);
    requests.push({ url, method: body.method, params: body.params, headers });
    const respond = (result, error) => {
      const data = { jsonrpc: '2.0', id: body.id, ...(error ? { error } : { result }) };
      const headers = { 'content-type': mode === 'sse' ? 'text/event-stream' : 'application/json', 'mcp-session-id': 'fixture-session' };
      return new Response(mode === 'sse' ? 'event: message\ndata: ' + JSON.stringify(data) + '\n\n' : JSON.stringify(data), { headers });
    };
    if (denied) return new Response('private-response', { status: 401 });
    if (redirect) return new Response(null, { status: 307, headers: { location: 'https://other.example.com/mcp' } });
    if (body.method === 'server/discover') return respond(null, { code: -32601, message: 'Method not found' });
    if (body.method === 'initialize') return respond({ protocolVersion: '2025-11-25', capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1' } });
    if (body.method === 'notifications/initialized' || body.method === 'notifications/cancelled') return new Response(null, { status: 202 });
    if (body.method === 'tools/list') {
      if (oversized) return new Response(JSON.stringify({ data: 'x'.repeat(270000) }), { headers: { 'content-type': 'application/json' } });
      const cursor = Number(body.params?.cursor || 0);
      return respond({ tools: pages[cursor] || [], ...(endless || cursor + 1 < pages.length ? { nextCursor: String(cursor + 1) } : {}) });
    }
    if (body.method === 'tools/call') {
      if (stallCall) return new Promise((_resolve, reject) => {
        if (init.signal.aborted) reject(init.signal.reason);
        else init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
      });
      if (failCall) return respond({ isError: true, content: [{ type: 'text', text: 'private-upstream-error' }] });
      return respond({ content: [{ type: 'text', text: resultSize ? 'x'.repeat(resultSize) : 'Kết quả kiểm thử' }] });
    }
    throw new Error('Phương thức ngoài fixture: ' + body.method);
  };
  return requests;
}

function mcpEnv(config = { github: { preset: 'github', users: ['owner@example.com'] } }) {
  return { ARK67_MCP_SERVERS: JSON.stringify(config), ARK67_MCP_TOKEN_GITHUB: 'github-fixture-token', DB: { prepare() { return { bind() { return { async run() { return { meta: { changes: 1 } }; } }; } }; } } };
}
const request = (op = 'list', extra = {}) => ({ server: 'github', confirm: true, op, ...extra });
const call = (env, body = request()) => mcp67(env, 'owner@example.com', body);

try {
  await test('Langfuse thiếu cấu hình không phát request và báo chưa xác minh', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls++; throw new Error('Không được gọi mạng'); };
    assert.equal(langfuseStatus74({}).enabled, false);
    assert.equal(langfuseStatus74(cfg()).liveVerified, false);
    assert.equal(langfuseStatus74({ ...cfg(), LANGFUSE_BASE_URL: 'http://localhost' }).state, 'invalid');
    assert.equal(await observeOperation74({}, { name: 'test' }, async () => 42), 42);
    assert.equal(calls, 0);
  });
  await test('Langfuse OTLP v4: thời gian thực, root/child, usage và quyền riêng tư', async () => {
    const sent = [], pending = [];
    globalThis.fetch = async (url, init) => { sent.push({ url, init, payload: JSON.parse(init.body) }); return Response.json({}); };
    const env = { ...cfg(), _user: 'private-user@example.com', _sink: { items: [] } };
    const finish = startRequestTrace74(env, { waitUntil(promise) { pending.push(promise); } }, { task: 'chat' });
    const before = Date.now();
    const result = await observeOperation74(env, { name: 'ai.generate', type: 'generation', model: 'fixture-model', format: 'openai' }, async () => { env._sink.items.push({ in: 10, out: 4, raw: 'private-input' }); return { text: 'private-output' }; });
    assert.equal(result.text, 'private-output');
    await finish(Response.json({ answer: result.text })).text();
    await Promise.all(pending);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, 'https://cloud.langfuse.com/api/public/otel/v1/traces');
    assert.equal(sent[0].init.headers.authorization, 'Bearer fixture-secret-not-a-live-key');
    assert.equal(sent[0].init.headers['langfuse-project-id'], 'fixture-project');
    assert.equal(sent[0].init.headers['x-langfuse-ingestion-version'], '4');
    const items = spans(sent[0].payload), root = items.find(item => !item.parentSpanId), child = items.find(item => item.parentSpanId);
    assert.equal(items.length, 2); assert.equal(child.parentSpanId, root.spanId); assert.equal(child.traceId, root.traceId);
    assert.match(root.traceId, /^[0-9a-f]{32}$/); assert.match(root.spanId, /^[0-9a-f]{16}$/);
    assert.ok(BigInt(root.startTimeUnixNano) <= BigInt(before + 1) * 1000000n);
    assert.ok(BigInt(root.endTimeUnixNano) >= BigInt(root.startTimeUnixNano));
    assert.equal(attrs(child)['gen_ai.usage.input_tokens'], '10');
    cleanTelemetry(sent[0].payload);
  });
  await test('Streaming không đợi exporter và không đổi byte đầu ra', async () => {
    const pending = []; let finishExport, startedExport = false;
    globalThis.fetch = async () => { startedExport = true; return new Promise(resolve => { finishExport = () => resolve(Response.json({})); }); };
    const env = cfg(), finish = startRequestTrace74(env, { waitUntil(p) { pending.push(p); } }, { task: 'chat', stream: true });
    const result = await observeOperation74(env, { name: 'ai.generate', type: 'generation', stream: true }, async () => ({ body: new ReadableStream({ start(controller) { controller.enqueue(encoder.encode('byte đầu\nbyte cuối')); controller.close(); } }) }));
    assert.equal(await finish(new Response(result.body)).text(), 'byte đầu\nbyte cuối');
    await Promise.resolve(); assert.equal(startedExport, true);
    finishExport(); await Promise.all(pending);
  });
  await test('Hủy stream/lỗi provider tạo trạng thái đúng, không gửi nội dung lỗi', async () => {
    const sent = [], pending = [];
    globalThis.fetch = async (_url, init) => { sent.push(JSON.parse(init.body)); return Response.json({}); };
    const env = cfg(), finish = startRequestTrace74(env, { waitUntil(p) { pending.push(p); } }, { task: 'image', stream: true });
    const result = await observeOperation74(env, { name: 'ai.image', type: 'generation' }, async () => ({ body: new ReadableStream({ pull(controller) { controller.enqueue(encoder.encode('private-output')); } }) }));
    const reader = finish(new Response(result.body)).body.getReader(); await reader.read(); await reader.cancel('private-input'); await Promise.all(pending);
    assert.ok(spans(sent[0]).every(item => attrs(item)['ark.cancelled'] === true));
    await assert.rejects(observeOperation74(cfg(), { name: 'mcp.call', type: 'tool' }, async () => { throw new Error('private-tool-argument'); }), /private-tool-argument/);
    assert.equal(spans(sent[1])[0].status.code, 2);
    for (const payload of sent) cleanTelemetry(payload);
  });
  await test('Exporter lỗi không phá tác vụ và HTTP lỗi ghi ERROR', async () => {
    const pending = [], sent = [];
    globalThis.fetch = async (_url, init) => { sent.push(JSON.parse(init.body)); return new Response('private-output', { status: 401 }); };
    const env = cfg(), finish = startRequestTrace74(env, { waitUntil(p) { pending.push(p); } }, { task: 'chat' });
    assert.equal(await finish(new Response('lỗi', { status: 502 })).text(), 'lỗi'); await Promise.all(pending);
    assert.equal(spans(sent[0])[0].status.code, 2);
    assert.equal(await observeOperation74(cfg(), { name: 'work' }, async () => 17), 17);
  });
  await test('SDK thật: discovery/legacy handshake, phân trang và call ở trang sau', async () => {
    const seen = mcpFixture();
    const result = await call(mcpEnv(), request('call', { tool: 'get_file_contents', arguments: { path: 'README.md' } }));
    assert.equal(result.result.content[0].text, 'Kết quả kiểm thử');
    assert.deepEqual(seen.filter(x => x.method === 'tools/list').map(x => x.params?.cursor), [undefined, '1']);
    assert.equal(seen.filter(x => x.method === 'tools/call').length, 1);
    assert.ok(seen.some(x => x.method === 'server/discover')); assert.ok(seen.some(x => x.method === 'initialize')); assert.ok(seen.some(x => x.method === 'DELETE'));
    for (const item of seen) { assert.equal(item.url, 'https://api.githubcopilot.com/mcp/'); assert.equal(item.headers.get('authorization'), 'Bearer github-fixture-token'); assert.equal(item.headers.get('x-mcp-readonly'), 'true'); }
  });
  await test('SDK thật đọc SSE và GitHub preset mặc định chỉ đọc', async () => {
    mcpFixture({ mode: 'sse', pages: [[tool('get_me'), tool('create_issue', false)]] });
    const env = mcpEnv({ github: { preset: 'github', users: ['owner@example.com'], tools: ['get_me', 'create_issue'] } });
    const result = await call(env);
    assert.deepEqual(result.tools.map(x => x.name), ['get_me']); assert.equal(result.nextCursor, null); assert.equal(result.readOnly, true);
    await assert.rejects(call(env, request('call', { tool: 'create_issue' })), error => error.status === 403);
  });
  await test('Quyền owner/tool/confirm và thiếu token chặn trước khi gọi mạng', async () => {
    let count = 0; globalThis.fetch = async () => { count++; throw new Error('Không được gọi mạng'); };
    const env = mcpEnv();
    await assert.rejects(mcp67(env, 'other@example.com', request()), error => error.status === 403);
    await assert.rejects(call(env, request('call', { tool: 'delete_repository' })), error => error.status === 403);
    await assert.rejects(call(env, { ...request(), confirm: false }), error => error.status === 400);
    await assert.rejects(call({ ...env, ARK67_MCP_TOKEN_GITHUB: '' }), error => error.status === 503);
    assert.equal(count, 0); assert.equal(mcpCatalog(env, 'other@example.com').length, 0);
    assert.equal(mcpCatalog(env, 'owner@example.com')[0].liveVerified, false);
    assert.equal(mcpCatalog({ ...env, ARK67_MCP_TOKEN_GITHUB: '' }, 'owner@example.com')[0].configured, false);
  });
  await test('Bearer riêng từng server, không nhận URL/token từ request', async () => {
    const seen = mcpFixture();
    const env = mcpEnv({ alpha: { url: 'https://alpha.example.com/mcp', users: ['owner@example.com'], tools: ['get_me'], secret: 'ARK67_MCP_TOKEN_ALPHA' }, beta: { url: 'https://beta.example.com/mcp', users: ['owner@example.com'], tools: ['get_me'], secret: 'ARK67_MCP_TOKEN_BETA' } });
    env.ARK67_MCP_TOKEN_ALPHA = 'alpha-fixture'; env.ARK67_MCP_TOKEN_BETA = 'beta-fixture';
    await call(env, { ...request(), server: 'alpha', url: 'https://bad.example.com', token: 'request-token' });
    await call(env, { ...request(), server: 'beta' });
    for (const item of seen) assert.equal(item.headers.get('authorization'), item.url.includes('alpha.') ? 'Bearer alpha-fixture' : 'Bearer beta-fixture');
    assert.ok(seen.every(item => !item.url.includes('bad.example')));
    assert.deepEqual(mcpCatalog(mcpEnv({ github: { preset: 'github', url: 'https://bad.example.com', users: ['owner@example.com'] } }), 'owner@example.com'), []);
  });
  await test('MCP lỗi tool không retry hoặc lộ lỗi upstream', async () => {
    const seen = mcpFixture({ failCall: true });
    await assert.rejects(call(mcpEnv(), request('call', { tool: 'get_me' })), error => error.status === 502 && !error.message.includes('private-upstream'));
    assert.equal(seen.filter(x => x.method === 'tools/call').length, 1);
  });
  await test('MCP chặn redirect/401 và nội dung vượt giới hạn', async () => {
    for (const options of [{ redirect: true }, { denied: true }, { oversized: true }]) {
      const seen = mcpFixture(options);
      await assert.rejects(call(mcpEnv()), error => [413, 502].includes(error.status) && !error.message.includes('private-response'));
      assert.ok(seen.every(x => x.url === 'https://api.githubcopilot.com/mcp/'));
    }
    const seen = mcpFixture({ resultSize: 135000 });
    await assert.rejects(call(mcpEnv(), request('call', { tool: 'get_me' })), error => error.status === 413);
    assert.equal(seen.filter(x => x.method === 'tools/call').length, 1);
  });
  await test('MCP pagination vô hạn bị chặn tối đa 8 trang', async () => {
    const seen = mcpFixture({ endless: true });
    await assert.rejects(call(mcpEnv()), error => error.status === 502);
    assert.ok(seen.filter(x => x.method === 'tools/list').length <= 8);
  });
  await test('MCP deadline hủy fetch bị treo và không gọi lại tool', async () => {
    const originalTimer = globalThis.setTimeout;
    globalThis.setTimeout = (fn, ms, ...args) => originalTimer(fn, ms === 20000 ? 20 : ms === 30000 ? 200 : ms, ...args);
    try {
      const seen = mcpFixture({ stallCall: true });
      await assert.rejects(call(mcpEnv(), request('call', { tool: 'get_me' })), error => error.status === 504);
      assert.equal(seen.filter(x => x.method === 'tools/call').length, 1);
    } finally { globalThis.setTimeout = originalTimer; }
  });
  console.log(`\n${passed} kiểm tra integrations V74 đạt; không dùng khóa hoặc endpoint thật.`);
} finally { globalThis.fetch = originalFetch; }
