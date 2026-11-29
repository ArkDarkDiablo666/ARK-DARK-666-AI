// Website nhiều trang, bộ màu/font, làm sạch SVG cho Figma.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

// ===== WEBSITE NHIỀU TRANG: chọn trang rồi sinh từng trang =====
const SITE_RE = /website|\bweb\b|trang web|nhiều trang|cả website|landing|shop|cửa hàng|blog|portfolio|sitemap|\bseo\b|thương mại điện tử|e-?commerce|bán hàng (online|trực tuyến)|trang (chủ|bán|giới thiệu|sản phẩm|tin tức|dịch vụ|liên hệ|khoá học|thực đơn|dự án|đặt (bàn|lịch|phòng|vé))/i;

const SITE_FORCE_RE = /website|nhiều trang|cả website|thêm trang|sitemap|\bseo\b/i;

// Tin nhắn là code dán vào (có chữ "website", "SEO", "blog"... bên trong code) thì KHÔNG phải yêu cầu tạo website mới
const looksLikeCode = (t) => { t = String(t || ""); return /```|=== FILE:/.test(t) || (t.match(/^\s*(import |export |const |let |var |function |async function |return |if \(|for \(|class |def |<\/?[a-z][^>]*>|\} ?(else|catch))/gim) || []).length >= 4; };

const escH = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function sanitizeFileName(title, i) {
  if (i === 0) return "index.html";
  let f = String(title || "").toLowerCase().trim()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // bỏ dấu tiếng Việt
    .replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return (f || "trang") + ".html";
}

// ===== Bộ màu, font, khung bố cục chung và làm sạch SVG để dán vào Figma ít lỗi =====
// Font Google Fonts miễn phí, có chữ tiếng Việt; Figma có sẵn toàn bộ Google Fonts nên không cần cài thêm.
// wf = hệ số rộng ký tự (ước lượng, nhân với font-size), w = các độ đậm font thật sự có.
const FONT_CHOICES = [
  { n: "Inter", t: "Sans", wf: 0.55, w: [400, 500, 600, 700] },
  { n: "Be Vietnam Pro", t: "Sans", wf: 0.58, w: [400, 500, 600, 700] },
  { n: "Roboto", t: "Sans", wf: 0.52, w: [400, 500, 700] },
  { n: "Open Sans", t: "Sans", wf: 0.55, w: [400, 500, 600, 700] },
  { n: "Montserrat", t: "Sans", wf: 0.62, w: [400, 500, 600, 700] },
  { n: "Nunito", t: "Sans", wf: 0.54, w: [400, 500, 600, 700] },
  { n: "Noto Sans", t: "Sans", wf: 0.56, w: [400, 500, 600, 700] },
  { n: "Lexend", t: "Sans", wf: 0.6, w: [400, 500, 600, 700] },
  { n: "Plus Jakarta Sans", t: "Sans", wf: 0.57, w: [400, 500, 600, 700] },
  { n: "Quicksand", t: "Sans", wf: 0.54, w: [400, 500, 600, 700] },
  { n: "Raleway", t: "Sans", wf: 0.56, w: [400, 500, 600, 700] },
  { n: "Work Sans", t: "Sans", wf: 0.57, w: [400, 500, 600, 700] },
  { n: "Source Sans 3", t: "Sans", wf: 0.5, w: [400, 500, 600, 700] },
  { n: "Barlow", t: "Sans", wf: 0.5, w: [400, 500, 600, 700] },
  { n: "Playfair Display", t: "Serif", wf: 0.55, w: [400, 500, 600, 700] },
  { n: "Lora", t: "Serif", wf: 0.54, w: [400, 500, 600, 700] },
  { n: "Merriweather", t: "Serif", wf: 0.6, w: [400, 700] },
  { n: "Roboto Slab", t: "Serif", wf: 0.56, w: [400, 500, 600, 700] },
];

const fontInfo = (n) => FONT_CHOICES.find((f) => f.n.toLowerCase() === String(n || "").toLowerCase()) || { n: String(n || "Inter"), t: "Sans", wf: 0.56, w: [400, 500, 600, 700] };

const FONT_NAME_OK = /^[A-Za-z0-9][A-Za-z0-9 ]{1,39}$/;

// Mỗi thành phần một màu. re = từ khoá nhận diện khi người dùng dán "tên: #mã" (đã bỏ dấu, chữ thường).
const PAL_FIELDS = [
  { k: "primary", l: "Chủ đạo (nút chính, link)", re: /\b(primary|chu dao|brand|main|chinh)\b/ },
  { k: "accent", l: "Nhấn phụ (huy hiệu, icon)", re: /\b(accent|nhan|secondary)\b/ },
  { k: "bg", l: "Nền trang", re: /\b(bg|background|nen)\b/ },
  { k: "surface", l: "Nền thẻ / khối nổi", re: /\b(surface|card|the|khoi)\b/ },
  { k: "text", l: "Chữ chính", re: /\b(text|chu chinh|ink)\b/ },
  { k: "muted", l: "Chữ phụ", re: /\b(muted|chu phu|phu chu|nhat)\b/ },
  { k: "border", l: "Viền / đường kẻ", re: /\b(border|vien|duong ke|line)\b/ },
  { k: "headerBg", l: "Nền Header", re: /\b(header|dau trang|nav|thanh dieu huong)\b/ },
  { k: "footerBg", l: "Nền Footer", re: /\b(footer|chan trang)\b/ },
  { k: "onPrimary", l: "Chữ trên nút chủ đạo", re: /\b(on ?primary|chu tren nut|chu nut|button text|btn text)\b/ },
];

// Thứ tự thử khớp tên (cụ thể trước, chung sau) để "nền header" không bị nhận nhầm thành "nền trang"
const PAL_MATCH_ORDER = ["onPrimary", "headerBg", "footerBg", "surface", "muted", "border", "text", "primary", "accent", "bg"];

function normHex(v) {
  v = String(v || "").trim();
  if (/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) v = "#" + v;
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return "";
  if (v.length === 4) v = "#" + [...v.slice(1)].map((c) => c + c).join("");
  return v.toLowerCase();
}

function mixG(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), ch = (p, sh) => (p >> sh) & 255;
  return "#" + [16, 8, 0].map((sh) => Math.round(ch(pa, sh) * (1 - t) + ch(pb, sh) * t).toString(16).padStart(2, "0")).join("");
}

function lumin(h) {
  const c = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function contrastRatio(a, b) { const x = lumin(a), y = lumin(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

// Đủ 10 thành phần: thành phần nào trống hoặc sai mã thì tự suy ra từ các màu còn lại
function normalizePalette(p) {
  p = p || {};
  const g = (k) => normHex(p[k]);
  const primary = g("primary") || "#2563eb", bg = g("bg") || "#ffffff", text = g("text") || "#0f172a";
  const surface = g("surface") || mixG(bg, text, 0.04);
  return {
    primary, accent: g("accent") || primary, bg, surface, text,
    muted: g("muted") || mixG(text, bg, 0.45),
    border: g("border") || mixG(text, bg, 0.85),
    headerBg: g("headerBg") || bg,
    footerBg: g("footerBg") || surface,
    onPrimary: g("onPrimary") || (contrastRatio("#ffffff", primary) >= contrastRatio("#111111", primary) ? "#ffffff" : "#111111"),
  };
}

// Danh sách màu người dùng dán: mỗi dòng "tên: #mã" (nhận tiếng Việt/Anh) hoặc chỉ mã (gán lần lượt theo thứ tự các thành phần)
function parsePaletteList(text) {
  const out = {}, order = PAL_FIELDS.map((f) => f.k);
  const plain = (x) => String(x).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
  let n = 0;
  String(text || "").split(/\r?\n|;/).forEach((line) => {
    const hexes = [...line.matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|\b[0-9a-f]{6}\b/gi)].map((m) => normHex(m[0])).filter(Boolean);
    if (!hexes.length) return;
    const name = plain(line.slice(0, line.search(/#[0-9a-f]{3,6}\b|\b[0-9a-f]{6}\b/i))).replace(/[:=\-–>]+/g, " ").trim();
    const key = name ? PAL_MATCH_ORDER.find((k) => PAL_FIELDS.find((f) => f.k === k).re.test(name)) : null;
    if (key) { out[key] = hexes[0]; n++; return; }
    hexes.forEach((h) => { const free = order.find((k) => !out[k]); if (free) { out[free] = h; n++; } });
  });
  return { pal: out, n };
}

// ---- Khung bố cục chung: cùng một khuôn số liệu cho mọi trang của một thiết bị ----
const LAYOUT_SPEC = {
  web: { W: 1440, container: 1200, margin: 120, cols: 12, gutter: 24, header: 80, hero: 640, pageHero: 280, sectionPad: 96, cta: 280, footer: 360, footerCols: 4, card: 16, cardPad: 24, btn: 48, btnR: 8, btnPx: 24, input: 48 },
  tablet: { W: 820, container: 724, margin: 48, cols: 8, gutter: 20, header: 72, hero: 560, pageHero: 240, sectionPad: 72, cta: 240, footer: 420, footerCols: 2, card: 16, cardPad: 20, btn: 48, btnR: 8, btnPx: 24, input: 48 },
  mobile: { W: 390, container: 350, margin: 20, cols: 4, gutter: 16, header: 64, hero: 520, pageHero: 200, sectionPad: 56, cta: 260, footer: 520, footerCols: 1, card: 12, cardPad: 16, btn: 48, btnR: 8, btnPx: 20, input: 48 },
};

// ---- Làm sạch SVG trước khi dán vào Figma: bỏ/đổi những thứ Figma nhập hay lỗi ----
const NAMED_COLORS = { white: "#ffffff", black: "#000000", red: "#ff0000", gray: "#808080", grey: "#808080", transparent: "none" };

function figmaSafe(svg) {
  let s = String(svg);
  s = s.replace(/<(style|filter|mask|pattern|marker|symbol)\b[\s\S]*?<\/\1\s*>/gi, "");
  s = s.replace(/\s(?:filter|mask)\s*=\s*"[^"]*"/gi, "");
  const ids = new Set([...s.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  s = s.replace(/\b(fill|stroke)="url\(#([^)]+)\)"/g, (m, a, id) => (ids.has(id) ? m : `${a}="${a === "fill" ? "#e2e8f0" : "none"}"`));   // tham chiếu tới thứ đã bị bỏ
  s = s.replace(/<[a-zA-Z][^<>]*>/g, (tag0) => {
    let tag = tag0;
    tag = tag.replace(/\sstyle="([^"]*)"/i, (m, css) => {   // style="..." → thuộc tính thường
      const keep = ["fill", "stroke", "stroke-width", "opacity", "fill-opacity", "stroke-opacity", "font-size", "font-weight", "font-family", "text-anchor"];
      let add = "";
      css.split(";").forEach((d) => {
        const i = d.indexOf(":"); if (i < 0) return;
        const k = d.slice(0, i).trim().toLowerCase(), v = d.slice(i + 1).trim().replace(/"/g, "'");
        if (keep.includes(k) && v && !new RegExp("\\s" + k + "=").test(tag0)) add += ` ${k}="${v}"`;
      });
      return add;
    });
    tag = tag.replace(/\s(?:class|dominant-baseline|alignment-baseline|textLength|lengthAdjust|vector-effect|paint-order|mix-blend-mode|shape-rendering|text-rendering)="[^"]*"/gi, "");
    tag = tag.replace(/\s(fill|stroke|stop-color|flood-color)="rgba?\(([^)]*)\)"/gi, (m, attr, inner) => {   // rgba()/rgb() → hex + opacity
      const parts = inner.split(/[,\s/]+/).filter(Boolean);
      const rgb = parts.slice(0, 3).map((x) => (x.endsWith("%") ? parseFloat(x) * 2.55 : parseFloat(x)));
      if (rgb.length < 3 || rgb.some((x) => !isFinite(x))) return ` ${attr}="${/stop|flood/i.test(attr) ? "#000000" : "none"}"`;
      const hex = "#" + rgb.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
      let a = parts[3] == null ? 1 : parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
      a = isFinite(a) ? Math.max(0, Math.min(1, a)) : 1;
      const op = { fill: "fill-opacity", stroke: "stroke-opacity", "stop-color": "stop-opacity" }[attr.toLowerCase()];
      return ` ${attr}="${hex}"` + (op && a < 1 && !new RegExp("\\s" + op + "=").test(tag0) ? ` ${op}="${+a.toFixed(3)}"` : "");
    });
    tag = tag.replace(/\s(fill|stroke)="currentColor"/gi, ' $1="#111111"');
    tag = tag.replace(/\s(fill|stroke|stop-color)="([a-z]+)"/gi, (m, a, name) => (NAMED_COLORS[name.toLowerCase()] ? ` ${a}="${NAMED_COLORS[name.toLowerCase()]}"` : m));
    return tag;
  });
  return s;
}

// Ép font và độ đậm theo lựa chọn của người dùng: chữ từ 22px là font tiêu đề, còn lại là font nội dung
function applyFonts(svg, fonts) {
  if (!fonts) return svg;
  const hf = fontInfo(fonts.heading), bf = fontInfo(fonts.body);
  return String(svg).replace(/<text\b[^>]*>/gi, (tag) => {
    if (/\bid="Nhan-/.test(tag)) return tag;
    const size = parseFloat((tag.match(/\bfont-size="([\d.]+)/) || [])[1]) || 16;
    const f = size >= 22 ? hf : bf;
    const wt = parseInt((tag.match(/\bfont-weight="(\d+)/) || [])[1], 10) || 400;
    const nw = f.w.reduce((a, b) => (Math.abs(b - wt) < Math.abs(a - wt) ? b : a));
    const fam = `font-family="${f.n}, Arial, sans-serif"`;
    tag = /\bfont-family="[^"]*"/.test(tag) ? tag.replace(/\bfont-family="[^"]*"/, fam) : tag.replace(/<text\b/, "<text " + fam);
    return /\bfont-weight="[^"]*"/.test(tag) ? tag.replace(/\bfont-weight="[^"]*"/, `font-weight="${nw}"`) : tag;
  });
}

// ---- Header và Footer dùng chung: lấy từ trang đầu, chèn nguyên văn vào các trang sau ----
const vbOf = (svg) => { const vb = (String(svg).match(/viewBox\s*=\s*"([^"]+)"/i) || [])[1], p = vb ? vb.trim().split(/[\s,]+/).map(Number) : []; return { w: p[2] > 0 ? p[2] : 0, h: p[3] > 0 ? p[3] : 0 }; };

function findTopGroup(svg, name) {
  const m = new RegExp('<g\\b[^>]*\\bid="' + name + '(?:[-_][^"]*)?"[^>]*>', "i").exec(svg);
  if (!m) return null;
  const re = /<g\b[^>]*?(\/?)>|<\/g\s*>/gi; re.lastIndex = m.index;
  let depth = 0, t;
  while ((t = re.exec(svg))) {
    if (t[0][1] === "/") depth--; else if (!t[1]) depth++;
    if (depth === 0) return { start: m.index, end: re.lastIndex, markup: svg.slice(m.index, re.lastIndex) };
  }
  return null;
}

function usedDefs(markup, svg) {   // chỉ lấy gradient mà khối thật sự dùng, tránh trùng id
  const out = []; const seen = new Set();
  const grab = (txt) => [...txt.matchAll(/url\(\s*#([^)\s]+)\s*\)/g)].forEach((m) => {
    if (seen.has(m[1])) return; seen.add(m[1]);
    const e = m[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const d = new RegExp('<(linearGradient|radialGradient)\\b[^>]*\\bid="' + e + '"[\\s\\S]*?<\\/\\1>', "i").exec(svg);
    if (d) { out.push(d[0]); grab(d[0]); }
  });
  grab(markup);
  return out.join("");
}

function prefixIdsG(inner, pre) {
  const ref = new Set([...inner.matchAll(/url\(\s*#([^)\s]+)\s*\)/g)].map((m) => m[1]).concat([...inner.matchAll(/href\s*=\s*"#([^"]+)"/g)].map((m) => m[1])));
  ref.forEach((id) => {
    const e = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    inner = inner.replace(new RegExp('id="' + e + '"', "g"), 'id="' + pre + id + '"').replace(new RegExp("url\\(\\s*#" + e + "\\s*\\)", "g"), "url(#" + pre + id + ")").replace(new RegExp('href="#' + e + '"', "g"), 'href="#' + pre + id + '"');
  });
  return inner;
}

function measureGroup(markup, defs, w, h) {   // đo hộp bao thật của khối bằng trình duyệt
  const host = document.createElement("div");
  host.style.cssText = "position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none";
  host.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${markup}</svg>`;
  document.body.appendChild(host);
  try { const g = host.querySelector("svg > g"); if (!g) return null; const b = g.getBBox(); return { y: b.y, h: b.height }; }
  catch { return null; } finally { host.remove(); }
}

function captureHF(svg) {
  try {
    const { w, h } = vbOf(svg), H = findTopGroup(svg, "Header"), F = findTopGroup(svg, "Footer");
    if (!w || !h || !H || !F) return null;
    const dH = usedDefs(H.markup, svg), dF = usedDefs(F.markup, svg);
    const hb = measureGroup(H.markup, dH, w, h), fb = measureGroup(F.markup, dF, w, h);
    if (!hb || !fb) return null;
    const headerH = Math.ceil(hb.y + hb.h), footerH = Math.ceil(fb.h), footerBottom = fb.y + fb.h;
    if (!(hb.y <= 4 && headerH >= 40 && headerH <= 200 && footerH >= 120 && footerH <= h * 0.6 && Math.abs(footerBottom - h) <= 8)) return null;
    return { w, defs: dH + dF, header: H.markup, footer: F.markup, headerH, footerH, footerBottom };
  } catch { return null; }
}

function injectHF(svg, ref) {
  try {
    const { w, h } = vbOf(svg);
    if (!ref || !w || !h || Math.abs(w - ref.w) > 2) return svg;
    let out = String(svg);
    ["Header", "Footer"].forEach((nm) => { const g = findTopGroup(out, nm); if (g) out = out.slice(0, g.start) + out.slice(g.end); });   // bỏ bản AI tự vẽ (nếu có)
    const dy = Math.round(h - ref.footerBottom);
    const body = prefixIdsG(ref.defs + ref.header + `<g id="Footer-Wrap" transform="translate(0 ${dy})">${ref.footer}</g>`, "hf-");
    return out.replace(/<\/svg>\s*$/i, () => body + "</svg>");
  } catch { return svg; }
}

const PALETTE_PRESETS = [
  { id: "auto", label: "Tự động theo yêu cầu", palette: null },
  { id: "gaming", label: "Đen - đỏ (gaming)", palette: { primary: "#e11d2e", accent: "#ff4d4d", bg: "#0b0b0c", text: "#f5f5f5" } },
  { id: "navy", label: "Xanh navy chuyên nghiệp", palette: { primary: "#1e3a8a", accent: "#2563eb", bg: "#f8fafc", text: "#0f172a" } },
  { id: "orange", label: "Cam - trắng năng động", palette: { primary: "#f97316", accent: "#fb923c", bg: "#ffffff", text: "#1e293b" } },
  { id: "green", label: "Xanh lá tự nhiên", palette: { primary: "#15803d", accent: "#22c55e", bg: "#f7fdf8", text: "#14231a" } },
  { id: "purple", label: "Tím hiện đại", palette: { primary: "#6d28d9", accent: "#a78bfa", bg: "#faf9ff", text: "#1e1b4b" } },
  { id: "gold", label: "Đen - vàng sang trọng", palette: { primary: "#d4a017", accent: "#fde68a", bg: "#111111", text: "#f5f5f5" } },
  { id: "mono", label: "Đơn sắc tối giản", palette: { primary: "#111827", accent: "#6b7280", bg: "#ffffff", text: "#111827" } },
];

const STYLE_OPTIONS = ["Tự động theo yêu cầu", "Hiện đại tối giản", "Doanh nghiệp chuyên nghiệp", "Thương mại năng động", "Gaming mạnh mẽ", "Thân thiện, gần gũi", "Sang trọng"];

const CSS_FRAMEWORKS = [
  { id: "tailwind", label: "Tailwind CSS (khuyên dùng, qua CDN)" },
  { id: "css", label: "CSS thuần (AI tự viết style.css)" },
  { id: "bootstrap", label: "Bootstrap 5 (qua CDN)" },
];

// Hiện bảng chọn trang, phong cách, bảng màu, SEO. Trả về lựa chọn hoặc null nếu huỷ
function pickPages(plan) {
  return new Promise((resolve) => {
    const custom = []; // trang người dùng tự thêm, mỗi phần tử {title, file, purpose}
    const planFont = (FONT_CHOICES.find((f) => f.n.toLowerCase() === String(plan.font || "").toLowerCase()) || {}).n || "Inter";
    const fontOpts = (sel) => ["Sans", "Serif"].map((t) => `<optgroup label="${t === "Sans" ? "Không chân (sans-serif)" : "Có chân (serif)"}">${FONT_CHOICES.filter((f) => f.t === t).map((f) => `<option${f.n === sel ? " selected" : ""}>${escH(f.n)}</option>`).join("")}</optgroup>`).join("");
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);backdrop-filter:blur(4px);display:grid;place-items:center;padding:16px";
    box.innerHTML = `<div style="background:var(--surface);color:var(--ink);border:1px solid var(--line);box-shadow:0 24px 60px rgba(0,0,0,.45);padding:24px;border-radius:20px;max-width:620px;width:100%;max-height:86vh;overflow:auto;font:inherit">
      <h1 style="font-size:22px;margin:0 0 4px">${escH(plan.name)}</h1>
      <p class="lead" style="margin:0 0 18px">${escH(plan.type || "")}${plan.type ? " · " : ""}${escH(plan.style)}</p>
      <label style="margin-bottom:6px">Các trang đề xuất</label>
      <div id="spList" style="display:flex;flex-direction:column;gap:2px;margin-bottom:4px">${plan.pages.map((p, i) => `<label style="display:flex;gap:10px;align-items:flex-start;font-weight:400;padding:10px 4px;border-bottom:1px solid var(--line);margin:0">
        <input type="checkbox" value="${i}" ${p.required ? "checked" : ""} style="width:auto;margin-top:3px">
        <span><b>${escH(p.title)}</b> <span class="hint" style="display:inline">(${escH(p.file)})</span><br>
        <span class="hint">${escH(p.purpose)}</span>
        ${p.keywords ? `<br><span class="hint" style="color:var(--accent)">Từ khoá: ${escH(p.keywords)}</span>` : ""}</span></label>`).join("")}</div>
      <div id="spCustomList"></div>
      <div style="display:flex;gap:8px;margin:12px 0 18px">
        <input id="spAddTitle" type="text" placeholder="Tên trang muốn thêm, ví dụ Tuyển dụng" style="margin:0">
        <button id="spAddBtn" type="button" class="ghost" style="white-space:nowrap">+ Thêm trang</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
        <div><label>Phong cách</label><select id="spStyle">${STYLE_OPTIONS.map((s) => `<option>${escH(s)}</option>`).join("")}</select></div>
        <div><label>Bộ màu có sẵn</label><select id="spPal">${PALETTE_PRESETS.map((p) => `<option value="${p.id}">${escH(p.label)}</option>`).join("")}</select></div>
      </div>
      <div style="margin-top:14px"><label>Framework CSS</label><select id="spCss">${CSS_FRAMEWORKS.map((f) => `<option value="${f.id}">${escH(f.label)}</option>`).join("")}</select></div>
      <div style="margin-top:18px">
        <label>Màu từng thành phần (bấm ô màu hoặc gõ mã hex)</label>
        <div id="spPalGrid" style="display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin-top:6px"></div>
        <details style="margin-top:10px"><summary style="cursor:pointer">Dán danh sách màu</summary>
          <textarea id="spPalList" rows="5" spellcheck="false" style="margin-top:8px" placeholder="Mỗi dòng một màu, gán theo thứ tự các ô trên:&#10;#e11d2e&#10;#ff4d4d&#10;#0b0b0c&#10;&#10;Hoặc ghi tên thành phần cho chắc:&#10;Chủ đạo: #e11d2e&#10;Nền header: #111111&#10;Chữ chính: #f5f5f5"></textarea>
          <div style="display:flex;gap:10px;align-items:center;margin-top:6px"><button id="spPalApply" type="button" class="ghost">Áp dụng danh sách</button><span id="spPalMsg" class="hint" style="margin:0"></span></div>
        </details>
        <p id="spPalWarn" class="hint" style="margin:8px 0 0;color:#c77700"></p>
      </div>
      <div style="margin-top:18px">
        <label>Font chữ (Google Fonts miễn phí, có tiếng Việt, Figma có sẵn)</label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin-top:6px">
          <div><div class="hint" style="margin:0 0 2px">Tiêu đề</div><select id="spFontH">${fontOpts(planFont)}</select><input id="spFontHC" type="text" maxlength="40" placeholder="Hoặc gõ tên Google Font khác" style="margin:6px 0 0"></div>
          <div><div class="hint" style="margin:0 0 2px">Nội dung</div><select id="spFontB">${fontOpts(planFont)}</select><input id="spFontBC" type="text" maxlength="40" placeholder="Hoặc gõ tên Google Font khác" style="margin:6px 0 0"></div>
        </div>
        <p class="hint" style="margin-top:6px">Font tự gõ phải đúng tên trên fonts.google.com và có chữ tiếng Việt, nếu không Figma sẽ báo thiếu font.</p>
      </div>
      <label style="display:flex;gap:8px;align-items:center;font-weight:400;margin-top:16px"><input type="checkbox" id="spSeo" checked style="width:auto;margin:0"> Tạo robots.txt và sitemap.xml (cần domain thật bên dưới)</label>
      <div style="margin-top:14px"><label>Domain thật đã có, nếu có (dùng cho canonical và sitemap)</label><input id="spUrl" type="text" placeholder="vd: https://cuahangcuaban.com" style="margin:0"></div>
      <div style="margin-top:20px;display:flex;gap:10px;justify-content:flex-end">
        <button id="spNo" type="button" class="ghost">Huỷ</button>
        <button id="spOk" type="button" class="primary">Tạo các trang đã chọn</button>
      </div></div>`;
    document.body.appendChild(box);
    const selPal = box.querySelector("#spPal"), selStyle = box.querySelector("#spStyle");
    const custList = box.querySelector("#spCustomList");
    const renderCustom = () => {
      custList.innerHTML = custom.map((p, i) => `<label style="display:flex;gap:10px;align-items:center;font-weight:400;padding:10px 4px;border-bottom:1px solid var(--line);margin:0">
        <input type="checkbox" checked data-c="${i}" style="width:auto;margin:0">
        <span><b>${escH(p.title)}</b> <span class="hint" style="display:inline">(${escH(p.file)})</span> <span class="hint">— tự thêm</span></span></label>`).join("");
    };
    box.querySelector("#spAddBtn").onclick = () => {
      const inp = box.querySelector("#spAddTitle"), title = inp.value.trim();
      if (!title) return;
      const n = plan.pages.length + custom.length;
      custom.push({ file: sanitizeFileName(title, n), title, purpose: "Trang do người dùng tự thêm: " + title, required: true });
      inp.value = ""; renderCustom();
    };
    box.querySelector("#spAddTitle").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); box.querySelector("#spAddBtn").click(); } });
    // ----- Bộ màu từng thành phần: ô màu + mã hex, dán danh sách, cảnh báo tương phản -----
    const grid = box.querySelector("#spPalGrid"), warnEl = box.querySelector("#spPalWarn");
    grid.innerHTML = PAL_FIELDS.map((f) => `<div style="display:flex;gap:8px;align-items:center"><input type="color" data-c="${f.k}" aria-label="${escH(f.l)}" style="width:36px;height:36px;padding:2px;flex:none;margin:0"><div style="flex:1;min-width:0"><div class="hint" style="margin:0 0 2px">${escH(f.l)}</div><input type="text" data-h="${f.k}" maxlength="7" spellcheck="false" style="margin:0"></div></div>`).join("");
    const hexIn = (k) => grid.querySelector(`[data-h="${k}"]`), colIn = (k) => grid.querySelector(`[data-c="${k}"]`);
    const readPal = () => { const o = {}; PAL_FIELDS.forEach((f) => { const v = normHex(hexIn(f.k).value); if (v) o[f.k] = v; }); return o; };
    const check = () => {
      const msgs = [];
      PAL_FIELDS.forEach((f) => { const raw = hexIn(f.k).value.trim(), bad = raw && !normHex(raw); hexIn(f.k).style.borderColor = bad ? "#e11d2e" : ""; if (bad) msgs.push(`${f.l}: mã màu chưa hợp lệ (ví dụ #1e3a8a), sẽ tự suy ra từ các màu còn lại`); });
      const n = normalizePalette(readPal());
      [["text", "bg", "Chữ chính trên nền trang", 4.5], ["text", "surface", "Chữ chính trên nền thẻ", 4.5], ["onPrimary", "primary", "Chữ trên nút chủ đạo", 4.5], ["muted", "bg", "Chữ phụ trên nền trang", 3]].forEach(([a, b, l, min]) => {
        const r = contrastRatio(n[a], n[b]);
        if (r < min) msgs.push(`${l}: tương phản ${r.toFixed(1)}:1, nên từ ${min}:1 để dễ đọc`);
      });
      warnEl.innerHTML = msgs.map((m) => "• " + escH(m)).join("<br>");
    };
    const setPal = (pal, fillAll) => {
      const n = normalizePalette(pal);
      PAL_FIELDS.forEach((f) => { if (fillAll || (pal && pal[f.k])) { hexIn(f.k).value = n[f.k]; colIn(f.k).value = n[f.k]; } });
      check();
    };
    grid.addEventListener("input", (e) => {
      const t = e.target;
      if (t.dataset.c) hexIn(t.dataset.c).value = t.value;
      else if (t.dataset.h) { const v = normHex(t.value); if (v) colIn(t.dataset.h).value = v; }
      check();
    });
    const presetPal = () => (PALETTE_PRESETS.find((p) => p.id === selPal.value) || {}).palette || plan.palette;
    selPal.onchange = () => setPal(presetPal(), true);
    setPal(presetPal(), true);
    box.querySelector("#spPalApply").onclick = () => {
      const r = parsePaletteList(box.querySelector("#spPalList").value);
      box.querySelector("#spPalMsg").textContent = r.n ? `Đã áp dụng ${r.n} màu.` : "Không thấy mã màu nào (ví dụ #e11d2e).";
      if (r.n) setPal(r.pal, false);
    };
    const pickFont = (sid, cid) => { const c = box.querySelector(cid).value.trim(); return FONT_NAME_OK.test(c) ? c : box.querySelector(sid).value; };
    const closeOnBackdrop = (e) => { if (e.target === box) done(null); };
    box.addEventListener("mousedown", closeOnBackdrop);
    const onKey = (e) => { if (e.key === "Escape") done(null); };
    document.addEventListener("keydown", onKey);
    const done = (val) => { document.removeEventListener("keydown", onKey); box.remove(); resolve(val); };
    box.querySelector("#spNo").onclick = () => done(null);
    box.querySelector("#spOk").onclick = () => {
      const fromPlan = [...box.querySelectorAll("#spList input[type=checkbox]:checked")].map((c) => plan.pages[Number(c.value)]).filter(Boolean);
      const fromCustom = [...box.querySelectorAll("#spCustomList input[type=checkbox]:checked")].map((c) => custom[Number(c.dataset.c)]).filter(Boolean);
      const pages = [...fromPlan, ...fromCustom];
      const preset = PALETTE_PRESETS.find((p) => p.id === selPal.value);
      const urlVal = box.querySelector("#spUrl").value.trim();
      done({
        pages,
        style: selStyle.value === STYLE_OPTIONS[0] ? null : selStyle.value,
        palette: normalizePalette(readPal()),
        fonts: { heading: pickFont("#spFontH", "#spFontHC"), body: pickFont("#spFontB", "#spFontBC") },
        cssFramework: box.querySelector("#spCss").value,
        seo: box.querySelector("#spSeo").checked && !!urlVal,
        baseUrl: urlVal,
      });
    };
  });
}


// runSiteFlow() đã chuyển vào trong IIFE phía trên (nó cần dùng setBusy/setStatus/post/$/attach/files/
// mergeFiles/renderFiles/showCode — các biến/hàm chỉ tồn tại trong closure đó).
