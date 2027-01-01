import {PROFILES, matchesProfile} from "../agent-profile-v91.js";
import {skillScopeApplies} from "./skill-routing-v93.js";
import {readSkillStage} from "./skill-stage-v93.js";
import {SPECIALISTS} from "../agent-catalog-v92.js";
import { DEFAULT_AGENT_FUNCTIONS } from './agent-default-functions.js'; // ARK_INTEGRATED_V14
// Agent do admin tự tạo (persona + công cụ + model + tham số suy luận + skill + agent con), áp dụng theo tab, không cần sửa code.
// Cần chạy migrations/0002_agents_v2.sql trước. Không có DB thì coi như không có agent nào.
// Không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

import { allModels } from "./models.js";

const TASKS = [...PROFILES, "ui"];
const ROLES = ["solo", "orchestrator", "worker"];
const TTL = 15000;
// Isolate caches by actual D1 binding, coalesce simultaneous reads and invalidate
// all local entries for a changed resource. Never cache an unsuccessful read.
const caches = new WeakMap(), revisions = new Map();
async function cached(key, env, loader) {
  const db=env.DB;if(!db||typeof db!=='object')return loader();
  let entries=caches.get(db);if(!entries){entries=new Map();caches.set(db,entries);}
  const rev=revisions.get(key)||0;let c=entries.get(key);
  if(c?.rev===rev){if(c.pending)return c.pending;if(Date.now()-c.at<TTL)return c.rows;}
  c={rev,at:0,rows:null,pending:null};entries.set(key,c);
  c.pending=Promise.resolve().then(loader).then(rows=>{c.rows=rows;c.at=Date.now();return rows;}).catch(e=>{if(entries.get(key)===c)entries.delete(key);throw e;}).finally(()=>{c.pending=null;});
  return c.pending;
}
const invalidate=(...keys)=>{if(keys.includes("skills"))keys.push("skill-meta");keys.forEach(k=>revisions.set(k,(revisions.get(k)||0)+1));};

const safeJson = (s, d) => { try { const v = typeof s === "string" ? JSON.parse(s || "null") : s; return v == null ? d : v; } catch { return d; } };
const b01 = (v) => (v === false || v === 0 || v === "0" ? 0 : 1);
const csv = (v, max = 12000) => [...new Set(String(v || "").split(",").map((x) => x.trim()).filter((x) => /^[A-Za-z0-9_:.-]{1,60}$/.test(x)))].reduce((acc,x)=>acc.length+(acc?1:0)+x.length<=max?(acc?acc+","+x:x):acc,"");
const slug = (v, max = 40) => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, max);
// Skill không còn giới hạn ký tự; chỉ chặn ở trần vật lý của D1 (khoảng 2 MB mỗi dòng) để báo lỗi rõ ràng thay vì lỗi lạ.
const bigText = (v) => { const s = String(v || ""); if (new TextEncoder().encode(s).length > 1900000) throw new Error("Skill quá lớn: D1 chỉ cho phép khoảng 2 MB mỗi dòng, hãy tách thành nhiều skill nhỏ"); return s; };
const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- Tham số suy luận ----------
// Chỉ giữ khoá hợp lệ và kẹp về khoảng an toàn. Khoá không đặt = để model/nhà cung cấp dùng mặc định.
//   temperature (0-2; Anthropic tự kẹp về ≤1), top_p (0-1), top_k (1-500, chỉ Anthropic), max_tokens,
//   thinking_budget (0 = tắt; ≥1024 = bật extended thinking, chỉ Anthropic), reasoning_effort (minimal|low|medium|high, model gpt-5/o-series),
//   presence_penalty / frequency_penalty (-2..2, chỉ OpenAI), seed (OpenAI), stop (tối đa 4 chuỗi)
const num = (v, a, b) => { if (v === "" || v == null) return undefined; const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : undefined; };
export function cleanParams(raw) {
  const s = safeJson(raw, {}), o = {};
  const set = (k, v) => { if (v !== undefined) o[k] = v; };
  set("temperature", num(s.temperature, 0, 2));
  set("top_p", num(s.top_p, 0, 1));
  const tk = num(s.top_k, 1, 500); set("top_k", tk === undefined ? undefined : Math.round(tk));
  const mt = num(s.max_tokens, 256, 1000000); set("max_tokens", mt === undefined ? undefined : Math.round(mt));
  const tb = num(s.thinking_budget, 0, 128000); if (tb) set("thinking_budget", Math.max(1024, Math.round(tb)));
  if (["minimal", "low", "medium", "high"].includes(s.reasoning_effort)) o.reasoning_effort = s.reasoning_effort;
  set("presence_penalty", num(s.presence_penalty, -2, 2));
  set("frequency_penalty", num(s.frequency_penalty, -2, 2));
  const sd = num(s.seed, 0, 2147483647); set("seed", sd === undefined ? undefined : Math.round(sd));
  if (Array.isArray(s.stop)) { const st = s.stop.map((x) => String(x).slice(0, 40)).filter(Boolean).slice(0, 4); if (st.length) o.stop = st; }
  return o;
}

// ---------- Agent ----------
const toRow = (r) => ({
  id: r.id, name: r.name, tasks: r.tasks, enabled: !!r.enabled, isDefault: !!r.is_default,
  persona: r.persona || "", tools: r.tools || "", model: r.model || "",
  description: r.description || "", params: cleanParams(r.params), skills: r.skills || "",
  role: ROLES.includes(r.role) ? r.role : "solo", delegates: r.delegates || "", maxSteps: Math.max(0, Number(r.max_steps) || 0), teamMode: r.team_mode === "sequential" ? "sequential" : "parallel",
  createdAt: r.created_at, updatedAt: r.updated_at,
});

function cleanTasks(t) {
  const s = String(t || "chat").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  if (s.includes("all")) return "all";
  const ok = s.filter((x) => TASKS.includes(x));
  return (ok.length ? ok : ["chat"]).join(",");
}

const all = (env) => (!env.DB ? [] : cached("agents", env, async () => {
  const { results } = await env.DB.prepare("SELECT * FROM agents ORDER BY created_at DESC").all();
  return (results || []).map(toRow);
}));

const appliesTo = (a, task) => matchesProfile(a,task);

export async function listAll(env) { return all(env); }
export const SYSTEM_DEFAULT_ID='ark93_default';
const SYSTEM_DEFAULT={id:SYSTEM_DEFAULT_ID,name:'ARK Agent',tasks:'all',enabled:true,isDefault:false,role:'solo',description:'Agent trung tâm mặc định, tự chọn Skill phù hợp và điều phối chuyên gia khi cần.',persona:'Giữ đúng ngữ cảnh, yêu cầu, công cụ và định dạng đầu ra của ARK AI.',tools:'',model:'',params:{},skills:'',delegates:'',maxSteps:0,teamMode:'parallel'};
const virtualRows=[SYSTEM_DEFAULT,...SPECIALISTS];
export async function availableAgents(env){
 let stored=[];try{stored=await all(env)}catch(e){if(!/no such table.*agents/i.test(String(e?.message)))throw e;}
 const map=new Map(stored.map(a=>[a.id,a]));
 return [...virtualRows.map(a=>{const row=map.get(a.id);const prevTools=String(a.tools||'').split(',').filter(t=>t!=='use_skill'&&t!=='read_skill_file').join(',');return {...a,...row,...(row&&a.role==='worker'&&row.tools===prevTools?{tools:a.tools}:{}),system:true,installed:!!row};}),...stored.filter(a=>!virtualRows.some(v=>v.id===a.id)).map(a=>({...a,system:false,installed:true}))];
}
export async function listAgentsFor(env, task) { return (await availableAgents(env)).filter((a) => appliesTo(a, task)); }
export async function getAgent(env, id) { return (await availableAgents(env)).find((a) => a.id === id) || null; }

// Ưu tiên agentId người dùng chọn (nếu hợp lệ cho tab này); không có thì dùng agent is_default đầu tiên khớp tab.
// Agent role=worker không tự hiện ở ô chọn của người dùng: chỉ được gọi qua orchestrator.
export async function resolveAgent(env, task, agentId) {
  const list = (await listAgentsFor(env, task)).filter((a) => a.role !== "worker");
  if (agentId) { const hit = list.find((a) => a.id === agentId); if (hit) return hit; }
  return list.find((a) => a.isDefault && a.role !== "worker") || null;
}

// Model phải nằm trong danh sách model của máy chủ (nếu lấy được danh sách).
async function validateModel(env, model) {
  if (!model) return;
  let list; try { list = await allModels(env); } catch { return; }
  if (Array.isArray(list) && list.length && !list.some((m) => m.id === model)) throw new Error(`Model "${model}" không có trong danh sách model`);
}

function norm(d, cur = {}, selfId = "") {
  const pick = (k, dv) => (d[k] !== undefined ? d[k] : dv);
  const role = ROLES.includes(pick("role", cur.role)) ? pick("role", cur.role) : "solo";
  const skills = String(pick("skills", cur.skills) || "").trim().toLowerCase() === "all" ? "all" : csv(pick("skills", cur.skills));
  let delegates = String(pick("delegates", cur.delegates) || "").trim().toLowerCase() === "all" ? "all" : csv(pick("delegates", cur.delegates));
  if (delegates !== "all" && selfId) delegates = delegates.split(",").filter((x) => x && x !== selfId).join(",");   // không tự gọi chính mình
  if (role !== "orchestrator") delegates = "";
  const params = pick("params", cur.params);
  return {
    name: String(pick("name", cur.name ?? "Agent mới")).slice(0, 80) || "Agent mới",
    tasks: cleanTasks(pick("tasks", cur.tasks ?? "chat")),
    enabled: b01(pick("enabled", cur.enabled ?? 1)),
    is_default: b01(pick("isDefault", cur.is_default ?? 0)),
    persona: String(pick("persona", cur.persona ?? "")).slice(0, 8000),
    tools: csv(String(pick("tools", cur.tools) || "").trim() || DEFAULT_AGENT_FUNCTIONS.join(",")),
    model: String(pick("model", cur.model ?? "")).trim().slice(0, 120),
    description: String(pick("description", cur.description ?? "")).slice(0, 300),
    params: JSON.stringify(cleanParams(typeof params === "string" ? params : params || {})),
    skills, role, delegates,
    max_steps: (Number.isFinite(Number(pick("maxSteps", cur.max_steps))) ? Math.max(0, Math.floor(Number(pick("maxSteps", cur.max_steps)))) : 0),
    team_mode: pick("teamMode", cur.team_mode) === "sequential" ? "sequential" : "parallel",
  };
}

export async function createAgent(env, data) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  const id = newId("ag_"), now = Date.now(), n = norm(data || {}, {}, id);
  await validateModel(env, n.model);
  await env.DB.prepare(
    "INSERT INTO agents (id,name,tasks,enabled,is_default,persona,tools,model,description,params,skills,role,delegates,max_steps,team_mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(id, n.name, n.tasks, n.enabled, n.is_default, n.persona, n.tools, n.model, n.description, n.params, n.skills, n.role, n.delegates, n.max_steps, n.team_mode, now, now).run();
  invalidate("agents");
  return id;
}

export async function installSpecialists(env) {
  if(!env.DB)throw Error('Chưa cấu hình DB');
  const before=new Set((await listAll(env)).map(a=>a.id));const now=Date.now();
  const pending=SPECIALISTS.filter(s=>!before.has(s.id));
  if(pending.length){
    const stmts=pending.map(s=>{const n=norm(s,{},s.id);return env.DB.prepare(
      'INSERT OR IGNORE INTO agents (id,name,tasks,enabled,is_default,persona,tools,model,description,params,skills,role,delegates,max_steps,team_mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(s.id,n.name,n.tasks,n.enabled,n.is_default,n.persona,n.tools,n.model,n.description,n.params,n.skills,n.role,n.delegates,n.max_steps,n.team_mode,now,now);});
    if(typeof env.DB.batch!=='function')throw Error('D1 batch không khả dụng; chưa tạo Agent.');
    const results=await env.DB.batch(stmts);invalidate('agents');
    return {created:results.reduce((a,x)=>a+Number(x?.meta?.changes||0),0),total:SPECIALISTS.length};
  }
  return {created:0,total:SPECIALISTS.length};
}

export async function updateAgent(env, id, data) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  let cur = await env.DB.prepare("SELECT * FROM agents WHERE id = ?").bind(id).first();
  if(!cur){const v=virtualRows.find(a=>a.id===id);if(!v)throw Error('Không tìm thấy agent');const n=norm({...v,...data}, {}, id);await validateModel(env,n.model);const now=Date.now();await env.DB.prepare('INSERT INTO agents (id,name,tasks,enabled,is_default,persona,tools,model,description,params,skills,role,delegates,max_steps,team_mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,n.name,n.tasks,n.enabled,n.is_default,n.persona,n.tools,n.model,n.description,n.params,n.skills,n.role,n.delegates,n.max_steps,n.team_mode,now,now).run();invalidate('agents');return;}
  if (!cur) throw new Error("Không tìm thấy agent");
  const n = norm(data || {}, cur, id);
  if (data && data.model !== undefined) await validateModel(env, n.model);
  await env.DB.prepare("UPDATE agents SET name=?,tasks=?,enabled=?,is_default=?,persona=?,tools=?,model=?,description=?,params=?,skills=?,role=?,delegates=?,max_steps=?,team_mode=?,updated_at=? WHERE id=?")
    .bind(n.name, n.tasks, n.enabled, n.is_default, n.persona, n.tools, n.model, n.description, n.params, n.skills, n.role, n.delegates, n.max_steps, n.team_mode, Date.now(), id).run();
  invalidate("agents");
}

export async function deleteAgent(env, id) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  if(virtualRows.some(a=>a.id===id))throw Error("Agent hệ thống không xóa được; tắt trong cấu hình nếu không muốn dùng.");
  await env.DB.prepare("DELETE FROM agents WHERE id = ?").bind(id).run();
  // Gỡ agent này khỏi danh sách delegates của các orchestrator khác
  const { results } = await env.DB.prepare("SELECT id, delegates FROM agents WHERE delegates LIKE ?").bind(`%${id}%`).all();
  for (const r of results || []) {
    const next = String(r.delegates).split(",").filter((x) => x && x !== id).join(",");
    if (next !== r.delegates) await env.DB.prepare("UPDATE agents SET delegates=? WHERE id=?").bind(next, r.id).run();
  }
  invalidate("agents");
}

// Agent con mà một orchestrator được gọi. exclude = các agent đang nằm trong chuỗi gọi (chống vòng lặp A gọi B gọi A).
export async function delegatesFor(env, csvIds, exclude = []) {
  const v = String(csvIds || "").trim();
  if (!v) return [];
  const ex = new Set(exclude);
  const rows = (await availableAgents(env)).filter((a) => a.enabled && a.role === "worker" && !ex.has(a.id) && (!env._ark88Profile || matchesProfile(a,env._ark88Profile)));
  if (v.toLowerCase() === "all") return rows.filter((a) => a.role === "worker").sort((x, y) => x.createdAt - y.createdAt);
  const order = v.split(",").map((x) => x.trim()).filter(Boolean), ids = new Set(order);
  return rows.filter((a) => ids.has(a.id)).sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id));   // đúng thứ tự admin xếp (thứ tự chạy của đội)
}

export function logRun(env, r) {
  if (!env.DB) return;
  env.DB.prepare("INSERT OR IGNORE INTO agent_runs (id,parent_id,agent_id,depth,task,status,ms,user_email,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
    .bind(r.id, r.parent || "", r.agent, r.depth || 0, String(env._ark88Profile || "delegation").slice(0, 80), r.status || "ok", r.ms || 0, env._user || null, Date.now()).run().catch(() => {});
}

// ---------- Skill ----------
const toSkill = (r) => ({ id: r.id, name: r.name, description: r.description || "", instructions: r.instructions || "", enabled: !!r.enabled, createdAt: r.created_at, updatedAt: r.updated_at });
const allSkills = (env) => (!env.DB ? [] : cached("skills", env, async () => {
  const rows = (((await env.DB.prepare("SELECT * FROM skills ORDER BY name").all()).results) || []).map(toSkill), cnt = {};
  try { for (const r of ((await env.DB.prepare("SELECT skill_id, COUNT(DISTINCT path) AS n, SUM(LENGTH(content)) AS b FROM skill_files GROUP BY skill_id").all()).results) || []) cnt[r.skill_id] = r; } catch {}   // chưa chạy migration 0004 thì coi như chưa có tệp
  return rows.map((s) => ({ ...s, fileCount: (cnt[s.id] || {}).n || 0, fileBytes: (cnt[s.id] || {}).b || 0 }));
}));

// ---------- Tệp đính kèm của skill: không giới hạn số tệp và dung lượng ----------
// Mỗi tệp tách thành nhiều đoạn (idx) để vượt trần ~2 MB mỗi dòng của D1. replace=true xoá hết tệp cũ của skill trước.
const FILE_CHUNK = 400000;   // ký tự mỗi đoạn (tối đa ~1,6 MB UTF-8, dưới trần của D1)
export async function saveSkillFiles(env, skillId, files, replace = false) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  let batch = [], bytes = 0;
  const flush = async () => { if (batch.length) { await env.DB.batch(batch); batch = []; bytes = 0; } };
  const put = async (path, idx, text) => { batch.push(env.DB.prepare("INSERT OR REPLACE INTO skill_files (skill_id,path,idx,content) VALUES (?,?,?,?)").bind(skillId, path, idx, text)); bytes += text.length * 3; if (batch.length >= 50 || bytes > 8e6) await flush(); };
  if (replace) batch.push(env.DB.prepare("DELETE FROM skill_files WHERE skill_id=?").bind(skillId));
  for (const f of files || []) {
    const path = String((f && f.path) || ""), text = String((f && f.content) || "");
    if (path.length > 500) throw new Error("Đường dẫn tệp vượt quá 500 ký tự.");
    if (!path) continue;
    batch.push(env.DB.prepare("DELETE FROM skill_files WHERE skill_id=? AND path=?").bind(skillId, path));   // ghi đè tệp cùng đường dẫn
    let i = 0, k = 0;
    do {
      let e = Math.min(text.length, i + FILE_CHUNK);
      if (e < text.length) { const c = text.charCodeAt(e - 1); if (c >= 0xd800 && c <= 0xdbff) e--; }   // không cắt giữa cặp ký tự đại diện
      await put(path, k++, text.slice(i, e)); i = e;
    } while (i < text.length);
  }
  await flush(); invalidate("skills");
}
export async function listSkillFiles(env, skillId) {
  if (!env.DB) return [];
  try { return (((await env.DB.prepare("SELECT path, SUM(LENGTH(content)) AS size FROM skill_files WHERE skill_id=? GROUP BY path ORDER BY path").bind(skillId).all()).results) || []).map((r) => ({ path: r.path, size: r.size })); } catch { return []; }
}
export async function readSkillFile(env, skillId, path) {
  if (!env.DB) return null;
  try { const rs = ((await env.DB.prepare("SELECT content FROM skill_files WHERE skill_id=? AND path=? ORDER BY idx").bind(skillId, path).all()).results) || []; return rs.length ? rs.map((r) => r.content).join("") : null; } catch { return null; }
}

// ---------- Skill toàn cục theo tab ----------
// Lưu trong bảng settings (key "skill_tabs") dạng { "<skillId>": "chat,code" | "all" }: skill áp dụng cho các tab này
// mà KHÔNG cần gắn vào agent. Không cần migration vì bảng settings đã có (settings.js tự tạo).
const parseTabs = (v) => { const s = String(v || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean); return s.includes("manual") ? "manual" : s.includes("auto") ? "auto" : s.includes("all") ? "all" : [...new Set(s.filter((x) => TASKS.includes(x)))].join(","); };
export async function getSkillTabs(env) {
  if (!env.DB) return {};
  return cached("skilltabs", env, async () => {
    try {
      const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'skill_tabs'").first();
      const o = safeJson(r && r.value, {}), out = {};
      for (const [id, v] of Object.entries(o && typeof o === "object" ? o : {})) { const t = parseTabs(v); if (t) out[id] = t; }
      return out;
    } catch { return {}; }   // bảng settings chưa tồn tại: coi như chưa có skill toàn cục nào
  });
}
export function validateSkillScope93(tabs){const parts=[...new Set(String(Array.isArray(tabs)?tabs.join(','):tabs||'').split(',').map(x=>x.trim()).filter(Boolean))];if(!parts.length)return 'auto';if(parts.some(x=>!TASKS.includes(x)&&!['auto','manual','all'].includes(x))||parts.length>1&&parts.some(x=>['auto','manual','all'].includes(x)))throw Error('Phạm vi Skill không hợp lệ.');return parts.join(',');}
export async function setSkillTabs(env, skillId, tabs) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)").run();
  const t=validateSkillScope93(tabs);
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(skillId))throw Error('ID skill không hợp lệ.');
  await env.DB.prepare("INSERT OR IGNORE INTO settings (key,value) VALUES ('skill_tabs','{}')").run();
  await env.DB.prepare("UPDATE settings SET value=json_set(CASE WHEN json_valid(value) THEN CASE WHEN json_type(value)='object' THEN value ELSE '{}' END ELSE '{}' END,?,?) WHERE key='skill_tabs'").bind('$."'+skillId+'"',t).run();
  invalidate("skilltabs");
}
// Id các skill toàn cục áp dụng cho tab này (chỉ skill còn đang bật mới được nạp ở skillsFor)
export async function globalSkillIds(env, task) {
  const m = await getSkillTabs(env);
  return Object.keys(m).filter((id) => skillScopeApplies(m[id],task));
}

export async function listSkills(env) { return allSkills(env); }
// Routing reads metadata, not every full SKILL.md or aggregated attachment body.
export async function listSkillRoutingRows(env){return !env.DB?[]:cached('skill-meta',env,async()=>{
 const r=await env.DB.prepare("SELECT id,name,description,enabled,updated_at, CASE WHEN LENGTH(TRIM(instructions))>0 THEN 1 ELSE 0 END AS has_instructions FROM skills WHERE enabled=1 ORDER BY name").all();
 return (r.results||[]).map(x=>({id:x.id,name:x.name,description:x.description||'',enabled:!!x.enabled,hasInstructions:!!x.has_instructions,updatedAt:x.updated_at}));
});}
export async function loadSelectedSkillRows(env,ids){if(!env.DB||!ids.length)return [];const found=new Map(),unique=[...new Set(ids)];for(let i=0;i<unique.length;i+=80){const group=unique.slice(i,i+80);const clause=` WHERE s.enabled=1 AND s.id IN (${group.map(()=>'?').join(',')})`;let r;try{r=await env.DB.prepare("SELECT s.*, EXISTS(SELECT 1 FROM skill_files sf WHERE sf.skill_id=s.id) AS has_files FROM skills s"+clause).bind(...group).all();}catch{r=await env.DB.prepare("SELECT s.* FROM skills s"+clause).bind(...group).all();}for(const raw of r.results||[])found.set(raw.id,{...toSkill(raw),fileCount:raw.has_files?1:0});}return unique.map(id=>found.get(id)).filter(Boolean);}

// csvIds: "all" hoặc danh sách id/tên; rỗng = không dùng skill nào
export async function skillsFor(env, csvIds) {
  const v = String(csvIds || "").trim();
  if (!v) return [];
  const rows=await listSkillRoutingRows(env);
  const set=new Set(v.split(",").map(x=>x.trim()));
  return loadSelectedSkillRows(env,rows.filter(s=>v.toLowerCase()==="all"||set.has(s.id)||set.has(s.name)).map(s=>s.id));
}
export async function createSkill(env, d) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  const name = slug(d.name); if (!name) throw new Error("Tên skill chỉ gồm chữ, số, gạch dưới");
  const id = newId("sk_"), now = Date.now();
  await env.DB.prepare("INSERT INTO skills (id,name,description,instructions,enabled,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
    .bind(id, name, String(d.description || ""), bigText(d.instructions), b01(d.enabled ?? 1), now, now).run();
  invalidate("skills"); return id;
}
export async function updateSkill(env, id, d) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  const cur = await env.DB.prepare("SELECT * FROM skills WHERE id=?").bind(id).first(); if (!cur) throw new Error("Không tìm thấy skill");
  if(String(cur.name).includes('_gh93_stage_')){const stage=await readSkillStage(env,id);if(!stage?.done&&(d.name!==undefined&&d.name!==cur.name||d.enabled!==undefined&&b01(d.enabled)))throw Error('Skill chưa nhập xong; không thể đổi tên hoặc bật.');}
  await env.DB.prepare("UPDATE skills SET name=?,description=?,instructions=?,enabled=?,updated_at=? WHERE id=?").bind(
    d.name !== undefined ? slug(d.name) || cur.name : cur.name,
    d.description !== undefined ? String(d.description) : cur.description,
    d.instructions !== undefined ? bigText(d.instructions) : cur.instructions,
    d.enabled !== undefined ? b01(d.enabled) : cur.enabled, Date.now(), id).run();
  invalidate("skills");
}
export async function deleteSkill(env, id) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  await env.DB.prepare("DELETE FROM skills WHERE id=?").bind(id).run();
  try { await env.DB.prepare("DELETE FROM skill_files WHERE skill_id=?").bind(id).run(); } catch {}
  try { if(/^[A-Za-z0-9_-]{1,128}$/.test(id)) await env.DB.prepare("UPDATE settings SET value=json_remove(value,?) WHERE key='skill_tabs' AND json_valid(value)").bind('$."'+id+'"').run(); invalidate("skilltabs"); } catch {}   // gỡ khỏi danh sách skill toàn cục
  try{await env.DB.prepare("DELETE FROM settings WHERE key=?").bind("ark93_skill_import_"+id).run()}catch{}
  invalidate("skills");
}

// ---------- Công cụ tuỳ biến (webhook) ----------
const PTYPES = ["string", "number", "boolean"];
function cleanProps(p) {
  const src = safeJson(p, {}), out = {};
  for (const [k, v] of Object.entries(src && typeof src === "object" ? src : {}).slice(0, 12)) {
    const key = slug(k, 30); if (!key) continue;
    out[key] = { type: PTYPES.includes(v && v.type) ? v.type : "string", description: String((v && v.description) || "").slice(0, 200) };
  }
  return out;
}
const toTool = (r) => ({ id: r.id, name: r.name, label: r.label || r.name, description: r.description || "", props: cleanProps(r.props), required: String(r.required || "").split(",").map((x) => x.trim()).filter(Boolean), url: r.url, method: r.method === "POST" ? "POST" : "GET", headers: safeJson(r.headers, {}), enabled: !!r.enabled, createdAt: r.created_at, updatedAt: r.updated_at });
const allTools = (env) => (!env.DB ? [] : cached("tools", env, async () => (((await env.DB.prepare("SELECT * FROM custom_tools ORDER BY name").all()).results) || []).map(toTool)));

export async function listCustomTools(env, onlyEnabled) { const l = await allTools(env); return onlyEnabled ? l.filter((t) => t.enabled) : l; }
function normTool(d, cur = {}) {
  const url = String(d.url !== undefined ? d.url : cur.url || "").trim();
  if (!/^https?:\/\//i.test(url)) throw new Error("URL công cụ phải bắt đầu bằng http:// hoặc https://");
  const headers = safeJson(d.headers !== undefined ? d.headers : cur.headers, {});
  const props = cleanProps(d.props !== undefined ? d.props : cur.props);
  return {
    name: slug(d.name !== undefined ? d.name : cur.name, 30), label: String(d.label !== undefined ? d.label : cur.label || "").slice(0, 60),
    description: String(d.description !== undefined ? d.description : cur.description || "").slice(0, 600),
    props: JSON.stringify(props), required: String(d.required !== undefined ? d.required : cur.required || "").split(",").map((x) => slug(x, 30)).filter((x) => props[x]).join(","),
    url: url.slice(0, 500), method: (d.method || cur.method) === "POST" ? "POST" : "GET",
    headers: JSON.stringify(Object.fromEntries(Object.entries(headers && typeof headers === "object" ? headers : {}).slice(0, 10).map(([k, v]) => [String(k).slice(0, 60), String(v).slice(0, 400)]))),
    enabled: b01(d.enabled !== undefined ? d.enabled : cur.enabled ?? 1),
  };
}
export async function createCustomTool(env, d) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  const n = normTool(d); if (n.name.length < 2) throw new Error("Tên công cụ quá ngắn");
  const id = newId("ct_"), now = Date.now();
  await env.DB.prepare("INSERT INTO custom_tools (id,name,label,description,props,required,url,method,headers,enabled,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id, n.name, n.label, n.description, n.props, n.required, n.url, n.method, n.headers, n.enabled, now, now).run();
  invalidate("tools"); return id;
}
export async function updateCustomTool(env, id, d) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  const cur = await env.DB.prepare("SELECT * FROM custom_tools WHERE id=?").bind(id).first(); if (!cur) throw new Error("Không tìm thấy công cụ");
  const n = normTool(d, cur);
  await env.DB.prepare("UPDATE custom_tools SET name=?,label=?,description=?,props=?,required=?,url=?,method=?,headers=?,enabled=?,updated_at=? WHERE id=?")
    .bind(n.name || cur.name, n.label, n.description, n.props, n.required, n.url, n.method, n.headers, n.enabled, Date.now(), id).run();
  invalidate("tools");
}
export async function deleteCustomTool(env, id) {
  if (!env.DB) throw new Error("Chưa cấu hình DB");
  await env.DB.prepare("DELETE FROM custom_tools WHERE id=?").bind(id).run(); invalidate("tools");
}
// V63 Marketplace writes only approved versions and invalidates local caches.
export function invalidateMarketSkillsV63(){invalidate("skills","skilltabs");}
