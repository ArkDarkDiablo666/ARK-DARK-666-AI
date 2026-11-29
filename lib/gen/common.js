// Tiện ích dùng chung: đọc/làm sạch file đính kèm và lịch sử, tách JSON từ câu trả lời của AI, làm sạch SVG.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

// Dòng "=== DELETE: duong/dan ===" do AI viết khi người dùng yêu cầu xóa file; tách chúng ra khỏi ghi chú.
export function takeDeletes(t) {
  const dels = [...new Set([...String(t).matchAll(/^[ \t]*=== DELETE: (.+?) ===[ \t]*$/gm)].map((m) => m[1].trim().replace(/\\/g, "/").replace(/^(\.?\/)+/, "")).filter(p => p && !p.split("/").includes("..") && !/^[a-z]:/i.test(p)))];
  return { dels, rest: String(t).replace(/^[ \t]*=== DELETE: .+? ===[ \t]*\r?\n?/gm, "").trim() };
}

export function parseFiles(text) {
  // File rỗng (vd. __init__.py): END FILE nằm ngay dòng kế tiếp, nên nhánh đầu của (?:...|...) phải thử trước
  const re = /^=== FILE: (.+?) ===\r?\n(?:=== END FILE ===|([\s\S]*?)\r?\n=== END FILE ===)/gm;
  const files = [];
  let first = -1, m;
  while ((m = re.exec(text)) !== null) {
    if (first === -1) first = m.index;
    const path = m[1].trim().replace(/^[/\\]+/, "").replace(/\\/g, "/");
    if (!path || path.split("/").includes("..")) continue;
    let content = m[2] ?? "";
    // phòng trường hợp model vẫn bọc fence
    const fence = content.match(/^```[^\n]*\n([\s\S]*?)\n```\s*$/);
    if (fence) content = fence[1];
    files.push({ path, content });
  }
  const rawNotes = (first === -1 ? "" : text.slice(0, first)).trim();
  const fresh = /^=== NEW PROJECT ===[ \t]*$/m.test(rawNotes);
  const { dels, rest } = takeDeletes(rawNotes.replace(/^=== NEW PROJECT ===[ \t]*\r?\n?/m, ""));
  const allDels = [...new Set([...dels, ...takeDeletes(text).dels])];   // AI đôi khi đặt DELETE sau khối FILE
  return { files, notes: rest, fresh, dels: allDels };
}

// Gọi Claude qua API chính thức hoặc qua gateway tương thích.
//   API_BASE_URL : mặc định https://api.anthropic.com/v1 (gateway: ví dụ https://api.xah.io/v1)
//   API_FORMAT   : "anthropic" (POST {base}/messages) hoặc "openai" (POST {base}/chat/completions)
export function toContent(text, files, openai) {
  const parts = [];
  for (const f of files || []) {
    if (f.kind === "image") parts.push(openai ? { type: "image_url", image_url: { url: `data:${f.mime};base64,${f.data}` } } : { type: "image", source: { type: "base64", media_type: f.mime, data: f.data } });
    else if (f.kind === "pdf") {
      if (!openai) parts.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: f.data } });
      // Định dạng OpenAI không nhận PDF gốc: dùng bản chữ do trình duyệt tách sẵn (không gồm hình)
      else if (f.text) parts.push({ type: "text", text: `--- FILE: ${f.name} (chữ trích từ PDF, không gồm hình) ---\n${f.text}\n--- END FILE ---` });
    }
    else if (f.kind === "text") parts.push({ type: "text", text: `--- FILE: ${f.name} ---\n${f.data}\n--- END FILE ---` });
  }
  parts.push({ type: "text", text: text || "(trống)" });
  return parts;
}

export function cleanFiles(a) {
  return (Array.isArray(a) ? a : []).map((f) => ({   // không cắt số file, không cắt dung lượng mỗi file
    kind: ["image", "pdf", "text"].includes(f.kind) ? f.kind : "text",
    name: String(f.name || "file").slice(0, 120),
    mime: String(f.mime || "image/jpeg").slice(0, 40),
    data: String(f.data || ""),
    text: f.kind === "pdf" ? String(f.text || "") : "",   // không cắt bớt   // bản chữ dự phòng của PDF (không giới hạn số trang)
  }));
}

export function cleanHistory(a, keep = 60) {
  return (Array.isArray(a) ? a : []).slice(-keep).filter((m) => m && (m.role === "user" || m.role === "assistant"))
    .map((m) => ({ role: m.role, content: String(m.text || "") }));   // không cắt bớt
}

export function cleanCodeFiles(a) {   // không cắt bớt nội dung từng file
  return (Array.isArray(a) ? a : []).map((f) => ({ path: String((f && f.path) || "file").slice(0, 120), content: String((f && f.content) || "") }));
}

export const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

// Nếu JSON bị cắt giữa chừng, giữ lại các cảnh đã hoàn chỉnh.
export function salvageScenes(text) {
  const i = text.indexOf("[", text.indexOf('"scenes"'));
  if (i === -1) return null;
  const scenes = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let k = i + 1; k < text.length; k++) {
    const c = text[k];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{") { if (depth++ === 0) start = k; }
    else if (c === "}" && --depth === 0) { try { scenes.push(JSON.parse(text.slice(start, k + 1))); } catch {} }
  }
  return scenes.length ? { title: "Video", scenes } : null;
}

// Nhặt các đối tượng hoàn chỉnh trong mảng "key" của JSON bị cắt giữa chừng.
export function salvageArray(text, key) {
  const k0 = text.indexOf(`"${key}"`);
  const i = k0 === -1 ? -1 : text.indexOf("[", k0);
  if (i === -1) return [];
  const out = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let k = i + 1; k < text.length; k++) {
    const c = text[k];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{") { if (depth++ === 0) start = k; }
    else if (c === "}" && --depth === 0) { try { out.push(JSON.parse(text.slice(start, k + 1))); } catch {} }
  }
  return out;
}

// Khi model vẽ bố cục (tokens + screens) bị cắt giữa chừng do hết token, đừng bỏ hết công sức đã làm:
// nhặt lại bảng màu (nếu đã viết xong) và các màn hình đã hoàn chỉnh trong mảng "screens", bỏ qua màn hình dở dang cuối cùng.
export function salvageLayout(text) {
  const screens = salvageArray(text, "screens");
  if (!screens.length) return null;
  let tokens = null;
  const tk0 = text.indexOf('"tokens"');
  const i = tk0 === -1 ? -1 : text.indexOf("{", tk0);
  if (i !== -1) {
    let depth = 0, inStr = false, esc = false;
    for (let k = i; k < text.length; k++) {
      const c = text[k];
      if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) { try { tokens = JSON.parse(text.slice(i, k + 1)); } catch {} break; }
    }
  }
  return { tokens, screens };
}

export function extractJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Không tìm thấy JSON trong phản hồi");
  return JSON.parse(text.slice(start, end + 1));
}

// Làm sạch SVG do model sinh ra: bỏ script, foreignObject, image, handler onxxx (mọi kiểu nháy), href ra ngoài.
export function sanitizeSvg(x) {
  return String(x)
    // <script> có thân, tự đóng (<script .../>) hoặc mở dở không đóng
    .replace(/<script\b[\s\S]*?(?:<\/script\s*>|\/>)/gi, "")
    .replace(/<\/?script\b[^>]*>?/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<image[\s\S]*?(\/>|<\/image>)/gi, "")
    // hoạt ảnh đổi href / on* thành mã độc: <animate|set attributeName="href|onxxx" ...>
    .replace(/<(animate|set)\b[^>]*\battributeName\s*=\s*["']?\s*(?:xlink:)?(?:href|on\w+)\b[^>]*>(?:\s*<\/\1\s*>)?/gi, "")
    // on*="..." (cả khi dính sau "/" như <svg/onload=...> hoặc sau dấu nháy)
    .replace(/(?<=[\s\/"'])on\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    // href / xlink:href: chỉ giữ liên kết nội bộ #id (có nháy hoặc KHÔNG nháy)
    .replace(/\s(?:href|xlink:href)\s*=\s*(?:(["'])\s*(?!#)[^"']*\1|(?!["'\s]*#)[^\s>]+)/gi, "")
    // url(javascript:...) trong style
    .replace(/url\(\s*([^)]*)\)/gi, (full, inner) => /^\s*(["']?)#[A-Za-z_][\w:.-]*\1\s*$/.test(inner) ? full : "none")
    .replace(/@import\s+(?:url\([^)]*\)|["'][^"']*["'])\s*;?/gi, "");
}
