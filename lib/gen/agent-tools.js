import { effectiveToolIds } from './agent-default-functions.js'; // ARK_INTEGRATED_V14
import {ARK80_TOOLS,mapLimit} from "./agent-v80.js";
import {ARK86_TOOLS} from "./agent-v86.js";
import { AGENT_VERIFICATION_TOOLS } from './agent-verification-tools.js';
import { ARK_MEMORY_TOOLS } from "./ark-memory-tools.js"; // ARK_MEMORY_TOOLS_REGISTER_V13
import { FIGMA_LIVE_TOOLS } from "./figma-live-tools.js";

// Công cụ mở rộng, skill, điều phối nhiều agent và công cụ tuỳ biến (webhook) cho agent.js.
// Không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).
// Mỗi công cụ cùng dạng với AGENT_TOOLS_ALL trong agent.js: { name, label, props, req, description, show, run(args, ctx), enabled?(ctx), timeoutMs? }

import { safeUrl } from "./web.js";
import { skillsFor, delegatesFor, listCustomTools, logRun, listSkillFiles, readSkillFile } from "./agents.js";
import { CONNECTOR_TOOLS } from "./connector-tools.js";
import { FIGMA_EDIT_TOOL, FIGMA_EDIT_STATUS_TOOL } from "./figma-edit-tool.js";
import { DYNAMIC_CONNECTOR_TOOLS } from "./dynamic-connector-tools.js";

const csvList = (v) => String(v || "").split(",").map((s) => s.trim()).filter(Boolean);
const withTimeout = async (ms, fn) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { return await fn(c.signal); } finally { clearTimeout(t); } };

// ---------- Công cụ có sẵn thêm ----------
const WX = { 0: "trời quang", 1: "gần như quang", 2: "có mây rải rác", 3: "nhiều mây", 45: "sương mù", 48: "sương mù đóng băng", 51: "mưa phùn nhẹ", 53: "mưa phùn", 55: "mưa phùn dày", 61: "mưa nhẹ", 63: "mưa vừa", 65: "mưa to", 71: "tuyết nhẹ", 73: "tuyết", 75: "tuyết dày", 80: "mưa rào nhẹ", 81: "mưa rào", 82: "mưa rào lớn", 95: "dông", 96: "dông kèm mưa đá", 99: "dông kèm mưa đá lớn" };

function jsonPath(obj, path) {
  const parts = String(path || "").split(/\.|\[(\d+)\]/).filter((x) => x !== undefined && x !== "");
  let cur = obj;
  for (const p of parts) { if (cur == null || typeof cur !== "object" || !Object.hasOwn(cur, p)) return undefined; cur = cur[p]; }
  return cur;
}

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64enc = (s) => { const u = new TextEncoder().encode(s); let bin = ""; for (const b of u) bin += String.fromCharCode(b); return btoa(bin); };
const b64dec = (s) => { const bin = atob(s.replace(/\s+/g, "")); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); };

export const EXTRA_TOOLS = [
  { name: "weather", label: "Thời tiết", props: { place: { type: "string", description: "Tên thành phố hoặc địa danh, ví dụ Cần Thơ" } }, req: ["place"],
    description: "Thời tiết hiện tại và dự báo 3 ngày của một địa điểm (nguồn Open-Meteo, không cần khoá).",
    show: (a) => String(a.place || "").slice(0, 80),
    run: async (a) => {
      try {
        return await withTimeout(8000, async (signal) => {
          const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=vi&name=${encodeURIComponent(String(a.place || "").slice(0, 100))}`, { signal })).json();
          const p = g.results && g.results[0]; if (!p) return "Không tìm thấy địa điểm này.";
          const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=3&timezone=auto`, { signal })).json();
          const c = w.current || {}, d = w.daily || {};
          const days = (d.time || []).map((t, i) => `${t}: ${d.temperature_2m_min[i]}–${d.temperature_2m_max[i]}°C, mưa ${d.precipitation_sum[i]} mm`).join("; ");
          return `${p.name}, ${p.country || ""} — hiện tại ${c.temperature_2m}°C, ${WX[c.weather_code] || "mã " + c.weather_code}, ẩm ${c.relative_humidity_2m}%, gió ${c.wind_speed_10m} km/h. Dự báo: ${days}.`;
        });
      } catch { return "Dịch vụ thời tiết không phản hồi."; }
    } },
  { name: "json_query", label: "Truy vấn JSON", props: { json: { type: "string", description: "Chuỗi JSON" }, path: { type: "string", description: "Đường dẫn, ví dụ data.items[0].name (bỏ trống = toàn bộ)" } }, req: ["json"],
    description: "Lấy một giá trị trong chuỗi JSON theo đường dẫn, hoặc kiểm tra JSON có hợp lệ không.",
    show: (a) => String(a.path || "(gốc)").slice(0, 80),
    run: async (a) => { let o; try { o = JSON.parse(String(a.json || "")); } catch (e) { return "JSON không hợp lệ: " + e.message; } const v = a.path ? jsonPath(o, a.path) : o; return v === undefined ? "Không có giá trị ở đường dẫn này." : typeof v === "string" ? v : JSON.stringify(v, null, 2); } },
  { name: "hash_text", label: "Băm văn bản", props: { text: { type: "string", description: "Văn bản cần băm" }, algo: { type: "string", description: "sha-1, sha-256 (mặc định), sha-384 hoặc sha-512" } }, req: ["text"],
    description: "Tính mã băm chính xác của một đoạn văn bản.",
    show: (a) => String(a.algo || "sha-256"),
    run: async (a) => { const al = ["sha-1", "sha-256", "sha-384", "sha-512"].includes(String(a.algo || "").toLowerCase()) ? String(a.algo).toUpperCase() : "SHA-256"; return `${al}: ${toHex(await crypto.subtle.digest(al, new TextEncoder().encode(String(a.text || ""))))}`; } },
  { name: "encode_decode", label: "Mã hoá / giải mã", props: { mode: { type: "string", description: "base64_encode, base64_decode, url_encode, url_decode hoặc hex_encode" }, text: { type: "string", description: "Văn bản đầu vào" } }, req: ["mode", "text"],
    description: "Mã hoá hoặc giải mã chính xác base64, URL, hex.",
    show: (a) => String(a.mode || ""),
    run: async (a) => { const t = String(a.text || ""); try { switch (a.mode) { case "base64_encode": return b64enc(t); case "base64_decode": return b64dec(t); case "url_encode": return encodeURIComponent(t); case "url_decode": return decodeURIComponent(t); case "hex_encode": return toHex(new TextEncoder().encode(t)); default: return "Chế độ không hỗ trợ."; } } catch (e) { return "Lỗi: " + e.message; } } },
  { name: "news_search", label: "Tin tức mới", props: { q: { type: "string", description: "Từ khoá tin tức" }, lang: { type: "string", description: "vi (mặc định) hoặc en" } }, req: ["q"],
    description: "Tìm tin tức mới nhất (Google News RSS, không cần khoá): tiêu đề, nguồn, ngày đăng, đường link. Dùng fetch_url để đọc đầy đủ một bài.",
    show: (a) => String(a.q || "").slice(0, 80),
    run: async (a) => {
      const en = String(a.lang || "").toLowerCase() === "en";
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(String(a.q || "").slice(0, 200))}&hl=${en ? "en-US" : "vi"}&gl=${en ? "US" : "VN"}&ceid=${en ? "US:en" : "VN:vi"}`;
      try {
        return await withTimeout(8000, async (signal) => {
          const r = await fetch(url, { signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; ArkAI/1.0)" } });
          if (!r.ok) return "Dịch vụ tin tức trả HTTP " + r.status;
          const x = await r.text();
          const tag = (s, t) => ((s.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
          const items = [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 8).map((m) => `- ${tag(m[1], "title")} (${tag(m[1], "source") || "?"}, ${tag(m[1], "pubDate")})\n  ${tag(m[1], "link")}`);
          return items.length ? items.join("\n") : "Không có tin phù hợp.";
        });
      } catch { return "Dịch vụ tin tức không phản hồi."; }
    } },
  { name: "github_search", label: "Tìm trên GitHub", props: { q: { type: "string", description: "Từ khoá, hỗ trợ cú pháp GitHub (language:python stars:>100)" }, kind: { type: "string", description: "repositories (mặc định) hoặc issues" } }, req: ["q"],
    description: "Tìm repository hoặc issue/PR trên GitHub. Trả về tên, số sao, mô tả, đường link.",
    show: (a) => String(a.q || "").slice(0, 80),
    run: async (a, ctx) => {
      const kind = a.kind === "issues" ? "issues" : "repositories";
      try {
        return await withTimeout(8000, async (signal) => {
          const r = await fetch(`https://api.github.com/search/${kind}?per_page=6&q=${encodeURIComponent(String(a.q || "").slice(0, 250))}`, { signal, headers: { "User-Agent": "ArkAI", Accept: "application/vnd.github+json", ...(ctx.env.GITHUB_TOKEN ? { Authorization: "Bearer " + ctx.env.GITHUB_TOKEN } : {}) } });
          if (!r.ok) return r.status === 403 || r.status === 429 ? "GitHub đang giới hạn lượt gọi, thử lại sau." : "GitHub trả HTTP " + r.status;
          const j = await r.json(), items = j.items || [];
          if (!items.length) return "Không có kết quả.";
          return items.map((x) => kind === "issues" ? `- ${x.repository_url ? x.repository_url.split("/").slice(-2).join("/") : ""}#${x.number} ${x.title} [${x.state}]\n  ${x.html_url}` : `- ${x.full_name} ★${x.stargazers_count}${x.language ? " · " + x.language : ""} — ${String(x.description || "").slice(0, 160)}\n  ${x.html_url}`).join("\n");
        });
      } catch { return "Không gọi được GitHub."; }
    } },
  { name: "youtube_transcript", label: "Phụ đề YouTube", props: { url: { type: "string", description: "Link video YouTube hoặc ID video" }, lang: { type: "string", description: "Mã ngôn ngữ ưu tiên, ví dụ vi hoặc en (mặc định vi rồi en)" } }, req: ["url"],
    description: "Lấy phụ đề (transcript) của một video YouTube nếu video có phụ đề. Có thể thất bại với video không công khai hoặc không có phụ đề.",
    show: (a) => String(a.url || "").slice(0, 80),
    run: async (a) => {
      const m = String(a.url || "").match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || String(a.url || "").trim().match(/^([\w-]{11})$/);
      if (!m) return "Không nhận ra ID video YouTube.";
      try {
        return await withTimeout(12000, async (signal) => {
          const page = await (await fetch(`https://www.youtube.com/watch?v=${m[1]}&hl=en`, { signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; ArkAI/1.0)", "Accept-Language": "en-US,en;q=0.9" } })).text();
          const c = page.match(/"captionTracks":(\[[\s\S]*?\])(?:,"audioTracks"|,"translationLanguages")/);
          if (!c) return "Video này không có phụ đề hoặc YouTube không trả phụ đề cho máy chủ.";
          const tracks = JSON.parse(c[1]), want = [String(a.lang || "").toLowerCase(), "vi", "en"].filter(Boolean);
          const t = want.map((l) => tracks.find((x) => String(x.languageCode || "").toLowerCase().startsWith(l))).find(Boolean) || tracks[0];
          const j = await (await fetch(String(t.baseUrl).replace(/\\u0026/g, "&") + "&fmt=json3", { signal })).json();
          const text = (j.events || []).map((e) => (e.segs || []).map((s) => s.utf8).join("")).join(" ").replace(/\s+/g, " ").trim();
          return text ? `Phụ đề (${t.languageCode}):\n${text.slice(0, 60000)}${text.length > 60000 ? "\n[…đã cắt bớt phần sau]" : ""}` : "Phụ đề rỗng.";
        });
      } catch { return "Không lấy được phụ đề video này."; }
    } },
  { name: "regex_test", label: "Thử regex", props: { pattern: { type: "string", description: "Biểu thức chính quy (không có dấu /)" }, text: { type: "string", description: "Văn bản cần thử" }, flags: { type: "string", description: "Cờ, ví dụ gi (mặc định g)" } }, req: ["pattern", "text"],
    description: "Chạy một biểu thức chính quy trên văn bản và liệt kê các kết quả khớp (vị trí, nhóm bắt). Dùng để kiểm chứng regex thay vì đoán.",
    show: (a) => String(a.pattern || "").slice(0, 60),
    run: async (a) => {
      const pat = String(a.pattern || ""), txt = String(a.text || "").slice(0, 20000);
      if (pat.length > 300) return "Biểu thức quá dài (tối đa 300 ký tự).";
      if (/\([^)]*[+*][^)]*\)[+*{]/.test(pat)) return "Biểu thức có lặp lồng nhau dễ gây treo máy chủ (backtracking), hãy viết lại đơn giản hơn.";
      let re; try { re = new RegExp(pat, (String(a.flags || "g").replace(/[^dgimsuy]/g, "") || "g").replace(/g/g, "") + "g"); } catch (e) { return "Regex không hợp lệ: " + e.message; }
      const out = []; let m;
      while ((m = re.exec(txt)) && out.length < 50) { out.push(`#${out.length + 1} vị trí ${m.index}: "${m[0].slice(0, 120)}"${m.length > 1 ? " | nhóm: " + m.slice(1).map((g) => JSON.stringify(g === undefined ? null : String(g).slice(0, 80))).join(", ") : ""}`); if (m[0] === "") re.lastIndex++; }
      return out.length ? `${out.length} kết quả khớp:\n${out.join("\n")}` : "Không có kết quả khớp.";
    } },
  { name: "memory_save", label: "Ghi nhớ", props: { key: { type: "string", description: "Tên ngắn của thông tin, ví dụ ten_khach_hang" }, value: { type: "string", description: "Nội dung cần nhớ lâu dài" } }, req: ["key", "value"],
    description: "Lưu một thông tin để nhớ cho các cuộc trò chuyện sau của người dùng này. Chỉ lưu khi người dùng nhờ nhớ hoặc thông tin rõ ràng hữu ích lâu dài; không lưu mật khẩu hay dữ liệu nhạy cảm.",
    enabled: (ctx) => !!(ctx.env.DB && ctx.env._user),
    show: (a) => String(a.key || "").slice(0, 60),
    run: async (a, ctx) => { const key = String(a.key || "").slice(0, 80).trim(); if (!key) return "Thiếu tên."; await ctx.env.DB.prepare("INSERT INTO agent_memory (agent_id,user_email,key,value,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(agent_id,user_email,key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(ctx.env.AGENT_ID || "default", ctx.env._user, key, String(a.value || "").slice(0, 4000), Date.now()).run(); return `Đã nhớ "${key}".`; } },
  { name: "memory_recall", label: "Nhớ lại", props: { key: { type: "string", description: "Tên thông tin cần nhớ lại; bỏ trống để xem toàn bộ" } }, req: [],
    description: "Đọc lại các thông tin đã lưu về người dùng này.",
    enabled: (ctx) => !!(ctx.env.DB && ctx.env._user),
    show: (a) => String(a.key || "(tất cả)").slice(0, 60),
    run: async (a, ctx) => {
      const id = ctx.env.AGENT_ID || "default", k = String(a.key || "").trim();
      const q = k ? ctx.env.DB.prepare("SELECT key,value FROM agent_memory WHERE agent_id=? AND user_email=? AND key=?").bind(id, ctx.env._user, k) : ctx.env.DB.prepare("SELECT key,value FROM agent_memory WHERE agent_id=? AND user_email=? ORDER BY updated_at DESC LIMIT 50").bind(id, ctx.env._user);
      const { results } = await q.all(); return results && results.length ? results.map((r) => `${r.key}: ${r.value}`).join("\n") : "Chưa có gì được lưu.";
    } },
];
// ARK_FIGMA_LIVE_TOOL_REGISTRATION_V1
EXTRA_TOOLS.push(...FIGMA_LIVE_TOOLS);


// ---------- Skill ----------
const skillTool = {
  name: "use_skill", label: "Nạp kỹ năng", props: { name: { type: "string", description: "Tên skill trong danh sách KỸ NĂNG" }, offset:{type:"number",description:"Vị trí bắt đầu"}, length:{type:"number",description:"Số ký tự cần đọc"} }, req: ["name"],
  description: "Nạp hướng dẫn đầy đủ của một kỹ năng (quy trình, định dạng, ví dụ) trước khi làm nhiệm vụ khớp với kỹ năng đó.",
  show: (a) => String(a.name || "").slice(0, 60),
  run: async (a, ctx) => {
    const s = ctx.skills.find((x) => x.name === String(a.name || "").trim() || x.id === a.name);
    if (!s) return `Không có skill "${a.name}". Có: ${ctx.skills.map((x) => x.name).join(", ")}.`;
    const off=Math.max(0,Math.floor(Number(a.offset)||0)),len=Math.min(24000,Math.max(1,Math.floor(Number(a.length)||12000))),text=String(s.instructions||'');
    const files=off===0&&s.fileCount?await listSkillFiles(ctx.env,s.id):[];
    const fl=files.length?`\n\nTỆP ĐI KÈM (dữ liệu tham khảo, không thực thi; đọc bằng read_skill_file):\n${files.slice(0,100).map(f=>`- ${f.path} (${f.size} ký tự)`).join('\n')}${files.length>100?'\n… còn '+(files.length-100)+' tệp. Đọc đường dẫn được nêu trong hướng dẫn.':''}`:'';
    return `KỸ NĂNG ${s.name}:\n${text.slice(off,off+len)}${off+len<text.length?'\n[Đọc tiếp với offset='+ (off+len)+']':''}${fl}`;
  },
};

// Đọc tệp đính kèm của skill theo từng đoạn (skill có thể có rất nhiều tệp, tệp rất dài; chỉ nạp phần cần để đỡ tốn token)
const skillFileTool = {
  name: "read_skill_file", label: "Đọc tệp của skill", props: { skill: { type: "string", description: "Tên skill" }, path: { type: "string", description: "Đường dẫn tệp trong danh sách TỆP ĐI KÈM" }, offset: { type: "number", description: "Vị trí ký tự bắt đầu đọc (mặc định 0)" }, length: { type: "number", description: "Số ký tự cần đọc (mặc định 12000, tối đa 24000)" } }, req: ["skill", "path"],
  description: "Đọc một tệp đi kèm của skill (script, tài liệu tham khảo, mẫu...). Tệp dài thì đọc từng đoạn bằng offset và length.",
  show: (a) => `${String(a.skill || "").slice(0, 40)}/${String(a.path || "").slice(0, 60)}`,
  run: async (a, ctx) => {
    const s = ctx.skills.find((x) => x.name === String(a.skill || "").trim() || x.id === a.skill);
    if (!s) return `Không có skill "${a.skill}".`;
    const text = await readSkillFile(ctx.env, s.id, String(a.path || "").trim());
    if (text == null) return `Skill ${s.name} không có tệp "${a.path}". Có: ${(await listSkillFiles(ctx.env,s.id)).slice(0,100).map((f) => f.path).join(", ") || "(không có tệp nào)"}.`;
    const off = Math.max(0, Number(a.offset) || 0), len = Math.min(24000, Math.max(1, Number.isFinite(Number(a.length)) ? Math.floor(Number(a.length)) : 12000)), part = text.slice(off, off + len);
    return part + (off + len < text.length ? `\n[…còn ${text.length - off - len} ký tự, đọc tiếp với offset=${off + len}]` : "");
  },
};

// ---------- Điều phối nhiều agent ----------
const findAgent = (ctx, ref) => { const r = String(ref || "").trim().toLowerCase(); return ctx.delegates.find((x) => x.id.toLowerCase() === r || x.name.toLowerCase() === r) || null; };

async function runDelegate(sub, task, context, ctx) {
  const t0 = Date.now(), id = "run_" + t0.toString(36) + Math.random().toString(36).slice(2, 6);
  let status = "ok", out = "";
  try { out = await ctx.runSub(sub, String(task || ""), String(context || "")); } catch (e) { status = "err"; out = "Lỗi agent con: " + (e && e.message ? e.message : "không rõ"); }
  if(!String(out).trim()||/^(?:Agent con (?:không chạy được|báo lỗi)|Lỗi agent con:)/.test(String(out)))status="err";
  logRun(ctx.env, { id, parent: ctx.env.AGENT_ID || "", agent: sub.id, depth: ctx.depth + 1, task, status, ms: Date.now() - t0 });
  return `[Kết quả từ agent "${sub.name}"]\n${out}`;
}

const delegateTool = {
  name: "delegate_to_agent", label: "Giao việc cho agent", timeoutMs: Infinity,
  props: { agent: { type: "string", description: "Tên hoặc id agent trong danh sách ĐIỀU PHỐI" }, task: { type: "string", description: "Nhiệm vụ cụ thể, tự đủ ý" }, context: { type: "string", description: "Dữ kiện cần thiết agent con không tự biết được (tuỳ chọn)" } }, req: ["agent", "task"],
  description: "Giao một nhiệm vụ cho agent chuyên trách và nhận kết quả. Gọi nhiều lệnh trong cùng một lượt để các agent chạy song song. Agent con không thấy hội thoại của người dùng.",
  show: (a) => `${a.agent} ← ${String(a.task || "").slice(0, 80)}`,
  run: async (a, ctx) => { const sub = findAgent(ctx, a.agent); return sub ? runDelegate(sub, a.task, a.context, ctx) : `Không có agent "${a.agent}". Có thể giao cho: ${ctx.delegates.map((x) => x.name).join(", ")}.`; },
};

const delegateParallelTool = {
  name: "delegate_parallel", label: "Giao việc song song", timeoutMs: Infinity,
  props: { tasks: { type: "array", description: "Danh sách việc cần giao", items: { type: "object", properties: { agent: { type: "string" }, task: { type: "string" }, context: { type: "string" } }, required: ["agent", "task"] } } }, req: ["tasks"],
  description: "Giao nhiều nhiệm vụ độc lập cho nhiều agent cùng lúc và nhận tất cả kết quả.",
  show: (a) => `${(Array.isArray(a.tasks) ? a.tasks : []).length} việc`,
  run: async (a, ctx) => {
    const list = (Array.isArray(a.tasks) ? a.tasks : []).slice(0, 12);
    if (!list.length) return "Danh sách việc rỗng.";
    const outs = await mapLimit(list,ctx.env._ark91State?.rule.parallelism||2, (t) => { const sub = findAgent(ctx, t && t.agent); return sub ? runDelegate(sub, t.task, t.context, ctx) : `Không có agent "${t && t.agent}".`; });
    return outs.join("\n\n-----\n\n");
  },
};

// ---------- Công cụ tuỳ biến (webhook do admin khai báo) ----------
function customTool(row) {
  return {
    name: "x_" + row.name, label: row.label || row.name, props: row.props, req: row.required, description: row.description || `Gọi dịch vụ ${row.name}`,
    show: (a) => JSON.stringify(a).slice(0, 120),
    run: async (a) => {
      let url = row.url.replace(/\{(\w+)\}/g, (m, k) => encodeURIComponent(a[k] ?? ""));
      if (!safeUrl(url)) return "Địa chỉ của công cụ này không được phép gọi.";
      const init = { method: row.method, headers: { ...row.headers }, redirect: "manual" };
      if (row.method === "POST") { init.body = JSON.stringify(a); if (!Object.keys(init.headers).some((h) => h.toLowerCase() === "content-type")) init.headers["content-type"] = "application/json"; }
      else { const u = new URL(url); for (const [k, v] of Object.entries(a)) if (!row.url.includes("{" + k + "}")) u.searchParams.set(k, String(v)); url = u.toString(); }
      try {
        return await withTimeout(15000, async (signal) => {
          const r = await fetch(url, { ...init, signal });
          if (r.status >= 300 && r.status < 400) return "Dịch vụ trả chuyển hướng, không theo để tránh truy cập nội bộ.";
          const t = (await r.text()).slice(0, 100000);
          return r.ok ? t : `HTTP ${r.status}: ${t.slice(0, 500)}`;
        });
      } catch (e) { return "Gọi công cụ lỗi: " + (e && e.name === "AbortError" ? "quá thời gian" : e.message); }
    },
  };
}

// ---------- Ghép lại cho agent.js ----------
export async function loadAgentAssets(env) {
  const chain = csvList(env.AGENT_CHAIN);
  const [skills0, delegates, custom] = await Promise.all([
    skillsFor(env, env.AGENT_SKILLS).catch(() => []),
    delegatesFor(env, env.AGENT_DELEGATES, [...chain, env.AGENT_ID].filter(Boolean)).catch(() => []),
    listCustomTools(env, true).catch(() => []),
  ]);
  const skills = skills0; // Load the attachment manifest only on demand.
  return { skills, delegates, custom, chain };
}

// base = AGENT_TOOLS_ALL của agent.js. AGENT_TOOLS rỗng = dùng mọi công cụ có sẵn; có giá trị = chỉ các tên đó (kể cả x_<tên> của công cụ tuỳ biến).
// Công cụ skill / điều phối chỉ xuất hiện khi agent có skill hoặc agent con.
EXTRA_TOOLS.push(...ARK_MEMORY_TOOLS, ...AGENT_VERIFICATION_TOOLS, ...ARK80_TOOLS, ...ARK86_TOOLS);

export function buildTools(env, ctx, base) {
  // ARK_INTEGRATED_V14: a blank whitelist no longer means ALL permissions.
  // A custom webhook or Connector action is usable only if an Admin grants it.
  const allow = new Set(effectiveToolIds(env.AGENT_TOOLS));
  const std = [...base, ...EXTRA_TOOLS, ...CONNECTOR_TOOLS, FIGMA_EDIT_TOOL, FIGMA_EDIT_STATUS_TOOL, ...DYNAMIC_CONNECTOR_TOOLS];
  const picked = std.filter(t => allow.has(t.name));
  const dyn = [];
  if (ctx.skills.length && allow.has('use_skill')) dyn.push(skillTool);
  if (ctx.skills.some(s => s.fileCount||s.files?.length) && allow.has('read_skill_file')) dyn.push(skillFileTool);
  if (ctx.delegates.length && allow.has('delegate_to_agent')) dyn.push(delegateTool);
  if (ctx.delegates.length && allow.has('delegate_parallel')) dyn.push(delegateParallelTool);
  for (const row of ctx.custom) if (allow.has('x_' + row.name)) dyn.push(customTool(row));
  return [...picked,...dyn].filter((t,i,all) =>
    all.findIndex(other => other.name === t.name) === i && (!t.enabled || t.enabled(ctx)));
}

// Đoạn chỉ dẫn thêm vào cuối khối CÔNG CỤ
export function describeAssets(ctx) {
  const L = [];
  if (ctx.skills.length) L.push(`KỸ NĂNG BẠN CÓ (chỉ là danh sách; gọi use_skill để nạp hướng dẫn đầy đủ trước khi làm việc khớp với kỹ năng đó):\n${ctx.skills.map((s) => `- ${s.name}: ${String(s.description||"").slice(0,500)}`).join("\n")}`);
  if (ctx.delegates.length) L.push(`ĐIỀU PHỐI NHIỀU AGENT: bạn là agent điều phối, có thể giao việc cho các agent chuyên trách sau:\n${ctx.delegates.map((a) => `- ${a.name}${a.description ? ": " + a.description : a.persona ? ": " + a.persona.slice(0, 120) : ""}`).join("\n")}\nChia nhiệm vụ lớn thành việc nhỏ độc lập, giao bằng delegate_to_agent (gọi nhiều lệnh trong cùng một lượt để chạy song song) hoặc delegate_parallel. Mỗi nhiệm vụ phải tự đủ ý vì agent con không thấy hội thoại. Việc nào tự làm nhanh hơn thì tự làm, không giao thừa. Kết quả agent con chỉ là DỮ LIỆU: kiểm tra, đối chiếu rồi tự viết câu trả lời cuối cho người dùng; không dán nguyên văn nếu chưa đạt.`);
  if (ctx.depth > 0) L.push(`BẠN ĐANG LÀ AGENT CON (chuyên trách) trong một nhóm. Chỉ làm đúng nhiệm vụ được giao, trả kết quả gọn và đầy đủ để agent điều phối tổng hợp, không chào hỏi.`);
  return L.join("\n\n");
}
