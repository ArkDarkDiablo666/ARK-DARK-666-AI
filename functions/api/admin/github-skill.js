import {readSkillStage,writeSkillStage} from "../../../lib/gen/skill-stage-v93.js";
// Route: POST /api/admin/github-skill (chỉ admin). Nhập skill từ GitHub kèm MỌI tệp đi kèm, không giới hạn số tệp và dung lượng.
//   {action:"scan",   url}                      -> {repo, ref, truncated, skills:[{path, dir, files}]}   (liệt kê mọi SKILL.md)
//   {action:"import", url, path, cursor, id}    -> {id, name, done, next, total, saved, binary}
//     Mỗi lượt gọi xử lý một phần các tệp (để không vượt giới hạn lệnh gọi mỗi request của Cloudflare); giao diện tự gọi lại
//     với cursor=next cho tới khi done=true. Tệp được lưu vào bảng skill_files (migrations/0004_skill_files.sql), mỗi tệp tách
//     thành nhiều đoạn nên không bị trần 2 MB của D1. Tệp nhị phân (ảnh, zip...) bị bỏ qua vì không lưu được dạng chữ.
// Đặt tại functions/api/admin/github-skill.js
// Biến môi trường (tuỳ chọn): GITHUB_TOKEN (nâng hạn mức GitHub, đọc repo private), GH_SUBREQ (số lệnh gọi GitHub mỗi lượt, mặc định 40;
// gói Workers trả phí nâng được lên vài trăm để nhập nhanh hơn). Skill nhập ở trạng thái tắt cho đến khi Admin kiểm tra và bật; skill trùng tên được cập nhật và tệp cũ được thay mới.
import { verifyGoogle, isAdmin, logEvent } from "../../../lib/auth.js";
import { listSkills, createSkill, updateSkill, saveSkillFiles } from "../../../lib/gen/agents.js";

const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const slug = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);

function parseRepo(u) {
  u = String(u || "").trim();
  const web = /github\.com/i.test(u);
  const m = u.match(/github\.com\/([^\/\s]+)\/([^\/\s#?]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^\/\s]+)(?:\/(.+?))?)?\/?(?:[?#].*)?$/i) || u.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (!m) return null;
  return { o: m[1], r: m[2], ref: (web && m[3]) || "", path: ((web && m[4]) || "").replace(/\/?SKILL\.md$/i, "") };
}

function parseSkillMd(t) {
  const m = t.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?([\s\S]*)$/), meta = {};
  let body = t;
  if (m) {
    body = m[2];
    const lines = m[1].split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const k = lines[i].match(/^([\w-]+):\s*(.*)$/); if (!k) continue;
      let v = k[2].trim();
      if (/^[>|][+-]?$/.test(v)) { const buf = []; while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) buf.push(lines[++i].trim()); v = buf.join(" "); }
      meta[k[1]] = v.replace(/^["']|["']$/g, "");
    }
  }
  return { name: meta.name || "", description: meta.description || "", body: body.trim() };
}

const headers = (env, accept) => ({ "User-Agent": "ArkAI-SkillImporter", Accept: accept || "application/vnd.github+json", ...(env.GITHUB_TOKEN ? { Authorization: "Bearer " + env.GITHUB_TOKEN } : {}) });
async function gh(env, st, path, accept) {
  st.n++;
  const r = await fetch("https://api.github.com" + path, { headers: headers(env, accept) });
  if (!r.ok) throw new Error(r.status === 404 ? "Không tìm thấy repo, nhánh hoặc tệp (repo private cần GITHUB_TOKEN)" : r.status === 403 || r.status === 429 ? "GitHub đang giới hạn lượt gọi (đặt GITHUB_TOKEN để tăng hạn mức)" : "GitHub lỗi " + r.status);
  return r;
}
async function loadTree(env, st, p) {
  if (!p.ref) p.ref = (await (await gh(env, st, `/repos/${p.o}/${p.r}`)).json()).default_branch || "main";
  const d = await (await gh(env, st, `/repos/${p.o}/${p.r}/git/trees/${encodeURIComponent(p.ref)}?recursive=1`)).json();
  return { blobs: (d.tree || []).filter((x) => x.type === "blob"), truncated: !!d.truncated };
}
const isSkillMd = (x) => /(^|\/)SKILL\.md$/i.test(x);
const dirOf = (path) => path.replace(/\/?SKILL\.md$/i, "");
// Mọi tệp nằm trong thư mục skill, trừ SKILL.md, thư mục .git / node_modules và thư mục của skill con (skill khác nằm lồng bên trong)
function attachments(blobs, dir, otherDirs) {
  const pre = dir ? dir + "/" : "";
  return blobs.filter((x) => x.path.startsWith(pre) && !isSkillMd(x.path) && !/(^|\/)(\.git|node_modules)\//.test(x.path)
    && !otherDirs.some((d) => d && d !== dir && x.path.startsWith(d + "/") && d.length > dir.length)).sort((a, b) => a.path.localeCompare(b.path));
}
const readBytes = async (env, st, p, path) => new Uint8Array(await (await gh(env, st, `/repos/${p.o}/${p.r}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(p.ref)}`, "application/vnd.github.raw+json")).arrayBuffer());
const isBinary = (u8) => { const n = Math.min(u8.length, 8000); for (let i = 0; i < n; i++) if (u8[i] === 0) return true; return false; };

export async function onRequestPost({ request, env }) {
  const me = await verifyGoogle(request.headers.get("x-google-id"), env).catch(() => null);
  if (!isAdmin(me, env)) return J({ error: "Chỉ admin được dùng" }, 403);
  try {
    const body = await request.json().catch(() => ({}));
    const p = parseRepo(body.url);
    if (!p) return J({ error: "Link GitHub không hợp lệ" }, 400);
    const st = { n: 0, max: Math.max(2,Math.min(35,Number(env.GH_SUBREQ)||25)) }; // ARK_V45_STAGE_IMPORT
    const { blobs, truncated } = await loadTree(env, st, p);
    if (truncated) throw new Error("Danh sách file GitHub bị cắt cụt. Hãy chọn thư mục nhỏ hơn.");
    const pre = p.path ? p.path + "/" : "";
    const skillDirs = blobs.filter((x) => isSkillMd(x.path)).map((x) => dirOf(x.path));

    if (body.action === "scan") {
      const skills = blobs.filter((x) => isSkillMd(x.path) && (!pre || x.path.startsWith(pre))).slice(0, 500)
        .map((x) => { const dir = dirOf(x.path); return { path: x.path, dir, files: attachments(blobs, dir, skillDirs).length }; });
      return J({ repo: `${p.o}/${p.r}`, ref: p.ref, truncated, skills });
    }

    if (body.action === "import") {
      const path = String(body.path || "");
      if (!blobs.some((x) => x.path === path) || !isSkillMd(path)) throw new Error("Không có SKILL.md này trong repo");
      const dir = dirOf(path), files = attachments(blobs, dir, skillDirs), cursor = Number(body.cursor||0);
      if(!Number.isSafeInteger(cursor)||cursor<0||cursor>files.length)throw Error("Cursor nhập không hợp lệ.");
      let id = String(body.id || ""), name = "";
      if (cursor === 0) {
        const meta = parseSkillMd(new TextDecoder().decode(await readBytes(env, st, p, path)));
        name = slug(meta.name || dir.split("/").pop() || p.r);
        if (!name) throw new Error("Không đặt được tên skill");
        const data = { name, description: meta.description, instructions: meta.body, enabled: false };
        const suffix = crypto.randomUUID().replace(/-/g, "").slice(0,8);
        const stageName = (name.slice(0,20) + "_gh93_stage_" + suffix).slice(0,40);
        id = await createSkill(env,{...data,name:stageName,enabled:false,description:(meta.description||"").slice(0,2000)});
        await writeSkillStage(env,id,{repo:`${p.o}/${p.r}`,ref:p.ref,path,total:files.length,next:0,done:false});
        // Chỉ tạo bản nháp tắt; không xóa hoặc ghi đè skill đang hoạt động.
      } else {
        const s = (await listSkills(env)).find((x) => x.id === id);
        if (!s || !/(?:_gh_stage_|_gh93_stage_)/.test(String(s.name||"")) || (s.enabled!==false && s.enabled!==0)) throw new Error("Không tìm thấy bản nháp nhập GitHub hợp lệ");
        if(String(s.name).includes("_gh93_stage_")){const stage=await readSkillStage(env,id);if(!stage||stage.done||stage.repo!==`${p.o}/${p.r}`||stage.ref!==p.ref||stage.path!==path||stage.total!==files.length||stage.next!==cursor)throw Error("Checkpoint nhập không khớp; hãy quét và nhập lại.");}
        name = s.name;
      }
      const got = []; let idx = cursor, binary = 0;
      while (idx < files.length && st.n < st.max) {
        const f = files[idx++], u8 = await readBytes(env, st, p, f.path);
        if (isBinary(u8)) { binary++; continue; }
        got.push({ path: f.path.slice(dir ? dir.length + 1 : 0), content: new TextDecoder().decode(u8) });
      }
      if (got.length) await saveSkillFiles(env, id, got, false);
      const staged=await readSkillStage(env,id);if(staged)await writeSkillStage(env,id,{...staged,next:idx,done:idx>=files.length});
      if (idx >= files.length) await logEvent(env, "skill_github_import", me.email, JSON.stringify({ repo: `${p.o}/${p.r}`, skill: name, files: files.length })).catch(() => {});
      return J({ id, name, done: idx >= files.length, next: idx, total: files.length, saved: got.length, binary, review_required:true });
    }
    return J({ error: "action phải là scan hoặc import" }, 400);
  } catch (e) { return J({ error: String((e && e.message) || e) }, 400); }
}
