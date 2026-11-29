// Bộ dựng bố cục giao diện: từ cây JSON (không toạ độ) tự căn lề, khoảng cách và xuất SVG cho Figma.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

// Thiết kế giao diện: model chat vẽ SVG nhiều lớp có đặt tên, người dùng sao chép rồi dán vào Figma.
// ---------- Bố cục có cấu trúc (BEGIN) ----------
// Model chỉ mô tả KHỐI và bảng màu; máy chủ tự đặt toạ độ, căn lề, khoảng cách và vẽ SVG,
// nên không chồng lấn, khoảng cách đều, và mọi màn hình cùng dự án dùng chung một bộ token.
const LY_SIZE = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32, display: 40 };

const LY_LH = { display: 1.15, xxl: 1.2, xl: 1.25 };

const LY_ICONS = {
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.5 16.5L21 21",
  cart: "M3 4h2l2.4 10.2h9.2L19 8H6M9 20h.01M17 20h.01",
  user: "M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  heart: "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z",
  back: "M15 18l-6-6 6-6",
  menu: "M4 6h16M4 12h16M4 18h16",
  bell: "M18 16V11a6 6 0 0 0-12 0v5l-2 2h16zM10 21h4",
  plus: "M12 5v14M5 12h14",
  star: "M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.3 6.5 20.4l1-6.3L3 9.7l6.2-.9z",
  chevron: "M9 6l6 6-6 6",
  check: "M5 12l4 4 9-9",
  close: "M6 6l12 12M18 6L6 18",
  gift: "M4 10h16v10H4zM12 10v10M4 10V7h16v3",
  box: "M12 3l8 4.5v9L12 21l-8-4.5v-9z",
};

const LY_DEF = { bg: "#FFFFFF", surface: "#F4F5F7", text: "#111827", muted: "#6B7280", primary: "#1F3A8A", onPrimary: "#FFFFFF", accent: "#E11D48", border: "#E5E7EB" };

const LY_FONT = "Inter, Arial, sans-serif";

const lyNum = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };

const lySp = (v, d) => Math.round(lyNum(v, 0, 96, d) / 4) * 4;

const lyWeight = (v) => { const n = Number(v); return [400, 500, 600, 700].reduce((p, c) => (Math.abs(c - n) < Math.abs(p - n) ? c : p), 400); };

const lyEsc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const lyRound = (v) => Math.round(v * 10) / 10;

const lyId = (v, d) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || d;

export function lyTokens(raw) {
  let t = raw;
  if (typeof t === "string") { try { t = JSON.parse(t); } catch { t = null; } }
  const src = t && typeof t === "object" ? (t.colors && typeof t.colors === "object" ? t.colors : t) : {};
  const out = {};
  for (const k of Object.keys(LY_DEF)) {
    const v = String(src[k] || "").trim().toUpperCase();
    out[k] = /^#[0-9A-F]{6}$/.test(v) ? v : LY_DEF[k];
  }
  out.font = t && /^[A-Za-z0-9 ,\-]{3,80}$/.test(String(t.font || "")) ? String(t.font) : LY_FONT;
  return out;
}

const lyColor = (v, tk, d) => { const s = String(v || "").trim(); if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase(); return tk[s] || d; };

const lyFill = (v, tk) => (!v || v === "none" ? null : lyColor(v, tk, null));

// Ngắt dòng theo ước lượng độ rộng ký tự; mỗi dòng là một <text> riêng.
function lyWrap(s, w, size, weight) {
  const cw = size * (weight >= 600 ? 0.6 : 0.55);
  const max = Math.max(4, Math.floor(w / cw));
  const words = String(s || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines = []; let cur = "";
  for (let word of words) {
    while (word.length > max) { if (cur) { lines.push(cur); cur = ""; } lines.push(word.slice(0, max)); word = word.slice(max); }
    const next = cur ? cur + " " + word : word;
    if (next.length > max && cur) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur || !lines.length) lines.push(cur);
  return lines;
}

function lyTextStyle(n) {
  const size = LY_SIZE[n.size] || (Number.isFinite(Number(n.size)) ? lyNum(n.size, 10, 72, 16) : 16);
  const def = size >= 24 ? 700 : 400;
  return { size, weight: lyWeight(n.weight || def), lh: LY_LH[n.size] || 1.4 };
}

function lyRect(c, name, x, y, w, h, fill, rx, stroke) {
  const id = name ? ` id="${lyId(name, "Box")}"` : "";
  const f = fill ? `fill="${fill}"` : `fill="none"`;
  const st = stroke ? ` stroke="${stroke}" stroke-width="1"` : "";
  c.out.push(`<rect${id} x="${lyRound(x)}" y="${lyRound(y)}" width="${lyRound(w)}" height="${lyRound(h)}" rx="${rx || 0}" ${f}${st}/>`);
}

function lyIcon(c, name, x, y, size, color) {
  const d = LY_ICONS[name] || LY_ICONS.box;
  c.out.push(`<g id="Icon-${lyId(name, "box")}" transform="translate(${lyRound(x)} ${lyRound(y)}) scale(${lyRound(size / 24)})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></g>`);
}

function lyText(n, x, y, w, c, emit) {
  const st = lyTextStyle(n);
  const lines = lyWrap(n.s, w, st.size, st.weight);
  const L = st.size * st.lh;
  if (emit) {
    const anchor = n.align === "center" ? "middle" : n.align === "right" ? "end" : "start";
    const tx = anchor === "middle" ? x + w / 2 : anchor === "end" ? x + w : x;
    const fill = lyColor(n.color, c.tk, c.tk.text);
    lines.forEach((ln, i) => c.out.push(`<text x="${lyRound(tx)}" y="${lyRound(y + i * L + L / 2 + st.size * 0.35)}" font-family="${lyEsc(c.tk.font)}" font-size="${st.size}" font-weight="${st.weight}" fill="${fill}" text-anchor="${anchor}">${lyEsc(ln)}</text>`));
  }
  return lines.length * L;
}

function lyBtn(n, x, y, w, c, emit) {
  const h = lyNum(n.h, 36, 64, 48), v = n.variant || "primary", tk = c.tk;
  if (emit) {
    const bg = v === "primary" ? tk.primary : null;
    const txt = v === "primary" ? tk.onPrimary : tk.primary;
    lyRect(c, n.name || "Button", x, y, w, h, bg, 12, v === "outline" ? tk.primary : null);
    c.out.push(`<text x="${lyRound(x + w / 2)}" y="${lyRound(y + h / 2 + 16 * 0.35)}" font-family="${lyEsc(tk.font)}" font-size="16" font-weight="600" fill="${txt}" text-anchor="middle">${lyEsc(n.label || "")}</text>`);
  }
  return h;
}

function lyInput(n, x, y, w, c, emit) {
  const tk = c.tk, lab = n.label ? 20 : 0, h = lab + 48;
  if (emit) {
    if (n.label) c.out.push(`<text x="${lyRound(x)}" y="${lyRound(y + 15)}" font-family="${lyEsc(tk.font)}" font-size="14" font-weight="500" fill="${tk.text}">${lyEsc(n.label)}</text>`);
    lyRect(c, n.name || "Input", x, y + lab, w, 48, tk.bg, 12, tk.border);
    if (n.placeholder) c.out.push(`<text x="${lyRound(x + 16)}" y="${lyRound(y + lab + 24 + 16 * 0.35)}" font-family="${lyEsc(tk.font)}" font-size="16" font-weight="400" fill="${tk.muted}">${lyEsc(n.placeholder)}</text>`);
  }
  return h;
}

function lyImg(n, x, y, w, c, emit) {
  const h = lyNum(n.h, 40, 600, 160), tk = c.tk;
  if (emit) {
    const gid = `${c.sid}-grad-${++c.g}`;
    c.defs.push(`<linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${tk.primary}" stop-opacity="0.16"/><stop offset="1" stop-color="${tk.accent}" stop-opacity="0.1"/></linearGradient>`);
    lyRect(c, n.name || "Anh", x, y, w, h, `url(#${gid})`, lyNum(n.radius, 0, 48, 12), null);
    if (n.label) c.out.push(`<text x="${lyRound(x + w / 2)}" y="${lyRound(y + h / 2 + 14 * 0.35)}" font-family="${lyEsc(tk.font)}" font-size="14" font-weight="500" fill="${tk.muted}" text-anchor="middle">${lyEsc(n.label)}</text>`);
  }
  return h;
}

function lyNav(n, x, y, w, c, emit) {
  const h = 56, tk = c.tk;
  if (emit) {
    c.out.push(`<g id="${lyId(n.name, "Navbar")}">`);
    lyRect(c, null, x, y, w, h, tk.bg, 0);
    let tx = x + 16;
    if (n.left && n.left !== "none") { lyIcon(c, n.left === "menu" ? "menu" : "back", x + 16, y + 16, 24, tk.text); tx = x + 56; }
    const hasRight = n.right && n.right !== "none";
    const links = Array.isArray(n.links) ? n.links.slice(0, 6).map(String) : [];
    let rx = x + w - (hasRight ? 56 : 16);
    const linkParts = [];
    for (let i = links.length - 1; i >= 0; i--) { const lw = links[i].length * 14 * 0.55; rx -= lw; linkParts.unshift({ s: links[i], x: rx }); rx -= 24; }
    const maxTitle = (linkParts.length ? linkParts[0].x : x + w - 16) - tx - 16;
    if (n.title) c.out.push(`<text x="${lyRound(tx)}" y="${lyRound(y + 34.3)}" font-family="${lyEsc(tk.font)}" font-size="18" font-weight="600" fill="${tk.text}">${lyEsc(String(n.title).slice(0, Math.max(0, Math.floor(maxTitle / 9))))}</text>`);
    linkParts.forEach((l) => c.out.push(`<text x="${lyRound(l.x)}" y="${lyRound(y + 33)}" font-family="${lyEsc(tk.font)}" font-size="14" font-weight="500" fill="${tk.muted}">${lyEsc(l.s)}</text>`));
    if (hasRight) lyIcon(c, n.right, x + w - 40, y + 16, 24, tk.text);
    lyRect(c, null, x, y + h - 1, w, 1, tk.border, 0);
    c.out.push("</g>");
  }
  return h;
}

function lyAlign(align, inner, cw) { return align === "center" ? (inner - cw) / 2 : align === "end" ? inner - cw : 0; }

// Khối chứa: col (xếp dọc) hoặc row (xếp ngang). emit=false chỉ đo chiều cao.
function lyBox(n, x, y, w, c, emit, isCol, isRoot) {
  const tk = c.tk, pad = lySp(n.pad, 0), gap = lySp(n.gap, isCol ? 16 : 12);
  const kids = Array.isArray(n.children) ? n.children : [];
  const inner = w - 2 * pad;
  const fill = n.fill ? lyFill(n.fill, tk) : null;
  const hMin = lyNum(n.h, 0, 2000, 0);
  if (isCol) {
    let cy = y + pad;
    const items = kids.map((k, i) => {
      const bleed = isRoot && (k.full || k.t === "navbar");
      const cw = bleed ? c.W : Number.isFinite(Number(k.w)) ? lyNum(k.w, 8, inner, inner) : inner;
      const cx = bleed ? 0 : x + pad + lyAlign(n.align, inner, cw);
      const it = { k, cx, cy, cw, hk: lyNode(k, cx, cy, cw, c, false, false) };
      cy += it.hk + (i < kids.length - 1 ? gap : 0);
      return it;
    });
    const contentH = kids.length ? cy - (y + pad) : 0;
    const h = Math.max(hMin, contentH + 2 * pad);
    if (emit) {
      if (n.name) c.out.push(`<g id="${lyId(n.name, "Group")}">`);
      if (fill) lyRect(c, null, x, y, w, h, fill, lyNum(n.radius, 0, 48, 0), null);
      items.forEach((it) => lyNode(it.k, it.cx, it.cy, it.cw, c, true, false));
      if (n.name) c.out.push("</g>");
    }
    return h;
  }
  // row
  const fixed = kids.reduce((s, k) => s + (Number.isFinite(Number(k.w)) ? lyNum(k.w, 8, inner, 0) : 0), 0);
  const flex = kids.filter((k) => !Number.isFinite(Number(k.w))).length;
  const avail = Math.max(0, inner - fixed - gap * Math.max(0, kids.length - 1));
  const fw = flex ? avail / flex : 0;
  const widths = kids.map((k) => (Number.isFinite(Number(k.w)) ? lyNum(k.w, 8, inner, 0) : fw));
  const hs = kids.map((k, i) => lyNode(k, 0, 0, widths[i], c, false, false));
  const ch = Math.max(0, ...hs);
  const h = Math.max(hMin, ch + 2 * pad);
  if (emit) {
    if (n.name) c.out.push(`<g id="${lyId(n.name, "Group")}">`);
    if (fill) lyRect(c, null, x, y, w, h, fill, lyNum(n.radius, 0, 48, 0), null);
    let cx = x + pad;
    kids.forEach((k, i) => {
      const off = lyAlign(n.align === "center" ? "center" : n.align === "end" ? "end" : "start", ch, hs[i]);
      lyNode(k, cx, y + pad + off, widths[i], c, true, false);
      cx += widths[i] + gap;
    });
    if (n.name) c.out.push("</g>");
  }
  return h;
}

function lyNode(n, x, y, w, c, emit, isRoot) {
  n = n || {};
  switch (n.t) {
    case "text": return lyText(n, x, y, w, c, emit);
    case "icon": { const s = lyNum(n.size, 12, 96, 24); if (emit) lyIcon(c, n.name, x, y, s, lyColor(n.color, c.tk, c.tk.text)); return s; }
    case "btn": return lyBtn(n, x, y, w, c, emit);
    case "input": return lyInput(n, x, y, w, c, emit);
    case "img": return lyImg(n, x, y, w, c, emit);
    case "box": { const h = lyNum(n.h, 8, 800, 96); if (emit) lyRect(c, n.name, x, y, w, h, lyFill(n.fill, c.tk) || c.tk.surface, lyNum(n.radius, 0, 48, 12), null); return h; }
    case "space": return lyNum(n.h, 0, 200, 16);
    case "divider": if (emit) lyRect(c, null, x, y, w, 1, c.tk.border, 0, null); return 1;
    case "navbar": return lyNav(n, x, y, w, c, emit);
    case "row": return lyBox(n, x, y, w, c, emit, false, isRoot);
    default: return lyBox(n, x, y, w, c, emit, true, isRoot);
  }
}

// Vẽ một màn hình: nền, thanh trạng thái (mobile), nội dung, tab bar dưới đáy (mobile), vạch home.
export function lyRender(sc, o) {
  const plat = o.platform, W = o.W, mobile = plat !== "web", tk = o.tk;
  const sid = lyId(sc.id || sc.name, "Man-hinh-" + o.idx);
  const top = mobile ? 44 : 0;
  const tabs = mobile && Array.isArray(sc.tabbar) ? sc.tabbar.slice(0, 5) : [];
  const active = tabs.length ? Math.min(tabs.length - 1, lyNum(sc.active, 0, 99, 0)) : 0;
  const tabH = tabs.length ? 84 : 0;
  const rootW = plat === "web" ? Math.min(W, 1200) : W;
  const X0 = (W - rootW) / 2;
  const c = { tk, out: [], defs: [], g: 0, W, sid };
  const root = { t: "col", gap: lySp(sc.gap, 16), pad: mobile ? 16 : 0, align: "start", children: Array.isArray(sc.children) ? sc.children : [], name: "Noi-dung" };
  const contentH = lyBox(root, X0, top, rootW, c, false, true, true);
  const H = Math.round(o.fullPage ? top + contentH + 24 : Math.max(o.H0, top + contentH + tabH));
  c.out.length = 0;
  c.out.push(`<rect id="Background" x="0" y="0" width="${W}" height="${H}" fill="${tk.bg}"/>`);
  if (mobile) {
    c.out.push(`<g id="Status-Bar"><text x="24" y="27" font-family="${lyEsc(tk.font)}" font-size="14" font-weight="600" fill="${tk.text}">9:41</text><rect x="${W - 44}" y="17" width="22" height="11" rx="3" fill="none" stroke="${tk.text}"/><rect x="${W - 42}" y="19" width="16" height="7" rx="1.5" fill="${tk.text}"/></g>`);
  }
  lyBox(root, X0, top, rootW, c, true, true, true);
  if (tabs.length) {
    const ty = H - tabH, tw = W / tabs.length;
    c.out.push(`<g id="Tab-Bar">`);
    lyRect(c, null, 0, ty, W, tabH, tk.bg, 0, null);
    lyRect(c, null, 0, ty, W, 1, tk.border, 0, null);
    tabs.forEach((t, i) => {
      const on = i === active, col = on ? tk.primary : tk.muted, cx = tw * i + tw / 2;
      lyIcon(c, t && t.icon, cx - 12, ty + 12, 24, col);
      c.out.push(`<text x="${lyRound(cx)}" y="${lyRound(ty + 52)}" font-family="${lyEsc(tk.font)}" font-size="11" font-weight="${on ? 600 : 500}" fill="${col}" text-anchor="middle">${lyEsc((t && t.label) || "")}</text>`);
    });
    c.out.push("</g>");
  }
  if (mobile) lyRect(c, "Home-Indicator", (W - 134) / 2, H - 8, 134, 5, tk.text, 2.5, null);
  const defs = c.defs.length ? `<defs>${c.defs.join("")}</defs>` : "";
  const tokAttr = JSON.stringify(tk).replace(/&/g, "&amp;").replace(/'/g, "&#39;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" id="${sid}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-ark-tokens='${tokAttr}'>${defs}${c.out.join("")}</svg>`;
  return { svg, w: W, h: H };
}
