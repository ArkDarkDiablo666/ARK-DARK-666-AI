import {isCircuitOpen102,recordModel102} from '../model-health-v102.js';
import {reserveCall,exhausted,modelAllowed} from "../agent-profile-v91.js";
import { observeOperation74 } from "../observability74.js";
import { attachTaskSkills, ensureTaskSkills93 } from "./auto-task-skills-v61.js";
// Gọi nhà cung cấp AI (Anthropic/OpenAI-format): một lượt, thử lại, đổi model, stream.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

import { recordSse, tapStream, recordCall } from "../usage.js";
import { BAD_MODEL_RE, isBadModelText, harnessFor, baseOf, stripThink, formatFor, allModels, makeThinkFilter } from "./models.js";
import { toContent } from "./common.js";
import { cleanParams } from "./agents.js";

function sseDelta(line, format) {
  line = line.trim();
  if (!line.startsWith("data:")) return "";
  const s = line.slice(5).trim();
  if (!s || s === "[DONE]") return "";
  let j; try { j = JSON.parse(s); } catch { return ""; }
  if (format === "openai") { const c = (j.choices || [])[0]; return (c && c.delta && c.delta.content) || ""; }
  return j.type === "content_block_delta" && j.delta && j.delta.type === "text_delta" ? j.delta.text || "" : "";
}

// Đọc trước phần đầu của luồng SSE để biết model có trả lời thật không; ổn thì phát lại phần đã đọc rồi nối tiếp luồng gốc.
async function peekStream(body, format) {
  const reader = body.getReader(), dec = new TextDecoder();
  const chunks = []; let buf = "", text = "", raw = "", done = false;
  while (!done) {
    const r = await reader.read();
    if (r.done) { done = true; break; }
    chunks.push(r.value);
    const piece = dec.decode(r.value, { stream: true });
    raw += piece; buf += piece;
    let k;
    while ((k = buf.indexOf("\n")) >= 0) { text += sseDelta(buf.slice(0, k), format); buf = buf.slice(k + 1); }
    if (text.length >= 400 || (text.length >= 80 && !BAD_MODEL_RE.test(text))) break;
  }
  if (done && isBadModelText(text)) return { bad: true, text, raw };
  const rest = new ReadableStream({
    start(ctrl) { for (const c of chunks) ctrl.enqueue(c); },
    async pull(ctrl) { const r = await reader.read(); if (r.done) ctrl.close(); else ctrl.enqueue(r.value); },
    cancel() { try { reader.cancel(); } catch {} },
  });
  return { bad: false, body: rest };
}

async function callOnce(env, format, { system, user, maxTokens, files, history, stream }) {
  // max_tokens chỉ là trần đầu ra, mỗi model có trần riêng (thường 32k đến 128k). Đặt 1.000.000 thì gateway/API hoặc từ chối, hoặc
  // giữ chỗ hạn mức theo con số đó rồi báo quá tải. Nên luôn kẹp về trần hợp lý (đổi bằng MAX_OUTPUT_CAP) rồi tự hạ tiếp nếu bị từ chối.
  const model = env.CLAUDE_MODEL || "claude-sonnet-5-5";
  const hs = harnessFor(model, env);   // harness theo họ model
  const hsCap = typeof hs.cap === "function" ? hs.cap(model) : hs.cap;
  maxTokens = Math.max(256, Math.min(Number(maxTokens) || 4000, Number(env.MAX_OUTPUT_CAP) || 100000000, hsCap || Infinity));   // mặc định coi như không trần; tự đặt MAX_OUTPUT_CAP nếu muốn giới hạn lại
  // Tham số suy luận của agent (temperature, top_p, top_k, thinking_budget, reasoning_effort, penalties, seed, stop, max_tokens) áp cho MỌI tác vụ,
  // theo đúng định dạng API của model đang gọi (kể cả khi tự đổi sang model dự phòng). Lệnh phụ (QA, tóm tắt, nghiên cứu) tắt bằng AGENT_PARAMS: "".
  const P = cleanParams(env.AGENT_PARAMS);
  if (P.max_tokens) maxTokens = Math.max(256, Math.min(maxTokens, P.max_tokens));   // ở đây max_tokens chỉ là trần, không nâng ngân sách của tác vụ
  if (!hs.vision) files = (files || []).filter((f) => f.kind !== "image");
  if (hs.addon) system = Array.isArray(system) ? [...system, { text: hs.addon }] : String(system || "") + "\n\n" + hs.addon;
  const base = baseOf(env);
  const openai = format === "openai";
  const official = base.includes("api.anthropic.com");
  // system có thể là chuỗi hoặc mảng [{text, cache}]; cache=true đánh dấu điểm dừng prompt caching (Anthropic)
  const sysBlocks = (Array.isArray(system) ? system : [{ text: String(system) }]).filter((b) => b && b.text);
  const sysText = sysBlocks.map((b) => b.text).join("\n\n");
  const useCache = !openai && (env.PROMPT_CACHE === "1" || (env.PROMPT_CACHE !== "0" && official));

  const headers = { "content-type": "application/json" };
  let url, payload;
  if (openai) {
    url = `${base}/chat/completions`;
    headers.authorization = `Bearer ${env.ANTHROPIC_API_KEY}`;
    payload = {
      model,
      [/^(gpt-5|o\d)/i.test(model) ? "max_completion_tokens" : "max_tokens"]: maxTokens,
      messages: [{ role: "system", content: sysText }, ...history, { role: "user", content: toContent(user, files, true) }],
    };
  } else {
    url = `${base}/messages`;
    headers["x-api-key"] = env.ANTHROPIC_API_KEY;
    headers["anthropic-version"] = "2023-06-01";
    if (!official) headers.authorization = `Bearer ${env.ANTHROPIC_API_KEY}`; // nhiều gateway chỉ đọc Bearer
    const eph = { type: "ephemeral" };
    let hist = history;
    if (useCache && history.length && history[history.length - 1].content) {   // điểm dừng thứ 2: hết phần lịch sử, trước câu hỏi mới
      const last = history[history.length - 1];
      hist = [...history.slice(0, -1), { role: last.role, content: [{ type: "text", text: last.content, cache_control: eph }] }];
    }
    payload = {
      model, max_tokens: maxTokens,
      system: useCache ? sysBlocks.map((b) => ({ type: "text", text: b.text, ...(b.cache ? { cache_control: eph } : {}) })) : sysText,
      messages: [...hist, { role: "user", content: toContent(user, files, false) }],
    };
  }

  if (openai) {
    if (/^(gpt-5|o\d)/i.test(model)) { if (P.reasoning_effort) payload.reasoning_effort = P.reasoning_effort; }
    else for (const k of ["temperature", "top_p", "presence_penalty", "frequency_penalty"]) if (P[k] != null) payload[k] = P[k];
    if (P.seed != null) payload.seed = P.seed;
    if (P.stop) payload.stop = P.stop;
  } else {
    const budget = P.thinking_budget ? Math.min(P.thinking_budget, maxTokens - 1024) : 0;
    if (budget >= 1024) payload.thinking = { type: "enabled", budget_tokens: budget };   // extended thinking: Anthropic không cho đặt temperature/top_p/top_k cùng lúc
    else {
      if (P.temperature != null) payload.temperature = Math.min(1, P.temperature);
      if (P.top_p != null) payload.top_p = P.top_p;
      if (P.top_k != null) payload.top_k = P.top_k;
    }
    if (P.stop) payload.stop_sequences = P.stop;
  }
  if (stream) payload.stream = true;
  if (stream && openai) payload.stream_options = { include_usage: true };   // không có thì gateway không gửi usage trong SSE
  let resp;
  const tkKey = "max_completion_tokens" in payload ? "max_completion_tokens" : "max_tokens";
  for (let attempt = 0; attempt < 4; attempt++) {
    reserveCall(env,model);
    try {
      resp = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload), signal:env._ark92Signal });
    } catch (e) {
      if(env._ark92Signal?.aborted||e?.name==="AbortError")return {status:499,error:"Đã hủy yêu cầu.",authError:true};
      return { error: `Không kết nối được tới ${base}: ${e.message}` };
    }
    if (resp.ok || (resp.status !== 400 && resp.status !== 422)) break;
    // Bị từ chối vì max_tokens vượt trần của model: đọc con số trần trong thông báo, không có thì giảm một nửa, rồi gọi lại
    const t = await resp.clone().text().catch(() => "");
    if (payload.stream_options && /stream_options|include_usage|unknown (field|parameter)|unrecognized|additional properties/i.test(t)) { delete payload.stream_options; continue; }   // gateway không nhận: bỏ rồi gọi lại
    if (!/max_tokens|max_completion_tokens|maximum[^.]{0,60}tokens|output tokens|too large|exceed/i.test(t)) break;
    const cur = payload[tkKey];
    const nums = [...t.matchAll(/\d[\d,]{3,}/g)].map((m) => Number(m[0].replace(/,/g, ""))).filter((n) => n >= 1000 && n < cur).sort((a, b) => b - a);
    const next = nums[0] || Math.floor(cur / 2);
    if (next < 1000 || next >= cur) break;
    payload[tkKey] = next;
  }
  if (!resp.ok) return { status: resp.status, error: `HTTP ${resp.status} từ ${new URL(url).host} (model ${model}, định dạng ${format}): ${(await resp.text()).slice(0, 500)}` };

  // Streaming: gateway trả về SSE thì chuyển tiếp luồng; nếu gateway bỏ qua stream và trả JSON thường thì rơi xuống nhánh bên dưới
  if (stream && resp.body && (resp.headers.get("content-type") || "").includes("text/event-stream")) {
    const pk = await peekStream(resp.body, format);
    if (pk.bad) { recordSse(env, format, model, pk.raw); return { status: 410, error: `Model ${model} không trả lời được (ngừng phục vụ hoặc trả rỗng): ${pk.text.slice(0, 200) || "(rỗng)"}` }; }
    return { body: tapStream(pk.body, format, env, model), format };
  }
  const badModel = (t) => ({ status: 410, error: `Model ${model} không trả lời được (ngừng phục vụ hoặc trả rỗng): ${String(t || "").slice(0, 200) || "(rỗng)"}` });

  const data = await resp.json();
  recordCall(env, format, model, data.usage);
  if (openai) {
    const choice = (data.choices || [])[0] || {};
    const t = hs.think ? stripThink(choice.message?.content || "") : choice.message?.content || "";
    if (isBadModelText(t)) return badModel(t);
    return { text: t, truncated: choice.finish_reason === "length", format };
  }
  const rawText = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  const text = hs.think ? stripThink(rawText) : rawText;
  if (isBadModelText(text)) return badModel(text);
  return { text, truncated: data.stop_reason === "max_tokens", format };
}

// Gọi theo định dạng của model; nếu gateway từ chối định dạng đó (400/404/405/415/422) thì tự thử định dạng còn lại.
async function callClaude0(env, { system, user, maxTokens, files, history = [], stream = false }) {
  const args = { system, user, maxTokens, files, history, stream };
  const model = env.CLAUDE_MODEL || "claude-sonnet-5-5";
  const first = env.MODEL_FORMAT || formatFor(model, env);
  const r = await callOnce(env, first, args);
  if (r.error && [400, 404, 405, 415, 422].includes(r.status)) {
    const alt = first === "openai" ? "anthropic" : "openai";
    const r2 = await callOnce(env, alt, args);
    if (!r2.error) return r2;
    r.error += ` | Thử định dạng ${alt} cũng lỗi: ${r2.error.slice(0, 200)}`;
  }
  if (r.error && /does not support route|not support.*(chat|messages)|only supports/i.test(r.error)) {
    r.error = `Model ${model} không dùng được cho chat (có thể là model tạo ảnh/video/âm thanh). Chi tiết: ${r.error.slice(0, 250)}`;
  }
  return r;
}

// Gateway đôi khi đặt tên model khác danh sách (claude-opus-5.5 và claude-opus-5-5): gặp 404 thì thử lại một lần với cách viết còn lại.
const altModelId = (m) => (/\d\.\d/.test(m) ? m.replace(/(\d)\.(\d)/g, "$1-$2") : /\d-\d/.test(m) ? m.replace(/(\d)-(\d)(?!\d)/, "$1.$2") : "");

// Lỗi tạm thời (đáng thử lại): không có status (đứt mạng), 408/425/429 (quá tải, rate limit), 5xx. Lỗi khác (400/401/404/410...) thử lại cũng vô ích.
const TRANSIENT = new Set([408, 425, 429, 500, 502, 503, 504, 520, 522, 524, 529]);
const isTransient = (r) => !r.status || TRANSIENT.has(r.status);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// TỰ ĐỘNG CHUYỂN MODEL KHÔNG GIỚI HẠN SỐ MODEL DỰ PHÒNG.
// Không dùng FALLBACK_MAX hoặc FALLBACK_ATTEMPTS.
// Mỗi model lỗi chỉ được thử lại nếu MODEL_RETRIES > 0.
// Không quay lại model đã lỗi trong cùng yêu cầu.
export async function callClaude(env, args) {
  if(env._ark92Signal?.aborted)return {status:499,error:"Đã hủy yêu cầu."};
  env=await ensureTaskSkills93(env,args?.user,args?.files,args?.history);
  args = attachTaskSkills(args, env); // ARK_WORKSPACE_SKILLS_V61
  const primary = env.CLAUDE_MODEL || "claude-sonnet-5-5";
  const avoid = new Set([...(Array.isArray(env.FALLBACK_AVOID) ? env.FALLBACK_AVOID : []), ...(Array.isArray(args.avoid) ? args.avoid : [])]);
  const retries = env.NO_FALLBACK ? 0 :
    Math.min(10, Math.max(0, Number(env.MODEL_RETRIES) || 0));
  const budgetMs = Number(env.FALLBACK_BUDGET_MS);
  const until = Number.isFinite(budgetMs) && budgetMs > 0
    ? Date.now() + budgetMs : Infinity;
  const errors = [];
  const seen = new Set(avoid);

  async function attempt(model, format) {
    if (env._ark92Signal?.aborted || seen.has(model) || Date.now() >= until || exhausted(env) || !modelAllowed(env,model)) return null;
    seen.add(model);
    const cfg = {
      ...env,
      CLAUDE_MODEL: model,
      MODEL_FORMAT: format || formatFor(model, env)
    };
    if (!env.NO_FALLBACK && await isCircuitOpen102(cfg,model,cfg.MODEL_FORMAT)) return {status:503,error:`Circuit temporarily open for ${model}`,failed:true};
    let result = { error: `Model ${model} không có phản hồi` };

    for (let n = 0; n <= retries && Date.now() < until; n++) {
      const started102=Date.now();
      try {
        result = await observeOperation74(cfg, { type: "generation", name: "ai.generate", model, format: cfg.MODEL_FORMAT, stream: !!args.stream, attempt: n }, () => callClaude0(cfg, args));
      } catch (e) {
        if(env._ark92Signal?.aborted||e?.name==="AbortError")return {status:499,error:"Đã hủy yêu cầu.",authError:true};
        if(e?.ark91Budget||e?.ark88Model) return {status:e.ark91Budget?429:422,error:e.message,authError:true};
        result = {
          status: 502,
          error: `Lỗi đọc phản hồi từ ${model}: ${e?.message || String(e)}`
        };
      }
      await recordModel102(cfg,model,cfg.MODEL_FORMAT,result,Date.now()-started102);
      if (!result.error) {
        return {
          ...result,
          usedModel: model,
          ...(model !== primary ? { fellBackFrom: primary } : {})
        };
      }
      errors.push(`${model}: ${String(result.error).slice(0, 180)}`);
      if (result.authError||result.status === 401||result.status===403||result.status===499) return { ...result, authError: true };
      if (!isTransient(result) || n === retries || (!env.NO_FALLBACK && await isCircuitOpen102(cfg,model,cfg.MODEL_FORMAT))) break;
      await sleep(Math.min(3000, 600 * 2 ** n));
    }
    return { ...result, failed: true };
  }

  let firstError = { error: `Model ${primary} đã lỗi` };
  if (!seen.has(primary)) {
    const first = await attempt(
      primary, env.MODEL_FORMAT || formatFor(primary, env)
    );
    if (first && !first.error) return first;
    if (first?.authError || env.NO_FALLBACK) return first || firstError;
    if (first) firstError = first;
  } else if (env.NO_FALLBACK) {
    return { error: `Model ${primary} đã bị loại vì lỗi trước đó.` };
  }

  // Thử tên model thay thế sau lỗi 404 (ví dụ 5.5 và 5-5).
  const alias = firstError.status === 404 ? altModelId(primary) : "";
  if (alias && !seen.has(alias)) {
    const r = await attempt(alias, formatFor(alias, env));
    if (r && !r.error) return r;
    if (r?.authError) return r;
  }

  let models = [];
  try {
    models = await allModels(env);
  } catch (e) {
    errors.push("Không lấy được danh sách model: " + e.message);
  }

  const errorHint = String(firstError.error || "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const hasImages = (args.files || [])
    .some((file) => file?.kind === "image");
  const rank = (m) => {
    const name = m.id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return (errorHint.includes(name) ? 100 : 0)
      + (/claude/i.test(m.id) ? 10 : 0);
  };

  const candidates = models
    .filter((m) => m?.id && m.kind === "text" && !seen.has(m.id) && modelAllowed(env,m.id))
    .filter((m) => !hasImages || harnessFor(m.id, env).vision !== false)
    .sort((a, b) => rank(b) - rank(a));

  for (const model of candidates) {
    if (Date.now() >= until) break;
    const r = await attempt(
      model.id, model.format || formatFor(model.id, env)
    );
    if (r && !r.error) return r;
    if (r?.authError) return r;
  }

  if(env._ark92Signal?.aborted)return {status:499,error:"Đã hủy yêu cầu."};
  if(exhausted(env))return {status:429,error:"Đã đạt hạn mức lượt gọi model của User cho yêu cầu này."};
  const tried = [...seen].filter((id) => !avoid.has(id));
  const why = Date.now() >= until
    ? "Hết thời gian thử model."
    : "Đã thử hết các model text phù hợp mà máy chủ hiện cung cấp.";
  return {
    error: `${why} Đã thử ${tried.length} model: `
      + `${tried.join(", ") || "không có model nào"}. `
      + (errors.length
        ? `Lỗi cuối: ${errors[errors.length - 1]}`
        : String(firstError.error || "")),
    triedModels: tried
  };
}

// Chuyển luồng SSE của Anthropic / OpenAI thành NDJSON gọn cho trình duyệt:
//   {"t":"meta","model":"..."}  {"t":"think","d":"đoạn suy nghĩ"}  {"t":"d","d":"đoạn chữ"}  {"t":"end","truncated":false}  {"t":"err","e":"..."}
// Sự kiện "think" chỉ xuất hiện với các harness có think=true (xem models.js); phần này KHÔNG bị xoá nữa, được gửi
// riêng kênh để trình duyệt hiển thị dưới dạng khối "Đang suy nghĩ…" tách biệt với câu trả lời chính.

// ARK_STREAM_RECOVERY_V2
// Tu chuyen model khi stream dut giua chung.
export function relayStream(body, format, model, retry, info) {
  const enc = new TextEncoder();

  return new ReadableStream({
    async start(ctrl) {
      let current = model;
      let fmt = format;
      let output = "";
      let error = "";
      let truncated = false;
      let completed = false;
      let filter = harnessFor(model, {}).think
        ? makeThinkFilter() : null;
      const failed = new Set();

      function raw(event) {
        if (event.t === "d") output += event.d || "";
        try {
          ctrl.enqueue(
            enc.encode(JSON.stringify(event) + "\n")
          );
        } catch {}
      }

      function emit(delta) {
        if (!delta) return;
        if (!filter) {
          raw({ t: "d", d: delta });
          return;
        }
        const r = filter.push(delta);
        if (r.think) raw({ t: "think", d: r.think });
        if (r.out) raw({ t: "d", d: r.out });
      }

      function flush() {
        if (!filter) return;
        const left = filter.flush();
        if (left) raw({ t: "d", d: left });
      }

      function overlap(previous, incoming) {
        const tail = previous.slice(-1400);
        for (
          let n = Math.min(tail.length, incoming.length);
          n >= 12;
          n--
        ) {
          if (tail.endsWith(incoming.slice(0, n))) {
            return n;
          }
        }
        return 0;
      }

      async function pump(stream, formatNow, resume) {
        const reader = stream.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let pending = "";
        let started = !resume;
        let done = false;
        let cut = false;
        let failure = "";
        const before = output;

        function show(delta) {
          if (!delta) return;
          if (started) {
            emit(delta);
            return;
          }
          pending += delta;
          if (
            pending.length < 120 &&
            !pending.includes("\n")
          ) return;

          emit(pending.slice(overlap(before, pending)));
          pending = "";
          started = true;
        }

        function parse(line) {
          line = line.trim();
          if (!line.startsWith("data:")) return;
          const value = line.slice(5).trim();

          if (value === "[DONE]") {
            done = true;
            return;
          }
          if (!value) return;

          let j;
          try {
            j = JSON.parse(value);
          } catch {
            return;
          }

          if (j.error) {
            failure = String(
              j.error.message || JSON.stringify(j.error)
            ).slice(0, 400);
            return;
          }

          if (formatNow === "openai") {
            const choice = (j.choices || [])[0];
            if (!choice) return;

            const delta = choice.delta?.content;
            if (typeof delta === "string") show(delta);

            if (choice.finish_reason) {
              done = true;
              if (choice.finish_reason === "length") {
                cut = true;
              }
            }
          } else {
            if (
              j.type === "content_block_delta" &&
              j.delta?.type === "text_delta"
            ) {
              show(j.delta.text);
            }
            if (
              j.type === "message_delta" &&
              j.delta?.stop_reason === "max_tokens"
            ) cut = true;

            if (j.type === "message_stop") done = true;

            if (j.type === "error") {
              failure = String(
                j.error?.message || "Upstream error"
              ).slice(0, 400);
            }
          }
        }

        try {
          for (;;) {
            const item = await reader.read();
            if (item.done) break;

            buffer += decoder.decode(item.value, {
              stream: true
            });

            let i;
            while ((i = buffer.indexOf("\n")) >= 0) {
              parse(buffer.slice(0, i));
              buffer = buffer.slice(i + 1);
            }

            if (failure) {
              try { await reader.cancel(); } catch {}
              break;
            }
          }

          buffer += decoder.decode();
          if (buffer.trim()) parse(buffer);
        } catch (e) {
          failure = failure ||
            "Stream bi ngat: " + (e?.message || e);
        }

        if (!started && pending) {
          emit(pending.slice(overlap(before, pending)));
        }
        flush();

        return {
          error: failure ||
            (!done ? "Stream dong truoc khi hoan tat" : ""),
          truncated: cut,
          completed: done
        };
      }

      if (info?.t) raw(info);
      raw({ t: "meta", model: current });

      try {
        let r = await pump(body, fmt, false);
        error = r.error;
        truncated = r.truncated;
        completed = r.completed;

        // Khong gioi han so lan doi model co dinh.
        // Moi model loi duoc them vao failed.
        while (error && retry) {
          failed.add(current);

          const next = await retry(
            [...failed],
            output
          );

          if (
            !next ||
            next.error ||
            (!next.body && !next.text)
          ) {
            error = next?.error || error;
            break;
          }

          const id = next.usedModel || current;
          if (failed.has(id)) {
            error = "Khong con model du phong moi";
            break;
          }

          current = id;
          fmt = next.format || fmt;
          filter = harnessFor(current, {}).think
            ? makeThinkFilter() : null;

          raw({ t: "meta", model: current });
          raw({
            t: "switch",
            model: current,
            reason: error
          });

          if (next.body) {
            r = await pump(next.body, fmt, true);
            error = r.error;
            truncated = r.truncated;
            completed = r.completed;
          } else {
            const answer = String(next.text || "");
            emit(answer.slice(overlap(output, answer)));
            flush();
            error = "";
            truncated = !!next.truncated;
            completed = true;
          }
        }
      } catch (e) {
        error = error || (e?.message || String(e));
      }

      if (error) raw({ t: "err", e: error });
      raw({
        t: "end",
        truncated: truncated || !!error,
        empty: !output,
        completed: !error && completed
      });

      try { ctrl.close(); } catch {}
    }
  });
}
