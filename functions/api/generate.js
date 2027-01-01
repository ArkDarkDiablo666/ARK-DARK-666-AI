import {requireWorkspaceAdmin} from "../../lib/workspace-admin-v77.js";
import {configureTeam,runtimeEnv,purpose} from "../../lib/agent-runtime-v91.js";
import {catalogTask,baseProfile,newState,defaultTeam,profileKind} from "../../lib/agent-profile-v91.js";
import {readPolicy,profileFor,checkFiles,applyCaps} from "../../lib/user-policy-v88.js";
import { startRequestTrace74 } from "../../lib/observability74.js";
import { recordSkillMetricsV63 } from "../../lib/gen/ark-skill-metrics-v63.js"; // ARK_SKILL_METRICS_V63
// ARK_MODEL_REQUEST_SYSTEM_V20
// ARK_REVIEW_REFERENCES_V2
// Cloudflare Pages Function: POST /api/generate
// Biến môi trường:
//   ANTHROPIC_API_KEY (bắt buộc, dạng secret)
//   CLAUDE_MODEL      (tuỳ chọn, mặc định claude-sonnet-5-5; rẻ hơn: claude-haiku-4-5-20251001)
//   API_BASE_URL      (tuỳ chọn, mặc định https://api.anthropic.com/v1; dùng gateway thì đặt URL gateway)
//   API_FORMAT        (tuỳ chọn; chỉ là định dạng dự phòng cho model không có trong danh sách. Thường KHÔNG cần đặt)
//   MODEL_LIST        (tuỳ chọn, ngăn cách bằng dấu phẩy; có thể ghi rõ "anthropic:claude-opus-4.6,openai:gpt-5.4". Bỏ trống thì tự gọi cả 2 định dạng để lấy danh sách model từ {API_BASE_URL}/models)
//   MAX_TOKENS_VIDEO  (tuỳ chọn, mặc định tính theo thời lượng)
//   MAX_TOKENS_CODE   (tuỳ chọn, mặc định 32000; tối đa nên 64000, không đặt hàng trăm nghìn)
//   MAX_OUTPUT_CAP    (tuỳ chọn, trần tuyệt đối cho mọi max_tokens; để trống = không đặt trần, model tự giới hạn theo khả năng thật)
//   MAX_TOKENS_CHAT   (tuỳ chọn, mặc định 4000)
//   MAX_TOKENS_IMAGE  (tuỳ chọn, mặc định 16000)
//   MAX_TOKENS_UI     (tuỳ chọn, mặc định 32000, dùng cho thiết kế giao diện)
//   PROMPT_CACHE      (tuỳ chọn; mặc định tự bật khi gọi API chính thức api.anthropic.com. Đặt 1 để ép bật với gateway hỗ trợ cache_control, 0 để tắt)
//   MAX_TOKENS_SUMMARY (tuỳ chọn, mặc định 800, dùng cho bản tóm tắt tự động của Chat)
//   MODEL_CHAT / MODEL_IMAGE / MODEL_VIDEO / MODEL_CODE  (tuỳ chọn, model mặc định riêng cho từng tab; bỏ trống thì dùng CLAUDE_MODEL)
//   MODEL_EXCLUDE     (tuỳ chọn, regex loại thêm model khỏi danh sách, ví dụ: nano|preview)
//   MODEL_ROUTE       (tuỳ chọn, model dùng để đoán tin nhắn thuộc tab nào; nên chọn model nhỏ, rẻ. Bỏ trống thì dùng model chat mặc định)
//   MODEL_REVIEW     (tuỳ chọn, model dùng để tự review code vừa sinh; nên chọn model nhỏ, rẻ. Bỏ trống thì dùng MODEL_ROUTE rồi model chat mặc định)
//   TAVILY_API_KEY / BRAVE_API_KEY  (tuỳ chọn; bật tìm web cho Chat và agent tham khảo thiết kế)
//   MODEL_PRIORITY   (tuỳ chọn, regex; model khớp được xếp lên đầu danh sách, ví dụ: argon|gemini-3.1-pro. Gemini luôn đứng trước Claude và các bên khác)
//   LANGFUSE_SECRET_KEY + LANGFUSE_PROJECT_ID (tuỳ chọn; bật OTLP Langfuse, không xuất prompt/đáp án/email)
//   LANGFUSE_BASE_URL (mặc định https://cloud.langfuse.com), LANGFUSE_ENVIRONMENT (production), LANGFUSE_ENABLED=0 để tắt
//   (đã bỏ ACCESS_CODE: không còn bắt nhập mật khẩu; dùng REQUIRE_LOGIN=1 nếu muốn bắt đăng nhập Google)

import { verifyGoogle, touchUser, logEvent } from "../../lib/auth.js";
import { recordActivity } from "../../lib/activity.js"; // ARK_ACTIVITY_V1_GENERATE
import { newSink, billingMode, costVnd } from "../../lib/usage.js";
import { json, cleanFiles, cleanHistory, cleanCodeFiles, extractJson, salvageScenes } from "../../lib/gen/common.js";
import { proxyVideo, filmScript, planVideo, frameNote, pollVideo, startVideo, SYSTEM_PROMPT, MESH_PROMPT } from "../../lib/gen/video.js";
import { getModels, resolveModel, harnessFor } from "../../lib/gen/models.js";
import { agentOn } from "../../lib/gen/agent.js";
import { runTeam } from "../../lib/gen/team.js";
import { reviewCode } from "../../lib/gen/review.js";
import { routeIntent, siteIntent, planSite, buildSiteStep, cleanSite } from "../../lib/gen/site.js";
import { generateUi } from "../../lib/gen/ui.js";
import { generateCode } from "../../lib/gen/code.js";
import { studioAnalyze, studioBuild } from "../../lib/gen/studio.js";
import { generateSummary, generateChat } from "../../lib/gen/chat.js";
import { generateImage } from "../../lib/gen/image.js";
import { withExecRules, withAgentPersona } from "../../lib/gen/context.js";
import { callClaude } from "../../lib/gen/client.js";
import { resolveAgent, globalSkillIds } from "../../lib/gen/agents.js";
import { prepareTaskSkills } from "../../lib/gen/auto-task-skills-v61.js"; // ARK_WORKSPACE_SKILLS_V61

export async function onRequestGet({ request, env }) {
  return json({ ok: true });
}

// Mỗi request: xác thực Google, đếm token/chi phí từ usage của nhà cung cấp, ghi một dòng vào bảng usage (D1).
// Không lưu nội dung câu hỏi hay prompt.
async function arkSuiteOriginalPost(ctx) {
  const t0 = Date.now();
  const meta = await ctx.request.json().catch(() => null);
  if(!meta||typeof meta!=="object"||Array.isArray(meta))return json({error:"Body không hợp lệ."},400);
  const user = await verifyGoogle(ctx.request.headers.get("x-google-id"), ctx.env).catch(() => null);
  if (ctx.env.REQUIRE_LOGIN === "1" && !user && meta.mode !== "models") return json({ error: "Cần đăng nhập Google để dùng ứng dụng." }, 401);
  if (user) await touchUser(ctx.env, user).catch(() => {});

  const sink = newSink();
  const arkSkillMetricV63 = {};
  let env = { ...ctx.env, _arkSkillMetricV63: arkSkillMetricV63, _sink: sink, _user: user ? user.email : "" };   // _user: để công cụ ghi nhớ (memory) và nhật ký agent biết người dùng nào
  // V91: only the verified Admin cookie path grants exemption. The ordinary User page is limited.
  const admin=ctx._ark91VerifiedAdmin===true;
  let policy,profile;try{policy=await readPolicy(ctx.env);profile=profileFor(meta,admin)}catch(e){return json({error:e.message||"Không đọc được chính sách."},/chỉ dành cho Admin/.test(e.message)?403:503);}
  if(!admin){try{if(meta.mode!=="models")checkFiles(meta,policy)}catch(e){return json({error:e.message,code:"ARK88_FILE_LIMIT"},413);}}
  env={...env,_ark93SkipSkills:["summarize","route","site-intent"].includes(meta.mode),_ark92Signal:ctx.request.signal,_ark91Admin:admin,_ark88Policy:policy,_ark88Profile:profile,_ark91State:newState(policy.teams[profile]||defaultTeam(),admin)};
  if(!admin)env=applyCaps(env,policy);else delete env.MAX_OUTPUT_CAP;
  const finishTrace = startRequestTrace74(env, ctx, { task: String(meta.mode || meta.task || "chat"), stream: !!meta.stream });
  let res;
  try { res = await handlePost({ body: meta, env }); }
  catch (e) { res = json({ error: String((e && e.message) || e) }, e?.ark91Budget ? 429 : e?.ark88Model ? 422 : 500); }
  sink.seal();

  const info = {
    task: String(meta.task || meta.mode || meta.kind || "chat").slice(0, 40),
    model: String(meta.model || "").slice(0, 120),
    stream: meta.stream ? 1 : 0,
    ip: ctx.request.headers.get("CF-Connecting-IP") || "",
    country: (ctx.request.cf && ctx.request.cf.country) || "",
    ua: (ctx.request.headers.get("user-agent") || "").slice(0, 160),
  };
  const write = async () => {
    if (!ctx.env.DB || ctx.env.LOG_DISABLE === "1") return;
    if (meta.mode === "models") return;   // chỉ liệt kê model: không tốn token, không ghi (tránh rác khi tải sẵn trước đăng nhập, và tránh tính nhầm giá request)
    // Model tính theo request nhưng không đi qua callOnce (ví dụ tạo ảnh/video): đếm một lượt cho request này
    if (!sink.items.length && res.status < 400 && info.model && billingMode(ctx.env, info.model) === "request") {
      sink.items.push({ model: info.model, in: 0, cr: 0, cw: 0, out: 0 });
    }
    const items = sink.items;
    const t = { in: 0, cr: 0, cw: 0, out: 0 };
    let cost = 0, priced = items.length > 0;
    for (const it of items) {
      t.in += it.in; t.cr += it.cr; t.cw += it.cw; t.out += it.out;
      const c = costVnd(ctx.env, it.model, it);
      if (c == null) priced = false; else cost += c;
    }
    const tk = (x) => x.in + x.cr + x.cw + x.out;
    const model = items.length ? items.reduce((a, b) => (tk(b) > tk(a) ? b : a)).model : info.model;   // model dùng nhiều token nhất (khi có fallback)
    await ctx.env.DB.prepare(
      "INSERT INTO usage (ts,user_email,ip,country,ua,task,model,stream,status,ok,ms,calls,tok_in,tok_cr,tok_cw,tok_out,cost_vnd) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(
      t0, user ? user.email : null, info.ip, info.country, info.ua, info.task, model,
      info.stream, res.status, res.status < 400 ? 1 : 0, Date.now() - t0, items.length,
      t.in, t.cr, t.cw, t.out, priced ? cost : null
    ).run();
    if (ctx.env.ARK_SKILL_METRICS !== "0") await recordSkillMetricsV63(ctx.env.DB, arkSkillMetricV63, {task:info.task,model,calls:items.length,t,ms:Date.now()-t0,ok:res.status<400});
    // Ghi tác vụ đã được server xử lý, không ghi prompt/URL/file/secret.
    const modeName = String(meta.mode || info.task || 'chat').slice(0,40);
    const helperModes = new Set(['summarize','route','site-intent','frame-note','video-poll','video-plan']);
    const trace_id = crypto.randomUUID().replace(/-/g,'');
    await recordActivity(ctx.env, {
      category: helperModes.has(modeName)?(modeName==='video-poll'?'log_system':'request_system'):'request_user',
      actor:user?.email||null, action:'ai.'+modeName,
      status:res.status<400?'ok':'error',trace_id,
      duration_ms:Date.now()-t0,
      detail:{mode:modeName,model:model||'',http:res.status,calls:items.length,tokens:tk(t),cost_vnd:priced?cost:0,stream:!!info.stream}
    });
    // Một lần gọi model nền là một Request hệ thống riêng.
    if (ctx.env.ACTIVITY_LOG_PROVIDER_CALLS !== '0') {
      for (const it of items.slice(0,12)) {
        await recordActivity(ctx.env, {
          category:'request_system',actor:user?.email||null,action:'model.call',
          status:res.status<400?'ok':'error',trace_id,
          detail:{model:it.model||'',tokens:tk(it),source:modeName}
        });
      }
    }
    if (res.status>=400) await recordActivity(ctx.env,{
      category:'log_system',actor:user?.email||null,action:'ai.request_failed',
      status:'error',trace_id,detail:{mode:modeName,http:res.status}
    });
    // USAGE_DEBUG=1: ghi usage thô của nhà cung cấp vào nhật ký (kind usage_raw) để đối chiếu số đã chuẩn hoá
    if (ctx.env.USAGE_DEBUG === "1") await logEvent(ctx.env, "usage_raw", user && user.email, JSON.stringify(items.map((i) => ({ m: i.model, in: i.in, cr: i.cr, cw: i.cw, out: i.out, raw: i.raw }))));
    // Dọn dữ liệu quá 30 ngày (chạy ngẫu nhiên khoảng 1% lượt để không tốn thêm truy vấn)
    if (Math.random() < 0.01) {
      const cut = Date.now() - 30 * 864e5;
      await ctx.env.DB.batch([
        ctx.env.DB.prepare("DELETE FROM usage WHERE ts < ?").bind(cut),
        ctx.env.DB.prepare("DELETE FROM events WHERE ts < ?").bind(cut),
      ]).catch(() => {});
    }
  };
  // Với stream, chờ luồng kết thúc (tối đa 2 phút) rồi mới ghi; không làm chậm phản hồi
  const finished = Promise.race([sink.done, new Promise((r) => setTimeout(r, 120000))]);
  if (ctx.waitUntil) ctx.waitUntil(finished.then(write).catch(() => {}));
  return finishTrace(res);
}

async function handlePost({ body, env }) {
  if (!env.ANTHROPIC_API_KEY) {
    return json({ error: "Server chưa cấu hình ANTHROPIC_API_KEY" }, 500);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Body phải là một đối tượng JSON" }, 400);


  // ARK_FIGMA_NO_FAKE_EDIT_V1

  const figmaSource =
    String(body.prompt || "");

  const figmaUrl =
    /https:\/\/(?:www\.)?figma\.com\/(?:design|file|board)\/[A-Za-z0-9_-]{8,120}/i
      .test(figmaSource);

  const figmaExplicit =
    /\bfigma\b/i.test(figmaSource);

  const figmaAction =
    /đọc|xem|sửa|chỉnh|đổi|thay|tìm|kiểm tra|phân tích|liệt kê|xoá|xóa|layer|node|frame|component|sidebar|inspect|modify|update|edit/i
      .test(figmaSource);

  const figmaNew =
    /(?:tạo|thiết kế|dựng|xây)\s+(?:(?:một|bản|mẫu|các)\s+)?(?:giao diện|website|trang web|landing\s*page|mockup)\s+mới/i
      .test(figmaSource);

  const figmaComponentEdit =
    /\b(?:sidebar|side[ -]?bar|layer|component)\b/i
      .test(figmaSource) &&
    /sửa|chỉnh|đổi|thay|move|resize|edit/i
      .test(figmaSource);

  const figmaExisting =
    (figmaUrl && (figmaAction || !figmaNew)) ||
    (figmaExplicit && figmaAction && !figmaNew) ||
    (figmaComponentEdit && !figmaNew);

  const wrongModes = [
    "image",
    "ui",
    "site-plan",
    "site-build",
    "studio-analyze",
    "studio-build",
    "code"
  ];

  if (
    figmaExisting &&
    wrongModes.includes(body.mode)
  ) {
    return json({
      error:
        "Yêu cầu chỉnh sửa file Figma hiện có không được chuyển sang Tạo giao diện. " +
        "Hãy sử dụng Chat/Agent với figma_read, figma_find và figma_edit. " +
        "Nếu thiếu quyền hoặc chưa kết nối, cần báo lỗi cụ thể."
    }, 409);
  }


  if (body.mode === "video-proxy") return proxyVideo(String(body.url || ""));
  if (body.mode === "models") return json(await getModels(env, catalogTask(env._ark88Profile), false));
  if (body.mode === "film-script") {
    const agent = await configureTeam(env,env._ark88Profile,String(body.agentId||""));
    const cp = await resolveModel(env, body.model || (agent && agent.model), "chat");
    if(agent.delegates&&['parallel','sequential','dag'].includes(agent._ark91Strategy)){const t=await runTeam({env:runtimeEnv({...env,CLAUDE_MODEL:cp.id,MODEL_FORMAT:cp.format},env._ark88Profile,agent),agent,task:env._ark88Profile,prompt:String(body.script||body.prompt||""),files:cleanFiles(body.files)});if(t?.block)agent.persona+='\n\n'+t.block;}
    return filmScript({ script: String(body.script || "").trim().slice(0, 12000), secs: (Array.isArray(body.secs) ? body.secs : []).slice(0, 30).map((x) => Number(x) || 0), prompt: String(body.prompt || "").trim().slice(0, 4000), n: Math.min(30, Math.max(1, Number(body.n) || 4)), sec: Math.max(2, Number(body.sec) || 8), aspect: String(body.aspect || "16:9").slice(0, 12), pics: Math.min(12, Number(body.pics) || 0), notes: (Array.isArray(body.notes) ? body.notes : []).slice(0, 12).map((x) => String(x || "").slice(0, 300)), files: cleanFiles(body.files), env: await prepareTaskSkills(runtimeEnv({...env,CLAUDE_MODEL:cp.id,MODEL_FORMAT:cp.format},env._ark88Profile,agent), "film", body, agent?.skills || "", null, agent?.id || "") });
  }
  if (body.mode === "video-plan") {
    // Model đang chọn là model video nên dùng model chat mặc định để chia cảnh
    const agent = await configureTeam(env,env._ark88Profile,"");
    const cp = await resolveModel(env, (agent && agent.model) || "", "chat");
    if(agent.delegates&&['parallel','sequential','dag'].includes(agent._ark91Strategy)){const t=await runTeam({env:runtimeEnv({...env,CLAUDE_MODEL:cp.id,MODEL_FORMAT:cp.format},env._ark88Profile,agent),agent,task:env._ark88Profile,prompt:String(body.prompt||""),files:cleanFiles(body.files)});if(t?.block)agent.persona+='\n\n'+t.block;}
    return planVideo({ files: cleanFiles(body.files), secs: (Array.isArray(body.secs) ? body.secs : []).slice(0, 12).map((x) => Number(x) || 0), prompt: String(body.prompt || "").trim().slice(0, 4000), n: Math.min(12, Math.max(2, Number(body.n) || 2)), sec: Math.max(2, Number(body.sec) || 8), aspect: String(body.aspect || "16:9").slice(0, 12), env: await prepareTaskSkills(runtimeEnv({...env,CLAUDE_MODEL:cp.id,MODEL_FORMAT:cp.format},env._ark88Profile,agent), "video", body, agent?.skills || "", null, agent?.id || "") });
  }
  if (body.mode === "frame-note") {
    // Mô tả khung hình thật mà model video đã dựng ở cảnh 1, để các cảnh sau bám theo hình thật chứ không chỉ bám "bible" do Claude viết
    const cp = await resolveModel(env, "", "chat");
    return frameNote({ files: cleanFiles(body.files).filter((f) => f.kind === "image").slice(0, 1), env: await prepareTaskSkills({ ...env, CLAUDE_MODEL: cp.id, MODEL_FORMAT: cp.format, AGENT_ID: "" }, "video", body) });
  }
  if (body.mode === "route") {
    const cp = await resolveModel(env, env._ark88Policy?.models?.[env._ark88Profile]?.ids?.length ? "" : env.MODEL_ROUTE || "", "chat");
    return routeIntent({ prompt: (() => { const p = String(body.prompt || "").trim(); return p.length > 2400 ? p.slice(0, 900) + "\n[...đã lược bớt phần giữa...]\n" + p.slice(-1400) : p; })(), current: String(body.current || "chat").slice(0, 10), names: (Array.isArray(body.names) ? body.names : []).slice(0, 10).map((x) => String(x).slice(0, 80)), history: cleanHistory(body.history, 16), env: { ...env, CLAUDE_MODEL: cp.id, MODEL_FORMAT: cp.format } });
  }
  if (body.mode === "site-intent") {
    const cp = await resolveModel(env, env._ark88Policy?.models?.[env._ark88Profile]?.ids?.length ? "" : env.MODEL_ROUTE || "", "chat");
    return siteIntent({ prompt: (() => { const p = String(body.prompt || "").trim(); return p.length > 2400 ? p.slice(0, 900) + "\n[...đã lược bớt phần giữa...]\n" + p.slice(-1400) : p; })(), hasFiles: !!body.hasFiles, names: (Array.isArray(body.names) ? body.names : []).slice(0, 10).map((x) => String(x).slice(0, 80)), history: cleanHistory(body.history, 16), env: { ...env, CLAUDE_MODEL: cp.id, MODEL_FORMAT: cp.format } });
  }
  if (body.mode === "review") {
    // Review code vừa sinh bằng model rẻ (MODEL_REVIEW), không tính vào model người dùng đang chọn
    const cp = await resolveModel(env, env._ark88Policy?.models?.[env._ark88Profile]?.ids?.length ? "" : env.MODEL_REVIEW || env.MODEL_ROUTE || "", "chat");
    return reviewCode({ files: cleanCodeFiles(body.codeFiles), prompt: String(body.prompt || "").slice(0, 16000), referenceFiles: cleanFiles(body.files), env: await prepareTaskSkills({ ...env, CLAUDE_MODEL: cp.id, MODEL_FORMAT: cp.format, AGENT_ID: "" }, "review", body) });
  }
  if (body.mode === "video-poll") return pollVideo({ id: String(body.id || "").slice(0, 200), env });
  const task = ["site-plan","site-build"].includes(body.mode) ? "code" : ["chat", "code", "image"].includes(body.mode) ? body.mode : ["summarize", "ui", "studio-analyze", "studio-build"].includes(body.mode) ? "chat" : "video";
  // Nhiệm vụ dùng để TRA AGENT có thể khác với nhiệm vụ dùng để CHỌN MODEL (resolveModel chỉ hiểu chat/image/video/code).
  const agentTask = body.mode === "ui" || (typeof body.mode === "string" && body.mode.startsWith("studio-")) ? "ui" : (body.mode === "site-plan" || body.mode === "site-build") ? "code" : task;
  // ARK_STREAM_RECOVERY_V2
  const agent = body.resume || body.mode==="summarize" ? null : await configureTeam(env,env._ark88Profile,String(body.agentId||""));
  const strictChatRaster = body.mode === "image" && body.chatRaster === true && !body.svg;
  const modelTask=profileKind(env._ark88Profile)==='text'&&['image','video'].includes(task)?'chat':task;
  const pick = await resolveModel(env, strictChatRaster ? body.model : body.model || (agent && agent.model), modelTask, false);
  if (strictChatRaster && (!pick || pick.kind !== "image" || pick.id !== String(body.model || "").trim())) return json({error:"Model tạo ảnh trong Chat không còn khả dụng hoặc không phải model ảnh.",code:"CHAT_IMAGE_MODEL_INVALID",detail:"Kiểm tra IMAGE_MODELS/MODEL_LIST và chọn model ảnh hợp lệ; không chuyển sang SVG hoặc model khác."},422);
  // Skill áp dụng cho tab (cài ở trang admin, không cần gắn vào agent) được gộp với skill của agent (nếu có)
  const gSkills = await globalSkillIds(env,env._ark88Profile||agentTask).catch(()=>[]);
  const agSkills = agent ? String(agent.skills || "") : "";
  const allSkills = agSkills.trim().toLowerCase() === "all" ? "all" : [...new Set([...agSkills.split(",").map((s) => s.trim()).filter(Boolean), ...gSkills])].join(",");
  // ARK_AUTO_EXISTING_AGENT_V3: dùng Agent trong request gốc.
  const arkUserTask = new Set([
    "chat", "code", "image", "ui", "video",
    "site-plan", "site-build",
    "studio-analyze", "studio-build"
  ]).has(String(body.mode || ""));
  env = {
    ...env, CLAUDE_MODEL: pick.id, MODEL_FORMAT: pick.format, MODEL_KIND: pick.kind,
    ...(strictChatRaster ? { NO_FALLBACK: true } : {}),
    AGENT: body.resume ? "0" : (arkUserTask ? "1" : env.AGENT),
    FALLBACK_AVOID: Array.isArray(body.avoid) ? body.avoid.filter(x => typeof x === "string").slice(0, 1000) : [],
    AGENT_ID: agent ? agent.id : "", AGENT_NAME: agent ? agent.name : "ARK Agent",
    AGENT_PERSONA: purpose(agent?.persona,env._ark88Profile), AGENT_TOOLS: agent ? agent.tools : "",
    AGENT_PARAMS: agent ? JSON.stringify(agent.params || {}) : "",          // tham số suy luận (temperature, thinking_budget...)
    AGENT_SKILLS: allSkills,
    AGENT_DELEGATES: agent && agent.role === "orchestrator" ? agent.delegates : "",   // chỉ orchestrator mới được giao việc cho agent khác
    AGENT_MAX_STEPS: env._ark91Admin ? 0 : Number(agent?.maxSteps)||env._ark91State.rule.maxSteps,                             // 0 = không giới hạn vòng công cụ
    AGENT_DEPTH: 0, AGENT_CHAIN: "",
  };

  if(!env._ark91Admin&&env._ark88Policy?.agentSteps){const limit=env._ark88Policy.agentSteps;env.AGENT_MAX_STEPS=Math.min(Number(env.AGENT_MAX_STEPS)||limit,limit);}
  if (body.mode !== "summarize") {
    env = await prepareTaskSkills(env, agentTask, body, agSkills, gSkills, env.AGENT_ID);
  }

  // Đội agent: agent điều phối có agent con thì các agent chuyên trách (mỗi agent MỘT việc) chạy trước cho MỌI tác vụ (code, ảnh, giao diện, video, phim...)
  // rồi kết quả được gắn vào chỉ dẫn của lượt tạo kết quả. Riêng Chat/Code dạng stream có công cụ: agent điều phối tự giao việc trong vòng lặp agent, nên không chạy trước (tránh chạy đôi).
  // Bỏ qua các lượt phụ (tóm tắt, dựng từng trang, vẽ tiếp phần còn lại) để không chạy lại đội vô ích.
  if (agent && agent.role === "orchestrator" && agent.delegates && !["summarize", "site-build", "studio-build"].includes(body.mode) && !Number(body.have)) {
    const loop = !!body.stream && (body.mode === "chat" || body.mode === "code") && agentOn(harnessFor(pick.id, env), pick.id, env);
    const brief = String(body.prompt || "").trim().slice(0, 12000);
    if (brief.length >= 3 && ['parallel','sequential','dag'].includes(agent._ark91Strategy)) {
      const team = await runTeam({ env, agent, task: agentTask, prompt: brief, files: cleanFiles(body.files) }).catch(() => null);
      if (team && team.block) env = { ...env, _ark92TeamContext:team.block, AGENT_PERSONA: (env.AGENT_PERSONA ? env.AGENT_PERSONA + "\n\n" : "") + team.block, AGENT_DELEGATES: "" };
    }
  }

  const prompt = String(body.prompt || "").trim().slice(0, body.mode === "code" || (body.resume && body.mode === "chat") ? 20000 : body.mode === "ui" ? 8000 : 4000);   // tab Code: đề dài nhiều bài không bị cắt đuôi
  const files = cleanFiles(body.files);
  if (body.mode === "ui") return generateUi({ prompt, platform: String(body.platform || "mobile").slice(0, 10), style: String(body.style || "").slice(0, 200), screens: Number(body.screens) || 1, have: Math.min(Number(body.have) || 0, 20), refine: String(body.refine || "").slice(0, 150000), refW: Math.min(4000, Number(body.refW) || 0), refH: Math.min(4000, Number(body.refH) || 0), fullPage: !!body.fullPage, brief: String(body.brief || "").slice(0, 3000), pages: Array.isArray(body.pages) ? body.pages.slice(0, 8).map((x) => String(x).slice(0, 60)) : [], editTarget: String(body.editTarget || "").slice(0, 120), research: !!body.research, env, files });
  if (body.mode === "code") return generateCode({ prompt, stack: String(body.stack || "").slice(0, 200), history: cleanHistory(body.history, 100), codeFiles: cleanCodeFiles(body.codeFiles), stream: !!body.stream, env, files });
  if (body.mode === "site-plan") return planSite({ prompt, stack: String(body.stack || "").slice(0, 200), research: !!body.research, env, files });
  if (body.mode === "site-build") return buildSiteStep({ step: String(body.step || ""), site: cleanSite(body.site), page: body.page || null, shared: body.shared, prompt, baseUrl: body.baseUrl, env, files });
  if (body.mode === "studio-analyze") return studioAnalyze({ prompt, env, files });
  if (body.mode === "studio-build") return studioBuild({ spec: body.spec && typeof body.spec === "object" ? body.spec : {}, env, files });
  if (body.mode === "summarize") return generateSummary({ prev: String(body.prev || "").slice(0, 10000), messages: Array.isArray(body.messages) ? body.messages : [], env });
  if (body.mode === "chat") return generateChat({ prompt, persona: String(body.persona || "").slice(0, 200), history: cleanHistory(body.history, Math.min(200, Math.max(2, Number(body.keep) || 20))), summary: String(body.summary || "").slice(0, 10000), projectId: String(body.projectId || "").slice(0,100), conversationRules: String(body.conversationRules || "").slice(0,2000), codeFiles: cleanCodeFiles(body.codeFiles), verify: body.verify, stream: !!body.stream, web: body.web, chatImage: body.chatImage === true, chatImageCount: body.chatImageCount == null ? undefined : Math.max(1, Math.min(8, Math.trunc(Number(body.chatImageCount) || 1))), env, files });
  if (body.mode === "image") return generateImage({ prompt:pick.kind==="image"&&env._ark92TeamContext ? prompt+"\n\nTham khảo ý tưởng (ưu tiên yêu cầu gốc):\n"+env._ark92TeamContext.slice(0,6000):prompt, style: String(body.style || "").slice(0, 200), size: String(body.size || "1:1").slice(0, 20), have: Math.min(Number(body.have) || 0, 500), res: Number(body.res) || 0, env, files });
  const style0 = String(body.style || "2D").slice(0, 200);
  // Người dùng viết "3D" trong mô tả nhưng quên đổi ô phong cách: vẫn bật chế độ 3D
  const style = !/3d/i.test(style0) && /\b3d\b|3 chiều|ba chiều/i.test(prompt) ? "2D + 3D kết hợp (người dùng yêu cầu 3D: dùng vật thể mesh Three.js làm chủ thể chính)" : style0;
  const duration = Math.max(Number(body.duration) || 20, 3);
  const aspect = /^\d+(\.\d+)?:\d+(\.\d+)?$/.test(String(body.aspect)) ? String(body.aspect) : "16:9";
  if (!prompt && !files.length) return json({ error: "Hãy nhập mô tả video" }, 400);
  if (env.MODEL_KIND === "video") return startVideo({ prompt: (prompt || "Animate the reference image with natural, cinematic motion.")+(env._ark92TeamContext?"\n\nTham khảo ý tưởng (ưu tiên yêu cầu gốc):\n"+env._ark92TeamContext.slice(0,6000):""), aspect, res: Number(body.res) || 0, seconds: Number(body.seconds) || 0, image: typeof body.image === "string" && body.image.length < 8000000 ? body.image : "", env });

  const part = Number(body.part) || 1, parts = Number(body.parts) || 1;
  const contNote = body.cont ? `\nĐÂY LÀ PHẦN TIẾP NỐI: lượt trước bị ngắt giữa chừng do quá dài. Tiếp nối NGAY mạch nội dung đã có, không mở đầu lại, không lặp lại chữ đã dùng, chỉ viết các cảnh còn lại cho đủ thời lượng mục tiêu bên trên${part === parts ? ", và KẾT THÚC bằng kết luận/lời kêu gọi" : ", không kết luận"}.\nChữ đã dùng ở các cảnh trước (đừng lặp lại): ${String(body.recap || "").slice(-700)}` : "";
  const partNote = body.cont ? contNote : parts > 1 ? `\nĐây là PHẦN ${part}/${parts} của một video dài (mỗi phần dựng độc lập rồi nối lại). ${part === 1 ? "Bắt đầu bằng mở đầu thu hút, KHÔNG kết thúc hay kêu gọi ở cuối phần này." : part === parts ? "Tiếp nối mạch trước và KẾT THÚC bằng kết luận/lời kêu gọi." : "Tiếp nối mạch trước, không mở đầu lại, không kết luận."} Mô tả bên dưới là của TOÀN BỘ video, phần này chỉ phụ trách khoảng ${part}/${parts} của nội dung.${part > 1 ? "\nChữ đã dùng ở các phần trước (đừng lặp lại): " + String(body.recap || "").slice(-700) : ""}` : "";
  const userMsg = `Mô tả video: ${prompt}\nThời lượng mục tiêu: ${duration} giây\nTỉ lệ khung hình: ${aspect} (${(() => { const [w, h] = aspect.split(":").map(Number); const r = w / h; return r < 0.8 ? "dọc: xếp bố cục theo chiều dọc, chữ to, ngắt dòng" : r > 2 ? "siêu rộng: dàn bố cục theo chiều ngang, chữ nằm giữa vùng an toàn" : r > 1.2 ? "ngang" : "gần vuông: bố cục cân đối ở giữa"; })()})\nPhong cách/loại video: ${style}${partNote}`;

  const args = { system: [{ text: withAgentPersona(withExecRules(SYSTEM_PROMPT + (/3d/i.test(style) ? MESH_PROMPT : "")), env), cache: true }], user: userMsg, maxTokens: Number(env.MAX_TOKENS_VIDEO) || Math.min(32000, Math.max(6000, 2500 + duration * 150)), files };
  const parseScript = (text, truncated) => {
    let script;
    try { script = extractJson(text); } catch (e) { script = truncated ? salvageScenes(text) : null; if (!script) throw e; }
    if (!Array.isArray(script.scenes) || script.scenes.length === 0) throw new Error("Kịch bản rỗng");
    return script;
  };
  // Model đôi khi trả về rỗng hoặc chỉ nói chuyện thay vì JSON: thử lại một lần với lời nhắc rõ hơn rồi mới báo lỗi.
  let r, script = null, lastErr = "";
  for (let attempt = 0; attempt < 2 && !script; attempt++) {
    r = await callClaude(env, attempt ? { ...args, user: userMsg + "\n\nLẦN TRƯỚC BẠN KHÔNG TRẢ VỀ JSON. Lần này chỉ trả về MỘT đối tượng JSON bắt đầu bằng { và kết thúc bằng }, tuyệt đối không viết chữ nào khác." } : args);
    if (r.error) return json({ error: "Lỗi từ AI", detail: r.error }, 502);
    try { script = parseScript(r.text, r.truncated); }
    catch (e) { lastErr = `${e.message}. Model trả về ${(r.text || "").length} ký tự: ${(r.text || "").replace(/\s+/g, " ").slice(0, 160) || "(rỗng)"}`; }
  }
  if (!script) return json({ error: "Không đọc được kịch bản từ AI", detail: lastErr }, 502);
  return json({ script, truncated: r.truncated, usedModel: r.usedModel });
}

// ARK_ADMIN_SUITE_FIX_20261201
import { userFromAdminCookie as arkSuiteCookie, rawSessionCookie as arkSuiteRaw } from '../../lib/admin-session.js';
import { isAdmin as arkSuiteIsAdmin } from '../../lib/auth.js';
export async function onRequestPost(ctx){
 const request=ctx.request;
 if(request.headers.get('x-ark-admin-suite')!=='1')return arkSuiteOriginalPost(ctx);
 const reply=(message,status)=>new Response(JSON.stringify({error:message}),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
 const url=new URL(request.url);
 if(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')return reply('Origin không hợp lệ',403);
 try{
  const gate=await requireWorkspaceAdmin(request,ctx.env);
  if(gate.status!==200)return reply('Phiên Admin hết hạn hoặc không đủ quyền',gate.status);
  const user=gate.user;
  const raw=arkSuiteRaw(request);if(!/^[a-f0-9]{64}$/.test(raw))return reply('Phiên Admin không hợp lệ',401);
  const headers=new Headers(request.headers);headers.set('x-google-id','ark7d.'+raw);headers.delete('x-ark-admin-suite');
  return arkSuiteOriginalPost({...ctx,_ark91VerifiedAdmin:true,request:new Request(request,{headers})});
 }catch(e){console.error('ARK suite session validation:',e?.name||'Error');return reply('Không xác minh được phiên Admin',503);}
}
