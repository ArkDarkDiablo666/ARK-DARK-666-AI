// Tác vụ STUDIO: phân tích ảnh thiết kế thành khối, dựng lại bằng Tailwind theo DESIGN.md.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

import { logEvent } from "../auth.js";
import { json, extractJson } from "./common.js";
import { callClaude } from "./client.js";
import { sanitizeSiteFile } from "./site.js";
import { withAgentPersona } from "./context.js";

// ---------- Studio: tách khối từ ảnh thiết kế mẫu, rồi dựng từng trang HTML (Tailwind) theo phong cách đó ----------
const STUDIO_TYPES = ["navbar", "hero", "features", "cards", "pricing", "testimonial", "faq", "cta", "footer", "form", "gallery", "table", "sidebar", "stats", "other"];

const TOKEN_KEYS = ["primary", "onPrimary", "accent", "bg", "surface", "text", "muted", "border"];

const STUDIO_FONTS = ["Inter", "Be Vietnam Pro", "Roboto", "Open Sans", "Montserrat", "Nunito", "Noto Sans", "Lexend", "Plus Jakarta Sans", "Quicksand", "Raleway", "Work Sans", "Source Sans 3", "Playfair Display", "Lora", "Merriweather", "Barlow"];

const STUDIO_ANALYZE_SYSTEM = `Bạn là art director và chuyên gia tách giao diện. Nhiệm vụ: nhìn ảnh thiết kế đính kèm, tách thành các KHỐI giao diện độc lập để người dùng chọn giữ lại và dựng lại theo phong cách Stitch.

ĐẦU RA: CHỈ MỘT đối tượng JSON hợp lệ, không markdown, không giải thích, không comment:
{
  "name": "tên ngắn của thiết kế",
  "designMd": "phong cách viết bằng markdown, 150 đến 300 chữ",
  "tokens": {"primary":"#hex","onPrimary":"#hex","accent":"#hex","bg":"#hex","surface":"#hex","text":"#hex","muted":"#hex","border":"#hex"},
  "fonts": {"heading":"tên font","body":"tên font"},
  "radius": "12px",
  "components": [{"name":"Thanh điều hướng","type":"navbar","description":"mô tả","box":{"x":0,"y":0,"w":1,"h":0.08}}]
}

QUY TẮC:
1. components: 4 đến 15 khối, sắp từ trên xuống dưới. Mỗi khối một chức năng (thanh điều hướng, hero, lưới tính năng, thẻ sản phẩm, bảng giá, lời chứng thực, câu hỏi thường gặp, kêu gọi hành động, chân trang, biểu mẫu, bảng dữ liệu...). Không gộp hai khối khác chức năng; không tách một chi tiết nhỏ (một nút, một icon) thành khối riêng.
2. box: toạ độ chuẩn hoá từ 0 đến 1 so với ảnh; x, y là góc trên-trái, w, h là chiều rộng và chiều cao. Khớp đúng vị trí khối thật trên ảnh.
3. type chỉ được là một trong: navbar, hero, features, cards, pricing, testimonial, faq, cta, footer, form, gallery, table, sidebar, stats, other.
4. description: 1 đến 2 câu mô tả bố cục và nội dung để người khác dựng lại đúng. Chép nguyên văn các chữ tiếng Việt hiển thị trong khối.
5. designMd: mô tả phong cách để AI khác dựng trang mới cùng phong cách: màu chủ đạo, kiểu chữ, cỡ chữ, bo góc, khoảng cách, kiểu nút, kiểu thẻ, cách dùng ảnh và icon, cảm giác tổng thể. Viết tiếng Việt.
6. tokens: lấy mã hex gần đúng nhất từ ảnh.
7. fonts: chọn MỘT trong: Inter, Be Vietnam Pro, Roboto, Open Sans, Montserrat, Nunito, Noto Sans, Lexend, Plus Jakarta Sans, Quicksand, Raleway, Work Sans, Source Sans 3, Playfair Display, Lora, Merriweather, Barlow. Chọn font gần nhất với ảnh.
8. Nếu ảnh không phải giao diện, vẫn trả JSON với components là mảng rỗng.`;

const STUDIO_BUILD_SYSTEM = `Bạn là front-end developer và UI designer. Nhiệm vụ: viết MỘT trang HTML hoàn chỉnh bằng Tailwind CSS (CDN) theo DESIGN.md, bảng màu, font và các khối được chọn. Mã phải sạch, có tên khối rõ ràng, dễ xuất ra và sửa tiếp.

ĐẦU RA: CHỈ tài liệu HTML, bắt đầu bằng <!DOCTYPE html> và kết thúc bằng </html>. Không markdown, không giải thích.

CẤU TRÚC BẮT BUỘC:
- <head>: meta charset utf-8, meta viewport, <title> và meta description tiếng Việt; <script src="https://cdn.tailwindcss.com"></script>; một thẻ <script> đặt tailwind.config với colors (primary, onPrimary, accent, bg, surface, text, muted, border lấy từ bảng màu), fontFamily (heading, body) và borderRadius; thẻ link Google Fonts cho đúng hai font.
- Mỗi khối được chọn là một thẻ <section> (thanh điều hướng dùng <header>, chân trang dùng <footer>), có thuộc tính data-component="<id của khối>" và một comment <!-- [tên khối] --> ngay phía trên. Thứ tự khối đúng thứ tự từ trên xuống trong danh sách.
- Thanh điều hướng liên kết đến đúng tên file trong danh sách trang của website; trang hiện tại có aria-current="page".
- Ảnh dùng placeholder https://placehold.co/WxH?text=... với kích thước hợp lý.
- Chữ bám theo mô tả khối. Nếu là trang mới, viết nội dung tiếng Việt có dấu, sát mục đích trang, không bịa số liệu cụ thể.
- Responsive (mobile trước, dùng md: và lg:), có trạng thái hover và focus, khoảng cách và bo góc theo DESIGN.md.
- JavaScript: chỉ một đoạn nhỏ cho menu mobile nếu cần. Không dùng thư viện khác.`;

const hexOk = (v) => { const s = String(v || "").trim(); return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s) ? s : ""; };

const clamp01 = (v, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d; };

const cleanFont = (v, d) => { const s = String(v || "").trim().toLowerCase(); return STUDIO_FONTS.find((f) => f.toLowerCase() === s) || d; };

const cleanRadius = (v) => (/^\d{1,2}(px|rem)$/.test(String(v || "").trim()) ? String(v).trim() : "12px");

function cleanTokens(t) {
  const out = {};
  for (const k of TOKEN_KEYS) { const h = hexOk(t && t[k]); if (h) out[k] = h; }
  return out;
}

function cleanAnalysis(j) {
  const comps = (Array.isArray(j.components) ? j.components : []).slice(0, 20).map((c, i) => {
    const b = (c && c.box) || {};
    return {
      id: `c${i + 1}`,
      name: String((c && c.name) || "").slice(0, 60),
      type: STUDIO_TYPES.includes(c && c.type) ? c.type : "other",
      description: String((c && c.description) || "").slice(0, 400),
      box: { x: clamp01(b.x, 0), y: clamp01(b.y, 0), w: clamp01(b.w, 1) || 1, h: clamp01(b.h, 0) || 0.1 },
    };
  }).filter((c) => c.name);
  return {
    name: String(j.name || "Thiết kế").slice(0, 100),
    designMd: String(j.designMd || "").slice(0, 4000),
    tokens: cleanTokens(j.tokens),
    fonts: { heading: cleanFont(j.fonts && j.fonts.heading, "Be Vietnam Pro"), body: cleanFont(j.fonts && j.fonts.body, "Be Vietnam Pro") },
    radius: cleanRadius(j.radius),
    components: comps,
  };
}

// Phân tích ảnh mẫu: trả về tên, DESIGN.md, bảng màu, font và danh sách khối (kèm toạ độ để cắt ảnh xem trước).
const studioLog = (env, event, detail) => logEvent(env, event, null, JSON.stringify(detail)).catch(() => {});

export async function studioAnalyze({ prompt, env, files }) {
  if (!(Array.isArray(files) ? files : []).some((f) => f && f.kind === "image")) return json({ error: "Hãy đính kèm ảnh thiết kế (PNG hoặc JPG) để phân tích" }, 400);
  const r = await callClaude(env, {
    system: [{ text: withAgentPersona(STUDIO_ANALYZE_SYSTEM, env), cache: true }],
    user: "Phân tích thiết kế đính kèm và trả về JSON theo đúng mẫu." + (prompt ? `\nGhi chú thêm: ${prompt}` : ""),
    files, maxTokens: Number(env.MAX_TOKENS_UI) || 128000,
  });
  if (r.error) { await studioLog(env, "studio_error", { step: "analyze", detail: String(r.error).slice(0, 300) }); return json({ error: "Lỗi từ AI", detail: r.error }, 502); }
  let j = null;
  try { j = extractJson(String(r.text || "")); } catch {}
  if (!j || !Array.isArray(j.components)) { await studioLog(env, "studio_error", { step: "analyze", detail: "JSON không hợp lệ" }); return json({ error: "AI không trả về phân tích hợp lệ, hãy thử lại", detail: String(r.text || "").slice(0, 300) }, 502); }
  await studioLog(env, "studio_ok", { step: "analyze", model: r.usedModel || env.CLAUDE_MODEL, components: Array.isArray(j.components) ? j.components.length : 0 });
  return json({ ...cleanAnalysis(j), usedModel: r.usedModel, truncated: !!r.truncated });
}

// Dựng MỘT trang HTML. spec: { page:{title,file,purpose,mode:"copy"|"new"}, pages:[{title,file}], components:[...], designMd, tokens, fonts, radius }
export async function studioBuild({ spec, env, files }) {
  const page = spec && spec.page && typeof spec.page === "object" ? spec.page : {};
  const title = String(page.title || "").trim().slice(0, 80);
  if (!title) return json({ error: "Thiếu tên trang cần tạo" }, 400);
  const file = sanitizeSiteFile(page.file || title, 1);
  const pages = (Array.isArray(spec.pages) ? spec.pages : []).slice(0, 12)
    .map((p, i) => ({ title: String((p && p.title) || "").slice(0, 80), file: sanitizeSiteFile((p && p.file) || (p && p.title), i + 1) }))
    .filter((p) => p.title);
  const comps = (Array.isArray(spec.components) ? spec.components : []).slice(0, 20).map((c) => ({
    id: String((c && c.id) || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 20),
    name: String((c && c.name) || "").slice(0, 60),
    type: STUDIO_TYPES.includes(c && c.type) ? c.type : "other",
    description: String((c && c.description) || "").slice(0, 400),
  })).filter((c) => c.name);
  const tokens = cleanTokens(spec.tokens);
  const fonts = { heading: cleanFont(spec.fonts && spec.fonts.heading, "Be Vietnam Pro"), body: cleanFont(spec.fonts && spec.fonts.body, "Be Vietnam Pro") };
  const copy = page.mode === "copy";
  const hasImg = files.some((f) => f.kind === "image");
  const user = [
    copy
      ? `Dựng lại CHÍNH XÁC trang gốc trong ảnh thành trang "${title}" (file ${file}). Giữ đúng chữ, màu, bố cục.`
      : `Tạo trang MỚI "${title}" (file ${file}) cùng phong cách với thiết kế gốc.`,
    !copy && page.purpose ? `Mục đích trang: ${String(page.purpose).slice(0, 300)}. Viết nội dung mới đúng mục đích, không chép nguyên văn nội dung trang gốc.` : "",
    comps.length
      ? `CÁC KHỐI ĐƯỢC CHỌN (dùng làm cấu trúc, đúng thứ tự từ trên xuống):\n${comps.map((c, i) => `${i + 1}. [${c.id}] ${c.name} (${c.type}): ${c.description}`).join("\n")}`
      : "Không chọn khối nào: tự dựng đủ thanh điều hướng, nội dung chính và chân trang theo DESIGN.md.",
    pages.length ? `Các trang của website (dùng đúng tên file cho menu): ${pages.map((p) => `${p.title} → ${p.file}`).join("; ")}.` : "",
    `DESIGN.md:\n${String(spec.designMd || "").slice(0, 4000)}`,
    `Bảng màu: ${JSON.stringify(tokens)}\nFont tiêu đề: ${fonts.heading}; font nội dung: ${fonts.body}; bo góc: ${cleanRadius(spec.radius)}.`,
    hasImg ? "Ảnh đính kèm là thiết kế gốc: bám vào đó để giữ đúng bố cục, chữ và màu của từng khối." : "",
  ].filter(Boolean).join("\n\n");

  const r = await callClaude(env, { system: [{ text: withAgentPersona(STUDIO_BUILD_SYSTEM, env), cache: true }], user, files, maxTokens: Number(env.MAX_TOKENS_UI) || 128000 });
  if (r.error) { await studioLog(env, "studio_error", { step: "build", page: file, detail: String(r.error).slice(0, 300) }); return json({ error: "Lỗi từ AI", detail: r.error }, 502); }
  const m = String(r.text || "").match(/<!doctype html[\s\S]*<\/html>/i);
  if (!m) { await studioLog(env, "studio_error", { step: "build", page: file, detail: "Không có HTML hoàn chỉnh" }); return json({ error: "AI chưa trả về trang HTML hoàn chỉnh, hãy thử lại", detail: String(r.text || "").slice(0, 300) }, 502); }
  await studioLog(env, "studio_ok", { step: "build", page: file, model: r.usedModel || env.CLAUDE_MODEL, bytes: m[0].length, truncated: !!r.truncated });
  return json({ file, title, html: m[0], truncated: !!r.truncated, usedModel: r.usedModel });
}