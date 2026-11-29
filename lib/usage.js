// Đếm token từ trường usage trong phản hồi của nhà cung cấp, và tính chi phí theo bảng giá.
// Biến môi trường:
//   PRICE_JSON  bảng giá theo model, USD. Ba cách tính:
//               - theo TOKEN: {"claude-sonnet-5-5":{"in":3,"out":15,"cr":0.3,"cw":3.75}}
//                 (USD / 1 triệu token; in = input thường, cr = đọc cache, cw = ghi cache, out = output)
//               - theo REQUEST (ảnh...): {"image-model":{"req":0.04}} (USD / 1 ảnh hoặc lượt gọi)
//               - theo GIÂY (video): {"veo-model":{"sec":0.05}} (USD / 1 giây video; không biết số giây thì chi phí để trống)
//               Khoá "*" là mặc định cho model không có trong bảng.
//   USD_VND     tỷ giá quy đổi, mặc định 25000

export function newSink() {
  let pending = 0, sealed = false, resolveDone;
  const done = new Promise((r) => (resolveDone = r));
  const check = () => { if (sealed && pending === 0) resolveDone(); };
  return {
    items: [],
    open() {
      pending++;
      let closed = false;
      return () => { if (!closed) { closed = true; pending--; check(); } };
    },
    seal() { sealed = true; check(); },
    done,
  };
}

const num = (v) => Number(v) || 0;

// Chuẩn hoá usage. Anthropic: input_tokens KHÔNG gồm cache. OpenAI: prompt_tokens ĐÃ gồm cache.
// OpenAI-format còn đọc cache của DeepSeek (prompt_cache_hit_tokens, đã nằm trong prompt_tokens) và
// usage kiểu ảnh (input_tokens/output_tokens) khi không có prompt_tokens.
export function normUsage(format, u) {
  if (!u) return null;
  if (format === "openai") {
    const d = u.prompt_tokens_details || {};
    const cached = num(d.cached_tokens) || num(u.prompt_cache_hit_tokens);
    const inp = num(u.prompt_tokens != null ? u.prompt_tokens : u.input_tokens);
    const out = num(u.completion_tokens != null ? u.completion_tokens : u.output_tokens);
    // Chuẩn OpenAI: prompt_tokens đã gồm cache. Gateway chuyển từ Claude đôi khi không gồm: cache lớn hơn prompt thì chắc chắn không gồm, không trừ nữa.
    return { in: cached > inp ? inp : Math.max(0, inp - cached), cr: cached, cw: 0, out };
  }
  return {
    in: num(u.input_tokens),
    cr: num(u.cache_read_input_tokens),
    // Ghi cache có thể nằm ở trường phẳng hoặc chỉ ở dạng lồng cache_creation.{ephemeral_5m,ephemeral_1h}_input_tokens
    cw: num(u.cache_creation_input_tokens) || num(u.cache_creation && u.cache_creation.ephemeral_5m_input_tokens) + num(u.cache_creation && u.cache_creation.ephemeral_1h_input_tokens),
    out: num(u.output_tokens),
  };
}

// Ghi một lượt gọi KHÔNG stream. usage rỗng thì đánh dấu nou (không có số đếm) để chi phí theo token để trống thay vì 0 đồng.
// extra: { units: số ảnh/lượt (giá req), sec: số giây video (giá sec) }
export function recordCall(env, format, model, usage, extra = {}) {
  if (!env._sink) return;
  const n = normUsage(format, usage);
  env._sink.items.push({ model, ...(n || { in: 0, cr: 0, cw: 0, out: 0 }), nou: !n, raw: usage || undefined, ...extra });
}

// Áp một dòng SSE vào item (dùng chung cho tapStream và recordSse)
function applyEvent(item, line, format) {
  line = line.trim();
  if (!line.startsWith("data:")) return;
  let j;
  try { j = JSON.parse(line.slice(5).trim()); } catch { return; }
  if (format === "openai") {
    if (j.usage) {
      const u = j.usage, n = normUsage("openai", u);
      if (n.in + n.cr > 0) { item.in = n.in; item.cr = n.cr; }
      if (n.out > 0) item.out = n.out;
      item.nou = false; item.raw = u;
    }
    return;
  }
  // Anthropic: message_start có input; message_delta có số cộng dồn CUỐI CÙNG (output, và input/cache nếu gateway gửi). Số cuối thắng, số 0 không ghi đè.
  const u = j.type === "message_start" ? j.message && j.message.usage : j.type === "message_delta" ? j.usage : null;
  if (!u) return;
  const n = normUsage("anthropic", u);
  if (n.in) item.in = n.in;
  if (n.cr) item.cr = n.cr;
  if (n.cw) item.cw = n.cw;
  if (n.out) item.out = n.out;
  item.nou = false;
  item.raw = Object.assign(item.raw || {}, { [j.type === "message_start" ? "start" : "delta"]: u });   // tách start/delta để thấy gateway có gửi input hai lần không
}

// Bọc luồng SSE. Item được đẩy vào sink NGAY và cập nhật dần, nên khách đóng tab giữa chừng vẫn còn số đếm một phần.
export function tapStream(src, format, env, model) {
  const sink = env._sink;
  if (!sink || !src) return src;
  const close = sink.open();
  const item = { model, in: 0, cr: 0, cw: 0, out: 0, nou: true };
  sink.items.push(item);
  const dec = new TextDecoder();
  let buf = "";
  return src.pipeThrough(new TransformStream({
    transform(chunk, ctrl) {
      ctrl.enqueue(chunk);
      buf += typeof chunk === "string" ? chunk : dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) { applyEvent(item, buf.slice(0, i), format); buf = buf.slice(i + 1); }
    },
    flush() { applyEvent(item, buf, format); close(); },
  }));
}

// Luồng bị loại sớm (model trả "no longer available"...) vẫn đã tốn token ở upstream: đọc usage từ phần đã nhận
export function recordSse(env, format, model, raw) {
  if (!env._sink) return;
  const item = { model, in: 0, cr: 0, cw: 0, out: 0, nou: true };
  for (const line of String(raw || "").split("\n")) applyEvent(item, line, format);
  if (!item.nou) env._sink.items.push(item);
}

export function priceOf(env, model) {
  let table = {};
  try { table = JSON.parse(env.PRICE_JSON || "{}"); } catch {}
  return table[model] || table["*"] || null;
}

// "request" (giá req), "second" (giá sec), "token"; null nếu không có giá
export function billingMode(env, model) {
  const p = priceOf(env, model);
  if (!p) return null;
  return p.req != null ? "request" : p.sec != null ? "second" : "token";
}

// Chi phí VND của một lượt gọi; null nếu chưa có giá hoặc thiếu số đếm để tính
export function costVnd(env, model, t) {
  const p = priceOf(env, model);
  if (!p) return null;
  let usd;
  if (p.req != null) usd = Number(p.req) * (t.units > 0 ? t.units : 1);
  else if (p.sec != null) { if (!(t.sec > 0)) return null; usd = Number(p.sec) * t.sec; }
  else {
    if (t.nou) return null;
    usd = (t.in * (p.in || 0) + t.cr * (p.cr || 0) + t.cw * (p.cw || 0) + t.out * (p.out || 0)) / 1e6;
  }
  return Math.round(usd * (Number(env.USD_VND) || 25000));
}