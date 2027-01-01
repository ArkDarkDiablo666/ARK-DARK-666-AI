import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { CfWorkerJsonSchemaValidator } from '@modelcontextprotocol/client/validators/cf-worker';
import { Bad, fail } from './core.js';

const OPERATION_TIMEOUT_MS = 30000;
const REQUEST_TIMEOUT_MS = 20000;
const CLEANUP_TIMEOUT_MS = 2500;
const MAX_RESPONSE_BYTES = 262144;
const MAX_TOTAL_BYTES = 1048576;
const MAX_RESULT_BYTES = 131072;
const MAX_LIST_PAGES = 8;
const encoder = new TextEncoder();

function linkedSignal(signals, timeout) {
  const controller = new AbortController(), listeners = [];
  for (const signal of signals.filter(Boolean)) {
    const abort = () => controller.abort(signal.reason);
    if (signal.aborted) abort();
    else { signal.addEventListener('abort', abort, { once: true }); listeners.push([signal, abort]); }
  }
  const timer = setTimeout(() => controller.abort(new DOMException('Đã hết thời gian chờ MCP.', 'TimeoutError')), timeout);
  return { signal: controller.signal, clear() { clearTimeout(timer); for (const [signal, fn] of listeners) signal.removeEventListener('abort', fn); } };
}

// Mọi request do SDK gửi vẫn qua cùng điểm chặn URL, deadline và dung lượng.
function boundedFetch(endpoint, state) {
  return async (input, init = {}) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (url.href !== endpoint) fail('MCP không được chuyển hướng sang địa chỉ khác.', 502);
    const method = String(init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    // Một lần gọi là một phiên ngắn; không mở kênh thông báo nền hoặc tự nối lại tool.
    if (method === 'GET') return new Response(null, { status: 405, headers: { allow: 'POST, DELETE' } });
    if (!['POST', 'DELETE'].includes(method)) fail('Phương thức kết nối MCP không được hỗ trợ.', 502);
    if (init.body && (typeof init.body !== 'string' || encoder.encode(init.body).length > 32768)) fail('Yêu cầu MCP vượt giới hạn.', 413);
    const deadline = linkedSignal([init.signal, method === 'DELETE' ? null : state.signal], method === 'DELETE' ? CLEANUP_TIMEOUT_MS : REQUEST_TIMEOUT_MS);
    let response;
    try {
      response = await fetch(url.href, { ...init, redirect: 'manual', credentials: 'omit', signal: deadline.signal });
      if (response.status >= 300 && response.status < 400) { await response.body?.cancel().catch(() => {}); fail('MCP yêu cầu chuyển hướng; hãy kiểm tra URL cấu hình.', 502); }
      if (response.status === 401 || response.status === 403) { await response.body?.cancel().catch(() => {}); fail('MCP từ chối quyền truy cập. Hãy kiểm tra token và quyền của tài khoản.', 502); }
      const declared = Number(response.headers.get('content-length') || 0);
      if (declared > MAX_RESPONSE_BYTES) { await response.body?.cancel().catch(() => {}); fail('Phản hồi MCP vượt giới hạn dung lượng.', 413); }
      if (!response.body) { deadline.clear(); return response; }
    } catch (error) { if (error instanceof Bad) state.failure = error; if (deadline.signal.aborted) state.timedOut = true; deadline.clear(); throw error; }
    const reader = response.body.getReader();
    let received = 0, closed = false;
    const cleanup = () => { if (!closed) { closed = true; deadline.clear(); try { reader.releaseLock(); } catch {} } };
    const body = new ReadableStream({
      async pull(controller) {
        try {
          const part = await reader.read();
          if (part.done) { cleanup(); controller.close(); return; }
          received += part.value.byteLength; state.total += part.value.byteLength;
          if (received > MAX_RESPONSE_BYTES || state.total > MAX_TOTAL_BYTES) {
            state.limitReached = true;
            await reader.cancel().catch(() => {});
            fail('Phản hồi MCP vượt giới hạn dung lượng.', 413);
          }
          controller.enqueue(part.value);
        } catch (error) { if (error instanceof Bad) state.failure = error; if (deadline.signal.aborted) state.timedOut = true; cleanup(); controller.error(error); }
      },
      async cancel(reason) { try { await reader.cancel(reason); } finally { cleanup(); } }
    }, { highWaterMark: 0 });
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  };
}

function visibleTools(tools, config) {
  return tools.filter(tool => config.tools.includes(tool.name) && (!config.readOnly || tool.annotations?.readOnlyHint === true));
}

export async function runMcp74(config, request, token) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Đã hết thời gian chờ MCP.', 'TimeoutError')), OPERATION_TIMEOUT_MS);
  const state = { signal: controller.signal, total: 0, limitReached: false };
  const headers = {};
  if (token) headers.authorization = 'Bearer ' + token;
  if (config.preset === 'github') {
    if (config.readOnly) headers['X-MCP-Readonly'] = 'true';
    headers['X-MCP-Toolsets'] = config.toolsets.join(',');
  }
  const transport = new StreamableHTTPClientTransport(new URL(config.url), {
    requestInit: { headers, redirect: 'manual' }, redirectPolicy: 'follow', fetch: boundedFetch(config.url, state),
    reconnectionOptions: { maxRetries: 0, initialReconnectionDelay: 1000, maxReconnectionDelay: 1000, reconnectionDelayGrowFactor: 1 },
    onInsufficientScope: 'throw', maxStepUpRetries: 0
  });
  const client = new Client({ name: 'ARK AI', version: '74' }, {
    capabilities: {}, listMaxPages: MAX_LIST_PAGES,
    jsonSchemaValidator: new CfWorkerJsonSchemaValidator(),
    versionNegotiation: { mode: 'auto', probe: { timeoutMs: REQUEST_TIMEOUT_MS, maxRetries: 0 } },
    inputRequired: { autoFulfill: false, maxRounds: 0 }
  });
  const options = { timeout: REQUEST_TIMEOUT_MS, maxTotalTimeout: OPERATION_TIMEOUT_MS, resetTimeoutOnProgress: false, signal: controller.signal };
  try {
    await client.connect(transport, options);
    // SDK v2 duyệt toàn bộ trang; listMaxPages chặn cursor lặp/vô hạn.
    const listing = await client.listTools(undefined, options);
    const tools = visibleTools(listing.tools || [], config);
    if (request.op === 'list') {
      const result = { tools: tools.map(tool => ({ name: tool.name, description: String(tool.description || '').slice(0, 600), inputSchema: tool.inputSchema, readOnly: tool.annotations?.readOnlyHint === true })), nextCursor: null, readOnly: config.readOnly, adapter: 'mcp-sdk-2.6.0' };
      if (encoder.encode(JSON.stringify(result)).length > MAX_RESULT_BYTES) fail('Danh sách tool MCP vượt giới hạn dung lượng.', 413);
      return result;
    }
    if (!tools.some(tool => tool.name === request.tool)) fail(config.readOnly ? 'Tool không có trong allowlist chỉ đọc của phiên MCP.' : 'Tool không có trong danh sách được cấp quyền.', 403);
    // Không retry tools/call: phía server có thể đã thực thi trước khi mất kết nối.
    const result = await client.callTool({ name: request.tool, arguments: request.arguments || {} }, options);
    if (result?.isError) fail('MCP tool báo lỗi; tác vụ không được tự chạy lại.', 502);
    if (encoder.encode(JSON.stringify(result)).length > MAX_RESULT_BYTES) fail('Kết quả MCP vượt giới hạn dung lượng.', 413);
    return { result, readOnly: config.readOnly, adapter: 'mcp-sdk-2.6.0' };
  } catch (error) {
    if (error instanceof Bad) throw error;
    if (state.failure) throw state.failure;
    if (state.limitReached) fail('Phản hồi MCP vượt giới hạn dung lượng.', 413);
    if (state.timedOut || controller.signal.aborted || /timeout|timed out/i.test(String(error?.name) + ' ' + String(error?.code))) fail('MCP đã hết thời gian chờ. Không tự chạy lại tool để tránh thao tác trùng.', 504);
    fail('Không hoàn tất kết nối MCP. Hãy kiểm tra URL, token, quyền tool và phiên bản server; tool không được tự chạy lại.', 502);
  } finally {
    clearTimeout(timer);
    // DELETE dùng deadline riêng, kể cả khi lượt gọi chính đã bị hủy.
    await transport.terminateSession().catch(() => {});
    await client.close().catch(() => {});
  }
}
