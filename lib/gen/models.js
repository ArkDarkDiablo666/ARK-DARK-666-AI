import {PROFILES,catalogTask,profileKind,baseProfile} from "../agent-profile-v91.js";
import {filterModels,effectiveProfile} from "../user-policy-v88.js";
// Danh sách model, nhận diện định dạng/loại model, "harness" theo hãng và chọn model cho từng tác vụ.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

// ---------- Danh sách model: gọi ĐỒNG THỜI cả 2 định dạng (Anthropic + OpenAI) rồi gộp ----------
//   anthropic: POST {base}/messages          (liệt kê: GET {base}/models với x-api-key + anthropic-version)
//   openai   : POST {base}/chat/completions  (liệt kê: GET {base}/models với Authorization: Bearer)
// Mỗi model được gắn: định dạng gọi (format) và loại (kind): "text" (chat) hoặc "image" (tạo ảnh).
// Mỗi tab (chat, image, video, code) chỉ nhận các model phù hợp với tác vụ đó.
const IMAGE_RE = /image|banana|imagen|flux|midjourney|stable-?diffusion|sdxl|dall|seedream|ideogram|recraft|\bmj\b/i;

const OTHER_RE = /embed|whisper|tts|moderation|rerank|transcribe|audio|realtime|suno/i;

const VIDEO_RE = /video|(?<![a-z])(sora|veo|kling|runway|seedance|hailuo|pika|luma|vidu|wan\d|minimax-?h\d)/i;   // minimax-h3... là video; MiniMax-M2... là chat nên không khớp

export const baseOf = (env) => (env.API_BASE_URL || "https://api.anthropic.com/v1").replace(/\/+$/, "");

const guessFormat = (id) => (/claude/i.test(id) ? "anthropic" : "openai");

const guessKind = (id) => (IMAGE_RE.test(id) ? "image" : VIDEO_RE.test(id) ? "video" : "text");

// Định dạng dự phòng cho model không có trong danh sách (ví dụ CLAUDE_MODEL tự đặt): API_FORMAT nếu có, không thì đoán theo tên.
export function formatFor(model, env) {
  const f = (env.API_FORMAT || "").toLowerCase();
  return f === "openai" || f === "anthropic" ? f : guessFormat(model);
}

// ---------- HARNESS: hồ sơ riêng cho từng họ model, tự chọn theo tên model ----------
// Claude → Claude harness, DeepSeek → DeepSeek harness... Mỗi harness quy định:
//   cap     : trần đầu ra riêng của họ model (số, hoặc hàm (model) => số); luôn bị kẹp thêm bởi MAX_OUTPUT_CAP
//   vision  : có nhận ảnh đính kèm không (false thì bỏ ảnh để khỏi bị 400)
//   think   : model hay chèn <think>...</think> / <thinking> vào nội dung → tách khỏi câu trả lời (vẫn gửi riêng cho trình duyệt hiển thị, xem makeThinkFilter)
//   addon   : đoạn hướng dẫn nối thêm vào system prompt, đúng điểm mạnh/yếu của họ model
// Tắt toàn bộ bằng HARNESS=0; tắt riêng một cái: HARNESS_OFF=deepseek,qwen
const HARNESSES = [
  { id: "claude", agent: true, steps: 8, label: "Claude", re: /claude/i, vision: true, think: false,
    addon: "" },   // Claude làm theo prompt gốc tốt nhất, không thêm gì
  { id: "deepseek", agent: true, steps: 5, label: "DeepSeek", re: /deepseek|(^|[^a-z])r1([^a-z]|$)/i, vision: false, think: true,
    addon: "Quy tắc đầu ra: trả lời trực tiếp, không in ra phần suy luận nội bộ hay thẻ <think>. Làm đúng định dạng được yêu cầu (JSON/mã/Markdown), không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "gpt", agent: true, steps: 6, label: "GPT", re: /gpt|openai|(^|[^a-z])o\d/i, vision: true, think: false,
    addon: "Quy tắc đầu ra: tuân thủ đúng định dạng được yêu cầu; không bọc toàn bộ câu trả lời trong khối mã trừ khi được yêu cầu mã." },
  { id: "gemini", agent: true, steps: 8, label: "Gemini", re: /gemini|gemma/i, vision: true, think: false,
    addon: "Quy tắc đầu ra: chỉ trả về đúng nội dung được yêu cầu (đúng định dạng: JSON thuần, SVG thuần hoặc khối === FILE ===...), không thêm lời mở đầu, lời kết hay câu dẫn giải thích nằm ngoài định dạng đó, không bọc JSON/SVG trong khối ```.\nQuy tắc chính xác: bám sát từng con số, đơn vị, tên khoá (key) và ràng buộc đã nêu trong yêu cầu — không tự ý đổi tên trường, không bỏ trường bắt buộc, không suy diễn thêm dữ liệu ngoài phạm vi được hỏi. Giữ nguyên dấu tiếng Việt trong mọi chuỗi văn bản.\nQuy tắc đầy đủ: ưu tiên hoàn thiện trọn vẹn phần đang viết (một trang, một màn hình, một file) hơn là dàn trải dở dang nhiều phần; nếu sắp hết giới hạn, dừng đúng ở ranh giới một đơn vị hoàn chỉnh (đóng đủ ngoặc JSON, đóng đủ thẻ SVG) thay vì cắt giữa chừng." },
  { id: "qwen", agent: true, steps: 5, label: "Qwen", re: /qwen|qwq/i, vision: true, think: true,
    addon: "Quy tắc đầu ra: không in phần suy luận nội bộ hay thẻ <think>; trả lời bằng ngôn ngữ của người dùng và đúng định dạng được yêu cầu." },
  { id: "glm", agent: true, steps: 5, label: "GLM", re: /glm|zhipu/i, vision: true, think: true, addon: "Quy tắc đầu ra: không in phần suy luận nội bộ hay thẻ <think>; trả lời bằng ngôn ngữ của người dùng (tiếng Việt thì có dấu đầy đủ, không xen chữ Trung) và đúng định dạng được yêu cầu." },
  { id: "kimi", agent: true, steps: 6, label: "Kimi", re: /kimi|moonshot/i, vision: true, think: true, addon: "Quy tắc đầu ra: không in phần suy luận nội bộ hay thẻ <think>; trả lời bằng ngôn ngữ của người dùng và đúng định dạng được yêu cầu. Với tài liệu dài, bám sát nội dung gốc, không thêm chi tiết ngoài tài liệu." },
  { id: "grok", agent: true, steps: 5, label: "Grok", re: /grok/i, vision: true, think: false, addon: "Quy tắc đầu ra: giọng trung tính, chính xác; đúng định dạng được yêu cầu, không thêm lời đùa hay lời dẫn ngoài định dạng đó." },
  { id: "llama", agent: true, steps: 4, label: "Llama", re: /llama/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng (không tự chuyển sang tiếng Anh) và đúng định dạng được yêu cầu; không lặp lại câu hỏi." },
  { id: "mistral", agent: true, steps: 4, label: "Mistral", re: /mistral|mixtral|codestral|ministral/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng và đúng định dạng được yêu cầu; không thêm lời dẫn thừa." },
  { id: "minimax", agent: true, steps: 5, label: "MiniMax", re: /minimax|abab/i, vision: false, think: true, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "doubao", agent: true, steps: 5, label: "Doubao", re: /doubao|seed-?\d|bytedance/i, vision: true, think: true, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "ernie", agent: true, steps: 4, label: "ERNIE", re: /ernie|wenxin/i, vision: true, think: true, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "hunyuan", agent: true, steps: 5, label: "Hunyuan", re: /hunyuan/i, vision: true, think: true, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },   // Tencent Hunyuan — trước đây bị gộp nhầm chung harness với ERNIE (Baidu), nay tách riêng vì là hai hãng khác nhau
  { id: "nova", agent: true, steps: 5, label: "Nova", re: /nova|titan|amazon/i, vision: true, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "cohere", agent: true, steps: 5, label: "Command", re: /command|cohere|(^|[^a-z])aya([^a-z]|$)/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó. Khi dùng dữ liệu từ công cụ, nêu rõ nguồn." },   // thêm Aya (Cohere, đa ngôn ngữ) vào chung harness Cohere
  { id: "jamba", agent: true, steps: 5, label: "Jamba", re: /jamba|ai21/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "nemotron", agent: true, steps: 5, label: "Nemotron", re: /nemotron/i, vision: false, think: true, addon: "Quy tắc đầu ra: không in phần suy luận nội bộ hay thẻ <think>; trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "dbrx", agent: true, steps: 5, label: "DBRX", re: /dbrx/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "solar", agent: true, steps: 5, label: "Solar", re: /\bsolar-(pro|mini|10\.7b)\b|upstage/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },   // regex chặt (solar-pro/mini/10.7b hoặc upstage) để tránh khớp nhầm model có chữ "solar" chung chung
  { id: "granite", agent: true, steps: 5, label: "Granite", re: /granite/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "reka", agent: true, steps: 6, label: "Reka", re: /reka-/i, vision: true, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "lfm", agent: true, steps: 5, label: "LFM", re: /lfm-|liquid/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "palmyra", agent: true, steps: 4, label: "Palmyra", re: /palmyra/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "internlm", agent: true, steps: 5, label: "InternLM", re: /internlm/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "phi", agent: true, label: "Phi", re: /(^|[^a-z])phi-?\d/i, vision: false, think: false, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó. Giữ câu trả lời ngắn gọn, đi thẳng vào việc." },
  { id: "yi", agent: true, label: "Yi", re: /(^|[^a-z])yi-|01-ai|step-?\d/i, vision: false, think: true, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "olmo", agent: true, label: "OLMo", re: /olmo/i, vision: false, think: true, addon: "Quy tắc đầu ra: trả lời bằng ngôn ngữ của người dùng, đúng định dạng được yêu cầu, không thêm lời dẫn thừa ngoài định dạng đó." },
  { id: "sonar", agent: true, label: "Sonar", re: /sonar|perplexity/i, vision: false, think: true, addon: "Quy tắc đầu ra: mô hình này đã tự tìm web; giữ nguồn dẫn dạng link, không bịa nguồn, và đúng định dạng được yêu cầu." },
];

const HARNESS_DEFAULT = { id: "generic", label: "Chung", vision: true, think: true, addon: "" };

export function harnessFor(model, env) {
  if (env && String(env.HARNESS) === "0") return HARNESS_DEFAULT;
  const off = String((env && env.HARNESS_OFF) || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
  const h = HARNESSES.find((x) => x.re.test(String(model || "")));
  return h && !off.includes(h.id) ? h : HARNESS_DEFAULT;
}

// Harness riêng cho THIẾT KẾ (UI/Figma) khi model đang dùng là Gemini: Gemini mạnh về tuân thủ cấu trúc và ngữ cảnh dài,
// nhưng hay vẽ "an toàn"/đối xứng và hay lười liệt kê đủ chi tiết nhỏ (shadow, trạng thái, khoảng cách lặp) nếu không nhắc kỹ.
// Khối này CHỈ được nối thêm khi đang ở chế độ sinh thiết kế (UI_SYSTEM_PROMPT/UI_LAYOUT_PROMPT/FIGMA_PROMPT), không ảnh hưởng chat/code thường.
const GOOGLE_DESIGN_ADDON = `
HARNESS GEMINI CHO THIẾT KẾ (chỉ áp dụng khi model đang chạy là Gemini):
- Đừng chọn phương án bố cục "an toàn" hay gặp nhất (hero căn giữa + 3 cột đều nhau + card bo góc giống hệt nhau). Chọn MỘT điểm nhấn thị giác rõ ràng cho mỗi trang (một khối lớn bất đối xứng, một mảng màu đậm, một kiểu ảnh khác cỡ...) rồi giữ phần còn lại đơn giản, thay vì mỗi khối đều "đẹp đều đều" như nhau.
- Thực sự đo và tính toạ độ/khoảng cách theo đúng công thức đã nêu ở quy tắc danh sách lặp (8e/8f) hoặc lưới 8px, không làm tròn nhanh theo trực giác; đây là lỗi Gemini hay mắc nhất khi vẽ SVG.
- Khai báo ĐẦY ĐỦ các chi tiết nhỏ được yêu cầu (đổ bóng, viền mờ, trạng thái hover/disabled nếu có, icon đúng tên) thay vì bỏ bớt cho gọn — hệ thống không tự bổ sung thay bạn.
- Trước khi xuất, tự kiểm lại đúng những điều đã nêu trong "TRƯỚC KHI TRẢ VỀ"/"SAU KHI vẽ xong" ở trên: đây là bước bắt buộc, không phải gợi ý tuỳ chọn.`;

export const withGoogleDesignAddon = (text, env) => harnessFor(env && env.CLAUDE_MODEL, env).id === "gemini" ? text + "\n" + GOOGLE_DESIGN_ADDON : text;

// Lọc <think>...</think> khỏi văn bản đầy đủ (kể cả khối chưa đóng ở cuối). Dùng cho các chỗ CHỈ cần câu trả lời cuối
// (ví dụ ghi log, đối chiếu "isBadModelText"), không dùng cho luồng hiển thị cho người dùng — luồng dùng makeThinkFilter bên dưới.
export const stripThink = (t) => String(t || "").replace(/<(think|thinking)>[\s\S]*?<\/\1>/gi, "").replace(/<(think|thinking)>[\s\S]*$/i, "").replace(/^\s+/, "");

// Bộ lọc <think> cho luồng: nhận từng đoạn, trả về { out, think } — out là phần câu trả lời thật (được phép hiển thị
// làm nội dung chính), think là phần suy luận nội bộ của model trong đoạn này (gửi riêng cho trình duyệt hiển thị dưới
// dạng khối "Đang suy nghĩ…" thu gọn được, KHÔNG còn bị xoá bỏ hoàn toàn như trước).
export function makeThinkFilter() {
  let inThink = false, hold = "";
  const OPEN = /<(think|thinking)>/i, CLOSE = /<\/(think|thinking)>/i;
  return {
    push(chunk) {
      let s = hold + chunk; hold = ""; let out = "", think = "";
      for (;;) {
        if (inThink) {
          const m = s.match(CLOSE);
          if (!m) {
            const k = s.lastIndexOf("<");
            if (k >= 0 && s.length - k < 12) { think += s.slice(0, k); hold = s.slice(k); } else think += s;
            return { out, think };
          }
          think += s.slice(0, m.index);
          s = s.slice(m.index + m[0].length).replace(/^\s+/, ""); inThink = false;
        } else {
          const m = s.match(OPEN);
          if (!m) {
            const k = s.lastIndexOf("<");
            if (k >= 0 && s.length - k < 10) { hold = s.slice(k); s = s.slice(0, k); }
            return { out: out + s, think };
          }
          out += s.slice(0, m.index); s = s.slice(m.index + m[0].length); inThink = true;
        }
      }
    },
    // Phần còn treo khi luồng kết thúc: nếu đang ở ngoài <think> thì đó là chữ thật (trả vào out của lần gọi cuối ở
    // nơi gọi), nếu đang dở trong <think> thì bỏ (không có gì để hiển thị thêm).
    flush() { const r = inThink ? "" : hold; hold = ""; return r; },
  };
}

// Phân loại một mục trong /models: "text" | "image" | null (không dùng được: embedding, âm thanh, video...).
function classify(m, env) {
  const id = String(m.id || m.name || "");
  if (!id || OTHER_RE.test(id)) return null;
  if (env.MODEL_EXCLUDE) { try { if (new RegExp(env.MODEL_EXCLUDE, "i").test(id)) return null; } catch {} }
  const ep = m.supported_endpoint_types;                       // gateway kiểu new-api
  if (Array.isArray(ep) && ep.length) {
    if (ep.some((x) => /image/i.test(String(x))) && !ep.some((x) => /openai|anthropic|chat|claude/i.test(String(x)))) return "image";
    if (ep.some((x) => /video/i.test(String(x))) && !ep.some((x) => /^(openai|anthropic|chat|claude)$/i.test(String(x).trim()))) return "video";   // "openai-video" vẫn là video
    if (!ep.some((x) => /openai|anthropic|chat|claude|image|video/i.test(String(x)))) return null;
  }
  const out = m.architecture?.output_modalities;               // kiểu OpenRouter
  if (Array.isArray(out) && out.length && !out.includes("text")) return out.includes("image") ? "image" : out.includes("video") ? "video" : null;
  return guessKind(id);
}

async function listModels(env, format) {
  const base = baseOf(env);
  const headers = format === "anthropic"
    ? { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }
    : { authorization: `Bearer ${env.OPENAI_API_KEY || env.ANTHROPIC_API_KEY}` };
  if (format === "anthropic" && !base.includes("api.anthropic.com")) headers.authorization = `Bearer ${env.ANTHROPIC_API_KEY}`;
  const resp = await fetch(`${base}/models?limit=1000`, { headers });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const data = await resp.json();
  return (data.data || data.models || []).map((m) => ({ id: String(m.id || m.name || ""), kind: classify(m, env) })).filter((m) => m.id && m.kind);
}

// Gộp 2 danh sách. Model Claude có trong danh sách Anthropic thì dùng định dạng Anthropic (đọc được PDF);
// model ảnh luôn gọi qua {base}/images/generations (định dạng OpenAI).
function mergeModels(a, o) {
  const inA = new Set(a.map((m) => m.id)), inO = new Set(o.map((m) => m.id));
  const kind = new Map();
  [...a, ...o].forEach((m) => { if (!kind.has(m.id) || m.kind !== "text") kind.set(m.id, m.kind); });
  return [...kind].map(([id, k]) => ({
    id, kind: k,
    format: k !== "text" ? "openai" : /claude/i.test(id) && inA.has(id) ? "anthropic" : inO.has(id) ? "openai" : "anthropic",
  }));
}

const modelCaches=new Map();
async function catalogKey(env){const b=new TextEncoder().encode(JSON.stringify([baseOf(env),env.ANTHROPIC_API_KEY||'',env.OPENAI_API_KEY||'',env.MODEL_EXCLUDE||'']));return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');}

export async function allModels(env) {
  // VIDEO_MODELS="wowztools/Veo-3.1-Fast,wowztools/Veo-3.1-Lite": ép các id này thành model video (dùng khi /models không liệt kê hoặc không nhận ra)
  const base = await allModels0(env);
  // ARK_IMAGE_MODELS_V7: only provider-verified third-party image generators should be listed.
  const forcedImage = new Set((env.IMAGE_MODELS || "").split(",").map((s) => s.trim()).filter(Boolean));
  const forced = new Set((env.VIDEO_MODELS || "").split(",").map((s) => s.trim()).filter(Boolean));
  if (!forced.size && !forcedImage.size) return base;
  const have = new Set(base.map((m) => m.id));
  return [
    ...base.map((m) => (forced.has(m.id) ? { ...m, kind: "video", format: "openai" } : forcedImage.has(m.id) ? { ...m, kind: "image", format: "openai" } : m)),
    ...[...forced].filter((id) => !have.has(id)).map((id) => ({ id, format: "openai", kind: "video" })),
    ...[...forcedImage].filter((id) => !have.has(id) && !forced.has(id)).map((id) => ({ id, format: "openai", kind: "image" })),
  ];
}

async function allModels0(env) {
  // MODEL_LIST: "claude-opus-4.6,gpt-5.4" hoặc ghi rõ "anthropic:claude-opus-4.6,openai:gpt-5.4,image:nano-banana-pro"
  const manual = (env.MODEL_LIST || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (manual.length) {
    return manual.map((s) => {
      const m = s.match(/^(anthropic|openai|image|video):(.+)$/i);
      if (!m) return { id: s, format: guessFormat(s), kind: guessKind(s) };
      const t = m[1].toLowerCase();
      return t === "image" || t === "video" ? { id: m[2].trim(), format: "openai", kind: t } : { id: m[2].trim(), format: t, kind: "text" };
    });
  }
  const key=await catalogKey(env);let c=modelCaches.get(key);
  if(c?.pending)return c.pending;
  if(c?.models&&Date.now()-c.at<10*60*1000)return c.models;
  c={at:0,models:null,pending:null};modelCaches.delete(key);modelCaches.set(key,c);
  while(modelCaches.size>16)modelCaches.delete(modelCaches.keys().next().value);
  c.pending=(async()=>{const [a,o]=await Promise.allSettled([listModels(env,'anthropic'),listModels(env,'openai')]);const models=mergeModels(a.status==='fulfilled'?a.value:[],o.status==='fulfilled'?o.value:[]);if(models.length){c.at=Date.now();c.models=models;}return models;})().finally(()=>{c.pending=null;if(!c.models&&modelCaches.get(key)===c)modelCaches.delete(key);});
  return c.pending;
}

// task: chat | image | video | code. Image: model ảnh (ảnh thật) + model chat (vẽ SVG). Còn lại: chỉ model chat.
// Thứ tự ưu tiên model: MODEL_PRIORITY (regex tuỳ chọn) lên đầu; kế đó Gemini (bản mới trước, Pro trước Flash, bản chính thức trước preview);
// rồi Claude; rồi GPT/OpenAI; còn lại xếp sau.
function modelRank(id, env, task) {
  const s = String(id).toLowerCase();
  try { if (env && env.MODEL_PRIORITY && new RegExp(env.MODEL_PRIORITY, "i").test(s)) return -3000; } catch {}
  if (/gemini/.test(s)) {
    if (task !== "image" && task !== "video") return 20;   // chỉ tab Ảnh và Video ưu tiên Gemini; Chat, Code xếp như model thường
    const v = s.match(/gemini[-_ ]?(\d+(?:\.\d+)?)/);
    const ver = v ? parseFloat(v[1]) : 0;
    const tier = /pro/.test(s) ? 0 : /flash/.test(s) ? 1 : 2;
    return -2000 - ver * 100 + tier * 10 + (/preview|exp/.test(s) ? 5 : 0);
  }
  if (/claude/.test(s)) return 0;
  if (/gpt|openai|^o\d/.test(s)) return 10;
  return 20;
}

export async function getModels(env, task = "chat", svg = false) {
  if(PROFILES.includes(task)&&!["chat","image","video","code"].includes(task)){
    env={...env,_ark88Profile:task};task=catalogTask(task);
  }
  if(task==='ui'){env={...env,_ark88Profile:env._ark91Admin?'admin-user-image-plan':'image-plan'};task='chat';}
  task = ["chat", "image", "video", "code"].includes(task) ? task : "chat";
  const explicit = env["MODEL_" + task.toUpperCase()] || "";   // chỉ khi admin đặt MODEL_CHAT/MODEL_IMAGE... mới ghi đè thứ tự ưu tiên
  const all = await allModels(env);
  const real = task === "image" ? "image" : task === "video" ? "video" : "";
  // Tab Ảnh: mặc định chỉ model tạo ảnh thật; svg=true mới thêm các model chat (vẽ SVG). Gateway không phân loại được thì dùng tất cả, tránh danh sách rỗng.
  let models = all.filter((m) => (real ? m.kind === real || (svg && m.kind === "text") : m.kind === "text"));
  const imgOnly = !!real && !svg && models.length > 0;
  if (!env._ark88Policy && real === "image" && !svg && !models.length) models = all.filter((m) => m.kind === "text");   // chỉ tab Ảnh giữ fallback
  models.sort((a, b) => modelRank(a.id, env, task) - modelRank(b.id, env, task));
  // Mặc định: model admin đặt cho tab; không có thì model xếp hạng cao nhất (Gemini trước). Tab Ảnh/Video thật dùng model đúng loại.
  let def = imgOnly ? "" : explicit;
  if (!def) { const pick = models.find((m) => m.kind === (real || "text")); def = pick ? pick.id : explicit || "claude-sonnet-5-5"; }
  if (!real && !models.some((m) => m.id === def)) models = [{ id: def, format: formatFor(def, env), kind: guessKind(def) }, ...models];
  const seen = new Set();
  models = models.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
  if (explicit) models.sort((a, b) => (b.id === explicit) - (a.id === explicit));   // model admin đặt cho tab đứng đầu
  if (real) models.sort((a, b) => (b.kind === real) - (a.kind === real));   // model tạo ảnh/video luôn đứng đầu, không bị cắt
  models = models.map((m) => ({ ...m, harness: harnessFor(m.id, env).id, harnessLabel: harnessFor(m.id, env).label }));
  return {...filterModels(env,task,models,def),task};
}

// Chỉ chấp nhận model nằm trong danh sách của tác vụ (tránh gọi model tuỳ ý); không hợp lệ thì dùng mặc định của tác vụ.
export async function resolveModel(env, requested, task, svg = false) {
  const { models, default: def } = await getModels(env, task, svg);
  const r = String(requested || "").trim().slice(0, 160);
  const normalized=PROFILES.includes(task)&&!["chat","image","video","code"].includes(task)?{...env,_ark88Profile:task}:env;
  const rule=normalized._ark88Policy?.models?.[effectiveProfile(normalized,catalogTask(task))];
  if(rule?.ids.length&&r&&!rule.ids.includes(r))throw Object.assign(Error('Model không được Admin cho phép ở chế độ này. Hãy tải lại danh sách model.'),{ark88Model:true});
  if(rule?.ids.length&&!models.length)throw Object.assign(Error('Không có model được phép phù hợp ở chế độ này.'),{ark88Model:true});
  const hit = models.find((m) => m.id === r) || models.find((m) => m.id === def) || models[0];
  if (hit) return hit;
  if(env._ark88Policy&&['image','video'].includes(task))throw Object.assign(Error('Chưa có model ảnh/video phù hợp. Chọn chế độ văn bản/SVG nếu cần.'),{ark88Model:true});
  // Tab Video không có model video thật: dùng model chat để dựng bằng canvas/3D như trước
  const chat = (await getModels(env, "chat")).models;
  return chat.find((m) => m.id === def) || chat[0];
}

// Gateway đôi khi trả HTTP 200 kèm một câu như "Model X is no longer available. Please switch to Y" thay vì lỗi thật.
// Câu ngắn kiểu đó (hoặc trả lời rỗng) được coi là model lỗi để tự chuyển sang model khác.
export const BAD_MODEL_RE = /no longer (available|supported)|has been (deprecated|retired|discontinued|removed)|please switch to|model[^.\n]{0,60}(not found|does not exist|is not available|unavailable|deprecated)/i;

export const isBadModelText = (t) => { t = String(t || ""); return !t.trim() || (t.length < 400 && BAD_MODEL_RE.test(t)); };