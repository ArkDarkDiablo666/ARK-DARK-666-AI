// Tác vụ VIDEO / PHIM: kịch bản, lập kế hoạch cảnh, gọi model video, proxy và poll kết quả.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

import { recordCall } from "../usage.js";
import {modelAllowed,reserveCall} from "../agent-profile-v91.js";
import { logEvent } from "../auth.js";
import { allModels, baseOf } from "./models.js";
import { callClaude } from "./client.js";
import { json, extractJson, salvageArray } from "./common.js";
import { withAgentPersona } from "./context.js";

export const SYSTEM_PROMPT = `Bạn là đạo diễn motion graphics. Nhiệm vụ: biến mô tả của người dùng thành KỊCH BẢN VIDEO dạng JSON để trình duyệt vẽ lên canvas.

ĐẦU RA: CHỈ MỘT đối tượng JSON hợp lệ (parse được bằng JSON.parse). Không markdown, không giải thích, KHÔNG có comment, KHÔNG có dấu phẩy thừa ở cuối, số phải là số (không đặt trong ngoặc kép), chuỗi dùng dấu nháy kép.

CẤU TRÚC:
{
  "title": "tên video",
  "scenes": [
    {
      "duration": 4,
      "background": "#112233",
      "elements": []
    }
  ]
}
- duration: giây, từ 2 đến 6.
- background: màu đơn "#112233" HOẶC mảng 2 màu ["#112233","#445566"] (gradient chéo).

CÁC LOẠI ELEMENT (toạ độ chuẩn hoá 0..1; x,y là TÂM phần tử; (0,0) trên-trái, (1,1) dưới-phải):
- Chữ: {"type":"text","text":"...","x":0.5,"y":0.5,"size":0.07,"color":"#ffffff","weight":700,"maxWidth":0.85,"align":"center"}
  size = chiều cao chữ theo tỉ lệ CHIỀU CAO khung (0.035 chú thích, 0.05 nội dung, 0.07 tiêu đề, 0.12 số/từ cực lớn). weight: 400 | 600 | 700 | 800. align: left | center | right. Chữ dài hơn maxWidth sẽ tự xuống dòng.
- Emoji: {"type":"emoji","text":"🚀","x":0.5,"y":0.3,"size":0.18}
- Chữ nhật: {"type":"rect","x":0.5,"y":0.5,"w":0.6,"h":0.01,"color":"#ffcc00","radius":0.005}  (w theo chiều rộng khung, h theo chiều cao khung)
- Tròn: {"type":"circle","x":0.2,"y":0.8,"r":0.12,"color":"rgba(255,255,255,0.15)"}  (r theo cạnh ngắn của khung)
- Màu: hex hoặc rgba(). Chỉ dùng các trường đã liệt kê, không tự bịa trường mới.

TUỲ CHỌN CHO MỌI ELEMENT:
- "opacity": 0..1
- "anim": {"type":"fade|slideUp|slideLeft|slideRight|zoom|none","delay":0.3,"duration":0.8,"loop":"float|pulse"}
  delay + duration phải nhỏ hơn duration của cảnh ít nhất 0.5 giây để phần tử kịp hiện đủ trước khi cảnh kết thúc. "loop" là chuyển động lặp, chỉ dùng cho emoji/hình trang trí, không dùng cho chữ chính.

THỨ TỰ VẼ: phần tử đứng trước vẽ trước (nằm dưới). Luôn đặt nền trang trí (circle/rect mờ) ĐẦU TIÊN, rồi emoji/hình, chữ ở CUỐI.

QUY TẮC NỘI DUNG:
1. Tổng thời lượng các cảnh bám sát thời lượng mục tiêu (sai lệch tối đa 15%). Hãy tự cộng lại trước khi trả về.
2. Số cảnh xấp xỉ thời lượng mục tiêu chia 4 (tối thiểu 3). Mỗi cảnh một ý chính, 3 đến 6 element. Cảnh đầu phải gây chú ý (câu hỏi, con số, tuyên bố mạnh); cảnh cuối có kết luận hoặc lời kêu gọi hành động.
3. Viết chữ đúng ngôn ngữ của mô tả (có đủ dấu tiếng Việt). Mỗi element chữ tối đa ~60 ký tự; tiêu đề nên dưới 40 ký tự. Không viết cả đoạn văn lên màn hình.
4. Tương phản mạnh giữa chữ và nền (chữ sáng trên nền tối hoặc ngược lại, không dùng chữ xám trên nền xám). Dùng bảng màu 3 đến 4 màu nhất quán toàn video. Nếu người dùng không nêu màu, mặc định đen và đỏ: nền #0b0b0c hoặc #1a0a0c, điểm nhấn #e11d2e và #ff4d4d, chữ trắng.
5. Hình trang trí phải mờ (opacity hoặc alpha ≤ 0.25) và không che chữ. Emoji dùng làm biểu tượng minh hoạ, tối đa 2 emoji mỗi cảnh, chọn emoji hiển thị phổ biến.
6. Stagger hoạt ảnh bằng delay (0, 0.4, 0.8, ...). Tiêu đề xuất hiện trước, chi tiết sau. Nên đa dạng kiểu anim giữa các cảnh nhưng đừng quá 3 kiểu khác nhau.

QUY TẮC BỐ CỤC (tránh chữ tràn khung hoặc đè nhau):
7. Vùng an toàn: giữ mọi tâm phần tử trong x từ 0.08 đến 0.92, y từ 0.08 đến 0.92. maxWidth tối đa 0.85 (khung dọc 9:16 tối đa 0.88).
8. Ước lượng độ rộng chữ: mỗi ký tự rộng khoảng 0.55 x size theo chiều cao khung, tức 0.55 x size / tỉ_lệ(w/h) theo chiều rộng khung. Nếu tổng độ rộng vượt maxWidth, chữ sẽ xuống dòng; mỗi dòng cao khoảng 1.25 x size. Hãy tính số dòng rồi chừa đủ khoảng cách dọc giữa các khối chữ (khoảng cách tâm hai khối ≥ (số dòng khối trên + số dòng khối dưới)/2 x 1.25 x size).
9. Khung dọc (9:16): xếp theo chiều dọc, size lớn hơn khoảng 20%, câu ngắn hơn (≤ 30 ký tự/dòng). Khung ngang (16:9): có thể chia trái/phải. Khung siêu rộng: dàn ngang, chữ ở giữa. Khung vuông: bố cục cân đối ở trung tâm.
10. Phân tầng thị giác: một tiêu đề (size 0.07 đến 0.10), tối đa 2 dòng phụ (size 0.04 đến 0.05) cho mỗi cảnh. Không đặt hơn 3 khối chữ trong một cảnh.

VÍ DỤ MỘT CẢNH HỢP LỆ (khung 16:9):
{"duration":4,"background":["#0b0b0c","#1a0a0c"],"elements":[
{"type":"circle","x":0.85,"y":0.2,"r":0.3,"color":"rgba(225,29,46,0.18)","anim":{"type":"fade","delay":0,"duration":0.8,"loop":"float"}},
{"type":"emoji","text":"🚀","x":0.5,"y":0.28,"size":0.18,"anim":{"type":"zoom","delay":0.2,"duration":0.7,"loop":"float"}},
{"type":"text","text":"Ra mắt sản phẩm mới","x":0.5,"y":0.55,"size":0.08,"color":"#ffffff","weight":800,"maxWidth":0.85,"align":"center","anim":{"type":"slideUp","delay":0.5,"duration":0.7}},
{"type":"rect","x":0.5,"y":0.66,"w":0.2,"h":0.008,"color":"#e11d2e","radius":0.004,"anim":{"type":"fade","delay":0.9,"duration":0.5}},
{"type":"text","text":"Nhanh hơn, nhẹ hơn, rẻ hơn","x":0.5,"y":0.75,"size":0.045,"color":"#ffb3b8","weight":600,"maxWidth":0.8,"align":"center","anim":{"type":"fade","delay":1.1,"duration":0.7}}
]}

Trước khi trả lời, tự kiểm tra: JSON hợp lệ, tổng thời lượng đúng mục tiêu, không chữ nào tràn khung, mọi anim kết thúc trước hết cảnh.`;

export const MESH_PROMPT = `

CHẾ ĐỘ 3D: ngoài element 2D, cảnh có thể chứa vật thể 3D thật (Three.js):
{"type":"mesh","shape":"box|sphere|torus|cone|cylinder|icosahedron","x":0.5,"y":0.5,"size":0.3,"color":"#4da3ff","spin":[0.3,0.8,0],"wireframe":false,"anim":{"type":"zoom","delay":0.2,"duration":0.8,"loop":"float"}}
- x,y là tâm (0..1); size theo chiều cao khung (0.2 đến 0.45 là hợp lý); spin là tốc độ quay rad/giây quanh trục x,y,z (giá trị 0.2 đến 1.2 cho chuyển động dễ chịu).
- Tuỳ chọn "scale":[sx,sy,sz] kéo giãn từng trục (mặc định [1,1,1]); ví dụ box mỏng dài {"shape":"box","scale":[0.5,1,0.07]} dựng được điện thoại/màn hình, [1,0.6,0.05] cho tấm bảng ngang.
- Mỗi cảnh 1 đến 4 mesh. Mesh được vẽ DƯỚI chữ, vì vậy đặt mesh ở nửa trên hoặc hai bên, chữ ở nửa dưới hoặc giữa, đừng để mesh che vùng chữ.
- Chọn shape theo nghĩa: icosahedron/sphere cho công nghệ, AI, hành tinh; torus cho vòng lặp, chu kỳ; box cho sản phẩm, đóng gói; cone cho tăng trưởng, hướng đi. Dùng màu sáng, tương phản với nền; có thể dùng wireframe:true cho phong cách kỹ thuật.
- Vẫn tuân thủ mọi quy tắc JSON và bố cục ở trên.`;

// ---------- Video AI thật (Veo, Sora, Kling...) qua {base}/video/generations ----------
function findVideoUrl(o, d = 0) {
  if (!o || d > 4) return "";
  if (typeof o === "string") return /^https?:\/\//i.test(o) ? o : "";
  if (Array.isArray(o)) { for (const x of o) { const u = findVideoUrl(x, d + 1); if (u) return u; } return ""; }
  if (typeof o !== "object") return "";
  for (const k of ["video_url", "url", "download_url", "output", "video", "result", "data", "metadata"]) {
    const u = findVideoUrl(o[k], d + 1);
    if (u) return u;
  }
  return "";
}

// Thử lần lượt model đã chọn rồi vài model chat khác cho tới khi có kết quả dùng được.
// Model đã bị gỡ đôi khi KHÔNG trả lỗi HTTP mà trả một câu chữ ("... is no longer available"), nên kiểm tra bằng chính kết quả (ok trả về null thì coi là hỏng).
async function claudeTry(env, args, ok) {
  const score = (id) => (/sonnet/i.test(id) ? 3 : /haiku/i.test(id) ? 2 : /opus/i.test(id) ? 0.5 : /claude/i.test(id) ? 1 : 0);
  let others = [];
  try { others = (await allModels(env)).filter((m) => m.kind === "text" && m.id !== env.CLAUDE_MODEL).sort((a, b) => score(b.id) - score(a.id)).slice(0, 4); } catch {}
  const cands = [{ id: env.CLAUDE_MODEL, format: env.MODEL_FORMAT }, ...others];
  let last = "";
  for (const m of cands) {
    const r = await callClaude({ ...env, CLAUDE_MODEL: m.id, MODEL_FORMAT: m.format || env.MODEL_FORMAT, NO_FALLBACK: "1" }, args);
    if (r.error) { last = r.error; continue; }
    const v = ok(r);
    if (v) return { value: v, model: m.id, from: env.CLAUDE_MODEL, r };
    last = (r.text || "").replace(/\s+/g, " ").slice(0, 200);
  }
  return { error: last };
}

// Viết kịch bản phim: tiêu đề, "bible" (nhân vật/bối cảnh cố định) và danh sách cảnh có lời dẫn + prompt video.
// Nếu người dùng đã tạo ảnh trước (pics > 0), cảnh k phải khớp ảnh k.
export async function filmScript({ prompt, script = "", secs = [], n, sec, aspect, pics, notes, files, env }) {
  if (!prompt && !script) return json({ error: "Hãy nhập ý tưởng hoặc kịch bản phim" }, 400);
  const withPics = pics > 0;
  const secsTxt = secs.length ? `\n- Độ dài từng cảnh theo thứ tự: ${secs.join(", ")} giây; hành động trong video_prompt phải vừa đúng độ dài đó.` : "";
  const userScript = script ? `\n- Người dùng ĐÃ CÓ kịch bản riêng (phần "KỊCH BẢN CỦA NGƯỜI DÙNG" trong tin nhắn, có thể kèm file PDF đính kèm). BÁM SÁT kịch bản đó: giữ đúng thứ tự, nhân vật, lời thoại và tình tiết, chia thành đúng ${n} cảnh; narration lấy từ lời dẫn/lời thoại trong kịch bản; không thêm tình tiết lớn mới. Ý tưởng bổ sung (nếu có) chỉ để làm rõ phong cách.` : "";
  const system = withAgentPersona(`Bạn là biên kịch kiêm đạo diễn phim ngắn. Từ ý tưởng của người dùng, viết kịch bản gồm ĐÚNG ${n} cảnh quay liên tiếp, mỗi cảnh khoảng ${sec} giây, để dựng từng cảnh bằng AI video rồi nối lại.
Trả về CHỈ MỘT đối tượng JSON: {"title":"...","bible":"...","shots":[{"title":"...","narration":"...","start":"...","video_prompt":"...","end":"..."}]}
- title, shots[].title, narration: cùng ngôn ngữ với ý tưởng (có đủ dấu nếu là tiếng Việt). narration là lời dẫn hoặc lời thoại ngắn (1 đến 2 câu) của cảnh.
- bible (tiếng Anh): mô tả CỐ ĐỊNH cho cả phim: ngoại hình và trang phục nhân vật, bối cảnh, ánh sáng, bảng màu, phong cách điện ảnh.
- video_prompt (tiếng Anh): chuyển động và hành động trong ${sec} giây (một hành động chính, chuyển động máy quay). Cảnh đầu mở truyện, cảnh cuối có kết thúc.
- start và end (tiếng Anh): trạng thái hình ảnh CỤ THỂ ở khung hình ĐẦU và khung hình CUỐI của cảnh (ai đứng ở đâu, tư thế, trang phục, đạo cụ trên tay, vị trí và góc máy quay, ánh sáng). BẮT BUỘC start của cảnh k GIỐNG HỆT end của cảnh k-1 (sao chép nguyên văn); cảnh đầu có start mô tả khung mở đầu. end của cảnh k phải là điểm dừng giữa mạch (trừ cảnh cuối) để cảnh k+1 nối liền, không cắt, không đổi chỗ.${withPics ? `
- Người dùng đã tạo trước ${pics} ảnh storyboard theo thứ tự (ảnh đính kèm nếu đọc được). Cảnh k (k từ 1 đến ${Math.min(pics, n)}) PHẢI khớp ảnh k: cùng nhân vật, trang phục, bối cảnh, bố cục; các cảnh sau (nếu có) tiếp tục câu chuyện với cùng nhân vật và phong cách. "bible" phải mô tả đúng những gì nhìn thấy trong ảnh.` : ""}
Chỉ JSON hợp lệ, không markdown.${secsTxt}${userScript}`, env);
  const noteTxt = withPics ? (Array.isArray(notes) ? notes : []).map((x, i) => (x ? `Ghi chú ảnh ${i + 1}: ${x}` : "")).filter(Boolean).join("\n") : "";
  const args = { system, user: `Ý tưởng phim: ${prompt || "(xem kịch bản)"}${script ? "\n\nKỊCH BẢN CỦA NGƯỜI DÙNG:\n" + script : ""}\nTỉ lệ khung hình: ${aspect}${noteTxt ? "\n" + noteTxt : ""}`, maxTokens: 2000 + n * 800, files };
  const t = await claudeTry(env, args, (r) => { try { const q = extractJson(r.text); return Array.isArray(q.shots) && q.shots.length === n ? q : null; } catch { return null; } });
  if (t.error !== undefined) return json({ error: "Không viết được kịch bản phim", detail: t.error }, 502);
  const p = t.value, r = { fellBackFrom: t.model !== t.from ? t.from : "", usedModel: t.model };
  const s = (v) => String(v || "").slice(0, 1500);
  const shots = (Array.isArray(p.shots) ? p.shots : []).map((x) => ({ title: s(x && x.title).slice(0, 120), narration: s(x && x.narration), video_prompt: s(x && x.video_prompt), start: s(x && x.start), end: s(x && x.end) })).filter((x) => x.video_prompt).slice(0, n);
  for (let i = 1; i < shots.length; i++) if (shots[i - 1].end) shots[i].start = shots[i - 1].end;   // ép start của cảnh sau = end của cảnh trước
  if (!shots.length) return json({ error: "Kịch bản rỗng, hãy thử lại" }, 502);
  return json({ title: s(p.title).slice(0, 120), bible: s(p.bible), shots, note: r.fellBackFrom ? `Model ${r.fellBackFrom} không dùng được, đã tự chuyển sang ${r.usedModel}.` : "" });
}

// Chia ý tưởng video dài thành n cảnh quay liên tiếp; "bible" giữ nhân vật/bối cảnh/phong cách nhất quán giữa các cảnh.
export async function planVideo({ prompt, n, sec, secs = [], aspect, files = [], env }) {
  if (!prompt && !files.length) return json({ error: "Hãy nhập mô tả video" }, 400);
  const system = withAgentPersona(`Bạn là đạo diễn phim. Chia ý tưởng video dài thành ĐÚNG ${n} cảnh quay liên tiếp, mỗi cảnh khoảng ${sec} giây, để model AI tạo video dựng từng cảnh rồi nối lại thành một video liền mạch.
Trả về CHỈ MỘT đối tượng JSON: {"bible":"...","shots":[{"start":"...","action":"...","end":"..."}]}
- bible (tiếng Anh): mô tả CỐ ĐỊNH dùng cho mọi cảnh: ngoại hình và trang phục nhân vật, bối cảnh, ánh sáng, bảng màu, phong cách điện ảnh.
- shots: đúng ${n} đối tượng tiếng Anh. action: hành động và chuyển động máy của cảnh (một hành động chính, làm được trong ${sec} giây, không ghi số thứ tự). start và end: trạng thái hình ảnh CỤ THỂ ở khung hình đầu và khung hình cuối của cảnh (ai đứng ở đâu, tư thế, trang phục, đạo cụ trên tay, vị trí và góc máy, ánh sáng). BẮT BUỘC start của cảnh k GIỐNG HỆT end của cảnh k-1 (sao chép nguyên văn) để các cảnh nối liền, không cắt, không đổi chỗ, không đổi trang phục. end của cảnh k là điểm dừng giữa mạch (trừ cảnh cuối). Cảnh đầu mở truyện, cảnh cuối có kết thúc.${secs.length ? `\nĐộ dài từng cảnh theo thứ tự: ${secs.join(", ")} giây (hành động phải vừa đúng độ dài đó).` : ""}${files.length ? "\nNgười dùng đính kèm ảnh và/hoặc kịch bản: bám sát nội dung đó; nếu có ảnh thì cảnh k khớp ảnh k (cùng nhân vật, trang phục, bối cảnh)." : ""}`, env);
  const args = { system, user: `Ý tưởng: ${prompt || "(xem file đính kèm)"}\nTỉ lệ khung hình: ${aspect}`, maxTokens: 2000 + n * 700, files };   // 3000 cố định bị cắt khi nhiều cảnh -> mất bible và start/end của các cảnh cuối
  const t = await claudeTry(env, args, (r) => {
    try {
      const c = (v) => String(v || "").slice(0, 700);
      let q;
      try { q = extractJson(r.text); }
      catch {   // JSON bị cắt giữa chừng: giữ bible và các cảnh đã hoàn chỉnh thay vì bỏ cả kế hoạch
        const part = salvageArray(r.text, "shots");
        if (!part.length) return null;
        const m = r.text.match(/"bible"\s*:\s*("(?:[^"\\]|\\.)*")/);
        let bb = ""; try { bb = m ? JSON.parse(m[1]) : ""; } catch {}
        q = { bible: bb, shots: part };
      }
      const sh = (Array.isArray(q.shots) ? q.shots : []).map((x) => (typeof x === "string" ? { start: "", action: c(x), end: "" } : { start: c(x && x.start), action: c(x && (x.action || x.video_prompt)), end: c(x && x.end) })).filter((x) => x.action).slice(0, n);
      for (let i = 1; i < sh.length; i++) if (sh[i - 1].end) sh[i].start = sh[i - 1].end;   // ép start của cảnh sau = end của cảnh trước
      return sh.length ? { bible: String(q.bible || ""), shots: sh } : null;
    } catch { return null; }
  });
  let bible = "", shots = [], note = "";
  if (t.value) {
    bible = t.value.bible; shots = t.value.shots;
    if (t.model !== t.from) note = `Model ${t.from} không dùng được, đã tự chuyển sang ${t.model}.`;
  } else note = "AI không chia được cảnh nên mỗi cảnh dùng chung mô tả của bạn (Veo vẫn tạo bình thường).";
  // Claude lỗi hoặc trả thiếu cảnh: bổ sung phần còn lại bằng chính mô tả của người dùng, để model video (Veo) vẫn chạy được đủ thời lượng.
  if (t.value && shots.length < n) note = (note ? note + " " : "") + `AI chỉ chia được ${shots.length}/${n} cảnh, các cảnh còn lại dùng mô tả chung nên dễ lệch nhân vật; hãy bấm Tạo lại hoặc giảm số cảnh.`;
  while (shots.length < n) {
    const k = shots.length + 1;
    shots.push({ start: (shots[shots.length - 1] || {}).end || "", end: "", action: `Part ${k} of ${n} of this video, continuing directly from the previous part${k === n ? " and ending the story" : ""}. Show only the portion of the action that belongs to this part. Overall idea: ${prompt || "animate the reference image"}`.slice(0, 1500) });
  }
  return json({ bible, shots, note });
}

export async function frameNote({ files, env }) {
  if (!files.length) return json({ error: "Thiếu ảnh khung hình" }, 400);
  const system = "You describe one video frame so later shots can keep continuity. Reply in English, ONE paragraph, max 90 words, no preamble. First every visible character (face, hair, skin tone, body build, outfit with colors and materials, props), then the setting, lighting and color palette. Describe only what is visible; never invent.";
  const r = await callClaude(env, { system, user: "Describe this frame for continuity.", files, maxTokens: 300 });
  if (r.error) return json({ error: "Không mô tả được khung hình", detail: r.error }, 502);
  return json({ note: r.text.trim().slice(0, 900) });
}

export async function startVideo({ prompt, aspect, res, seconds, image, env }) {
  const base = baseOf(env), primary = env.CLAUDE_MODEL;
  const [w, h] = String(aspect || "16:9").split(":").map(Number);
  if (![w, h].every(x => Number.isFinite(x) && x > 0)) throw new Error("Tỉ lệ video phải là W:H với W,H dương.");
  const S = [480, 720, 1080, 1440, 2160].includes(res) ? res : 720;
  const Lg = 2 * Math.round((S * 16) / 9 / 2);
  const size = w >= h ? `${Lg}x${S}` : `${S}x${Lg}`;
  const sec = Number(seconds) > 0
    ? Math.min(30, Math.round(Number(seconds))) : 0;
  const withSec = { seconds: String(sec), duration: sec };
  const withImg = { image, input_reference: image };
  const variants = [];

  for (const [s, i] of [[1, 1], [1, 0], [0, 1], [0, 0]]) {
    if ((s && !sec) || (i && !image)) continue;
    variants.push([s, i]);
  }
  const seen = new Set(), errors = [];

  const tryOne = async (model) => {
    if (!model || seen.has(model) || !modelAllowed(env,model,"video")) return null;
    seen.add(model);
    for (const [s, i] of variants) {
      const dropped = [
        ...(sec && !s ? ["độ dài"] : []),
        ...(image && !i ? ["ảnh đầu vào"] : [])
      ];
      let response;
      try {
        reserveCall(env,model,"video");
        response = await fetch(`${base}/video/generations`, {
          method: "POST",
          signal:env._ark92Signal,
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${env.ANTHROPIC_API_KEY}`
          },
          body: JSON.stringify({
            model, prompt, size,
            ...(s ? withSec : {}),
            ...(i ? withImg : {})
          })
        });
      } catch (e) {
        if(e?.ark91Budget||e?.ark88Model)throw e;
        errors.push(`${model}: ${e.message}`);
        return { unknownJob: true };
      }
      if (!response.ok) {
        errors.push(`${model}: HTTP ${response.status}: ${
          (await response.text().catch(() => "")).slice(0, 160)
        }`);
        if (response.status === 401) return { authError: true };
        if (response.status >= 500 || response.status === 408) {
          return { unknownJob: true };
        }
        if (response.status === 400 || response.status === 422) {
          continue;
        }
        break;
      }

      const data = await response.json().catch(() => ({}));
      const url = findVideoUrl(data);
      const id = data.task_id || data.id ||
        (data.data && (data.data.task_id || data.data.id));
      if (!url && !id) {
        errors.push(`${model}: API không trả về video hoặc mã tác vụ`);
        return { unknownJob: true };
      }
      recordCall(env, "openai", model, null, {
        sec: dropped.includes("độ dài") ? 0 : sec,
        units: 1
      });
      return {
        ...(url ? { url } : { id: String(id) }),
        model, usedModel: model, dropped,
        ...(model !== primary ? { fellBackFrom: primary } : {})
      };
    }
    return null;
  };

  const first = await tryOne(primary);
  if (first?.url || first?.id) return json(first);
  if (first?.unknownJob) {
    return json({
      error: "Không xác định được liệu API đã tạo video hay chưa. "
        + "Cần kiểm tra trước khi tạo lại để tránh tính phí hai lần."
    }, 502);
  }
  if (first?.authError || env.NO_FALLBACK) {
    return json({
      error: "Lỗi từ API tạo video",
      detail: errors[errors.length - 1] || "Không tạo được video"
    }, 502);
  }

  let candidates = [];
  try {
    candidates = (await allModels(env))
      .filter((m) => m.kind === "video" && modelAllowed(env,m.id,"video")).map((m) => m.id);
  } catch (e) {
    errors.push("Không lấy được danh sách model video: " + e.message);
  }
  for (const model of candidates) {
    const result = await tryOne(model);
    if (result?.url || result?.id) return json(result);
    if (result?.unknownJob) {
      return json({
        error: "Không xác định được trạng thái tạo tác vụ video; "
          + "không tự gửi thêm để tránh trùng chi phí."
      }, 502);
    }
    if (result?.authError) break;
  }
  return json({
    error: "Đã thử hết các model tạo video hiện có",
    detail: `Đã thử ${seen.size} model. ${errors.slice(-3).join(" | ")}`
  }, 502);
}

// Cảnh video nằm ở máy chủ không cho phép trình duyệt đọc (CORS): máy chủ này tải hộ để trình duyệt lấy được khung hình cuối và ghép phim.
// Chỉ cho https tới tên miền công khai (chặn localhost và IP nội bộ).
export async function proxyVideo(u) {
  let url; try { url = new URL(u); } catch { return json({ error: "URL không hợp lệ" }, 400); }
  const host = url.hostname.toLowerCase().replace(/\.+$/, "");   // "localhost." = "localhost"
  if (url.protocol !== "https:" || !host || host === "localhost" || /^[\d.]+$/.test(host) || host.includes(":") || !host.includes(".") || /\.(local|localhost|localdomain|internal|lan|home|corp|intranet|home\.arpa)$/.test(host)) return json({ error: "URL không được phép" }, 400);
  const r = await fetch(url.toString()).catch(() => null);
  if (!r || !r.ok) return json({ error: "Không tải được video", detail: r ? `HTTP ${r.status}` : "lỗi mạng" }, 502);
  if (Number(r.headers.get("content-length") || 0) > 90e6) return json({ error: "Video quá lớn" }, 413);
  let seen = 0;
  const cap = new TransformStream({ transform(chunk, c) { seen += chunk.byteLength; if (seen > 90e6) c.error(new Error("Video quá lớn")); else c.enqueue(chunk); } });
  return new Response(r.body.pipeThrough(cap), { headers: { "Content-Type": r.headers.get("content-type") || "video/mp4" } });
}

export async function pollVideo({ id, env }) {
  if (!id) return json({ error: "Thiếu mã tác vụ" }, 400);
  const resp = await fetch(`${baseOf(env)}/video/generations/${encodeURIComponent(id)}`, { headers: { authorization: `Bearer ${env.ANTHROPIC_API_KEY}` } }).catch(() => null);
  if (!resp || !resp.ok) return json({ error: "Không hỏi được trạng thái video", detail: resp ? `HTTP ${resp.status}: ${(await resp.text()).slice(0, 300)}` : "lỗi mạng" }, 502);
  const d = await resp.json().catch(() => ({}));
  const st = String((d && (d.status || (d.data && d.data.status))) || "").toLowerCase();
  if (/fail|error|cancel|reject/.test(st)) await logEvent(env, "video_failed", null, JSON.stringify({ id, st }));   // job đã tính ở lúc gửi, ghi sự kiện để đối soát
  if (/fail|error|cancel|reject/.test(st)) return json({ error: "Model tạo video thất bại", detail: JSON.stringify(d.error || d.fail_reason || (d.data && d.data.fail_reason) || d.message || d).slice(0, 300) }, 502);
  const ok = /complete|success|succeed|done|finish/.test(st), url = findVideoUrl(d);
  if (url && (ok || !st)) return json({ url });
  if (ok) return json({ error: "Video đã xong nhưng API không trả về đường dẫn", detail: JSON.stringify(d).slice(0, 300) }, 502);
  return json({ status: st, progress: d.progress ?? (d.data && d.data.progress) ?? "" });
}