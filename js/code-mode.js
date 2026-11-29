// Tab CODE: sinh dự án nhiều file, xem file, chạy thử, tự review.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ---------- Chế độ Code ----------
  let mode = "video", files = [], activeFile = 0, codeNotes = "", codeFollow = false, codeMsgs = [];

  // Tự kiểm tra ngầm: review → tự sửa → review lại đến khi sạch hoặc gặp điều kiện dừng an toàn.
  // Không giới hạn số vòng cố định. Không tạo bong bóng chat mới cho mỗi vòng, không báo "hoàn tất" cho tới khi cả chuỗi này xong, để người dùng chỉ
  // thấy MỘT bản file cuối cùng đã sửa, không phải từng bản vá rời rạc.
  const SELFCHECK_BUDGET_MS = 180_000;  // Giới hạn thời gian, không giới hạn số vòng.

  // Nhiều khung code: mỗi chủ đề một khung riêng. files/codeNotes/activeFile/codeMsgs luôn là của khung ĐANG MỞ (projects[curProj]);
  // các khung khác nằm yên trong projects nên sửa, xóa, tải ở khung này không chạm tới khung kia.
  function emptyProj() { return { id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: "", files: [], notes: "", active: 0, msgs: [] }; }

  let projects = [emptyProj()], curProj = 0, projSig = "";

  const NEW_RE = /^\s*(tạo\s+)?(dự án|khung|project)\s+mới\s*[:：\-–]?\s*/i;

  // Tin nhắn nhờ đổi code (không phải câu hỏi): nếu AI chỉ trả lời bằng chữ mà không xuất file thì tự nhắc một lần
  const WANT_EDIT = /update|cập nhật|sửa|chỉnh|thêm|bổ sung|đổi|thay|nâng cấp|cho phép|để (người dùng|user)|nhập|in (ra|thông tin)|hiển thị|làm (cho|được)|viết lại|tối ưu|\bfix\b|\badd\b|change|modify/i;

  const ASK_ONLY = /\?\s*$|^\s*(giải thích|tại sao|vì sao|là gì|làm sao|như thế nào|why|what|how|explain)/i;

  const projName = (t) => String(t || "").replace(NEW_RE, "").replace(/\[đính kèm:[^\]]*\]/g, "").trim().replace(/\s+/g, " ").slice(0, 26) || "";

  const projLabel = (p, i) => p.name || "Khung " + (i + 1);

  const busyNow = () => $("workspace").classList.contains("busy");

  function saveCur() { const p = projects[curProj]; if (p) { p.files = files; p.notes = codeNotes; p.active = activeFile; p.msgs = codeMsgs; } }

  function loadCur() {
    const p = projects[curProj];
    files = p.files; codeNotes = p.notes; codeMsgs = p.msgs; codeFollow = false;
    activeFile = Math.min(p.active || 0, Math.max(0, files.length - 1));
  }

  function addProject() {
    saveCur();
    projects.push(emptyProj()); curProj = projects.length - 1; loadCur();
    renderProjBar(true); updateCodeBtn();
    return projects[curProj];
  }

  function openProject(i) {
    if (i === curProj || !projects[i]) return;
    if (busyNow()) return Toast.notify("Đang tạo code, hãy đợi xong rồi chuyển khung.", "warn");
    saveCur(); curProj = i; loadCur();
    renderProjBar(true); showCode(); updateCodeBtn();
  }

  async function removeProject(i) {
    if (busyNow()) return Toast.notify("Đang tạo code, hãy đợi xong rồi xóa khung.", "warn");
    saveCur();
    const p = projects[i]; if (!p) return;
    const n = p.files.length;
    if (!(await Dlg.confirm(`Xóa khung "${projLabel(p, i)}"${n ? ` cùng ${n} file của nó` : ""}? Các khung khác không bị ảnh hưởng.`, { ok: "Xóa", danger: true }))) return;
    dropProject(i);
    Toast.notify(`Đã xóa khung "${projLabel(p, i)}"`, "ok");
  }

  // Gỡ đúng một khung; khung còn lại giữ nguyên
  function dropProject(i) {
    projects.splice(i, 1);
    if (!projects.length) projects.push(emptyProj());
    if (i < curProj) curProj--;
    else if (i === curProj) { curProj = Math.min(i, projects.length - 1); loadCur(); }
    renderProjBar(true); showCode(); updateCodeBtn();
  }

  function renderProjBar(force) {
    const bar = $("projBar");
    const show = projects.length > 1 || files.length > 0;
    const sig = show + "#" + curProj + "#" + projects.map((p) => p.id + "|" + p.name).join(",");
    if (!force && sig === projSig) return;
    projSig = sig; bar.textContent = ""; bar.hidden = !show;
    if (!show) return;
    projects.forEach((p, i) => {
      const w = document.createElement("span"); w.className = "pj" + (i === curProj ? " on" : "");
      const b = document.createElement("button"); b.type = "button"; b.className = "pn"; b.textContent = projLabel(p, i); b.title = projLabel(p, i) + " (bấm đúp để đổi tên)";
      b.addEventListener("click", () => openProject(i));
      b.addEventListener("dblclick", async () => { const t = await Dlg.text("Tên khung:", projLabel(p, i)); if (t && t.trim()) { p.name = t.trim().slice(0, 40); renderProjBar(true); renderFiles(); } });
      const x = document.createElement("button"); x.type = "button"; x.className = "px"; x.textContent = "✕"; x.title = "Xóa khung này (chỉ khung này)";
      x.addEventListener("click", () => removeProject(i));
      w.append(b, x); bar.appendChild(w);
    });
    const add = document.createElement("button"); add.type = "button"; add.className = "chip"; add.textContent = "＋ Khung mới";
    add.addEventListener("click", () => {
      if (busyNow()) return Toast.notify("Đang tạo code, hãy đợi xong.", "warn");
      if (!files.length && !codeMsgs.length) return Toast.notify("Khung hiện tại đang trống, cứ nhập yêu cầu để tạo code.", "info");
      addProject(); showCode();
      // ARK_TOAST_V11: mở khung đã có phản hồi trực quan; không phát toast.
    });
    bar.appendChild(add);
  }

  const PLACEHOLDERS = {
    video: "Ví dụ: Video giới thiệu quán cà phê Mộc ở Cần Thơ, không khí ấm cúng, nhấn mạnh món cà phê muối và giờ mở cửa 7h–22h.",
    code: "Ví dụ: API FastAPI nhận ảnh menu và trả về danh sách món + giá dạng JSON, kèm Dockerfile.",
  };

  let setMode = function (m) {
    if (!tabOn(m)) m = visibleTabs()[0] || m;   // tab đã tắt thì chuyển sang tab đang bật
    mode = m;
    if (m === "code") stop();
    $("mVideo").classList.toggle("active", m === "video");
    $("mCode").classList.toggle("active", m === "code");
    $("videoOpts").hidden = m !== "video";
    $("codeOpts").hidden = m !== "code";
    $("chipsVideo").hidden = m !== "video";
    $("chipsCode").hidden = m !== "code";
    if (COPY[m]) {   // chat/ảnh có nội dung riêng ở wrapper bên dưới; tránh lỗi khi Video bị admin tắt
      $("heading").textContent = COPY[m][0];
      $("lead").textContent = COPY[m][1];
      $("promptLabel").textContent = COPY[m][2];
    }
    $("videoPane").hidden = m !== "video";
    $("codePane").hidden = m !== "code";
    $("gen").textContent = m === "video" ? "Tạo kịch bản" : "Tạo code";
    // ARK_ADMIN_REAL_MODE_V3_20261117: never render the string "undefined".
    if (Object.prototype.hasOwnProperty.call(PLACEHOLDERS,m))
      $("prompt").placeholder = PLACEHOLDERS[m];
    setStatus("");
  };

  function renderFiles() {
    renderProjBar();
    $("codeEmpty").hidden = true;
    $("codeView").hidden = false;
    const tabs = $("fileTabs");
    tabs.textContent = "";
    files.forEach((f, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ftab" + (i === activeFile ? " active" : "");
      b.textContent = f.path;
      b.addEventListener("click", () => { activeFile = i; codeFollow = false; renderFiles(); });
      tabs.appendChild(b);
    });
    const cur = files[activeFile];
    $("codeText").innerHTML = Fmt.hl(cur.content, cur.path.includes(".") ? cur.path.split(".").pop() : cur.path);   // hl() tự escape HTML
    const cds = files.map((f) => ({ lang: f.path.includes(".") ? f.path.split(".").pop().toLowerCase() : "", path: f.path, code: f.content }));
    let hi = cds.findIndex((c, k) => k === activeFile && Fmt.canPreview(c.lang, c.code));
    const rank = (c) => (/^html?$/.test(c.lang) ? 0 : /^(jsx|tsx|js|ts)$/.test(c.lang) ? 1 : c.lang === "sol" ? 2 : 3);
    if (hi < 0) hi = cds.map((c, k) => k).filter((k) => Fmt.canPreview(cds[k].lang, cds[k].code)).sort((a, b) => rank(cds[a]) - rank(cds[b]) || a - b)[0] ?? -1;
    $("demoCode").hidden = hi < 0; $("demoCode").onclick = () => Demo.open(cds, hi);
    $("codeNotes").textContent = codeNotes; $("codeNotes").hidden = !codeNotes;
    $("codeInfo").textContent = `${files.length} file` + (projects.length > 1 ? ` · khung ${curProj + 1}/${projects.length}` : "");
    $("dlFigma").hidden = !figmaHas(files);
    $("dlZip").querySelector(".lbl").textContent = projects.length > 1 ? "Tải khung này (.zip)" : "Tải tất cả .zip";
  }

  // Tách các file từ chữ AI đang viết dở: file đã đóng (=== END FILE ===) và file đang mở (open) nếu có
  function parseCodeLive(text) {
    const startRe = /^=== FILE: (.+?) ===[ \t]*\r?\n/gm, END = "=== END FILE ===", out = [];
    let pos = 0, first = -1, m;
    for (;;) {
      startRe.lastIndex = pos; m = startRe.exec(text);
      if (!m) break;
      if (first < 0) first = m.index;
      const cs = m.index + m[0].length;
      let e = text.indexOf(END, cs);
      while (e > cs && text[e - 1] !== "\n") e = text.indexOf(END, e + 1);
      const path = m[1].trim().replace(/^[/\\]+/, "").replace(/\\/g, "/"), ok = path && !path.split("/").includes("..");
      if (e < 0) {   // file còn đang được viết: bỏ dòng đánh dấu kết thúc mới gõ được một nửa
        let c = text.slice(cs); const nl = c.lastIndexOf("\n"), tail = c.slice(nl + 1);
        if (tail && END.startsWith(tail)) c = nl >= 0 ? c.slice(0, nl) : "";
        if (ok) out.push({ path, content: c, open: true });
        break;
      }
      let c = text.slice(cs, e).replace(/\r?\n$/, "");
      const fence = c.match(/^```[^\n]*\n([\s\S]*?)\n```\s*$/); if (fence) c = fence[1];   // phòng khi model vẫn bọc fence
      if (ok) out.push({ path, content: c, open: false });
      pos = e + END.length;
    }
    const rawNotes = (first < 0 ? text : text.slice(0, first)).trim();
    // AI đôi khi đặt dòng DELETE sau khối FILE hoặc thụt đầu dòng: quét toàn bộ văn bản, bỏ "./" và dòng trùng
    const dels = [...new Set([...text.matchAll(/^[ \t]*=== DELETE: (.+?) ===[ \t]*$/gm)].map((m) => m[1].trim().replace(/\\/g, "/").replace(/^(\.?\/)+/, "")).filter(Boolean))];
    const notes = rawNotes.replace(/^=== NEW PROJECT ===[ \t]*\r?\n?/m, "").replace(/^[ \t]*=== DELETE: .+? ===[ \t]*\r?\n?/gm, "").trim();
    return { files: out, notes, fresh: /^=== NEW PROJECT ===[ \t]*$/m.test(rawNotes), dels };
  }

  // Gộp file mới vào bộ file hiện có theo đường dẫn: trùng tên thì thay, còn lại giữ nguyên
  const delHit = (path, dels) => dels.some((d) => (d.endsWith("/") ? path.startsWith(d) : path === d || path.startsWith(d + "/")));

  const mergeFiles = (base, add, dels = []) => {
    const m = new Map(base.filter((f) => !delHit(f.path, dels)).map((f) => [f.path, f.content]));
    add.forEach((f) => m.set(f.path, f.content));
    return [...m].map(([path, content]) => ({ path, content }));
  };

  function updateCodeBtn() {
    if (mode !== "code") return;
    const on = codeMsgs.length > 0;
    $("gen").textContent = on ? "Gửi" : "Tạo code";
    $("prompt").placeholder = on ? "Nhập yêu cầu chỉnh code hiện tại, hoặc bắt đầu bằng “Tạo dự án mới: …” để mở khung mới (code ở khung cũ vẫn được giữ)." : PLACEHOLDERS.code;
  }

  // Một bong bóng trong khung hội thoại Code. m.files: danh sách đường dẫn (chuỗi hoặc {path, open}), bấm vào để mở file đó.
  function fillCode(d, m) {
    d.textContent = "";
    if (m.role === "user") { d.innerHTML = esc(m.text).replace(/\n/g, "<br>"); return d; }
    if (m.text || m.live) {
      const c = document.createElement("div"); c.className = "md";
      c.innerHTML = m.text ? Fmt.render(m.text, !!m.live).html : '<span class="typing"><i></i><i></i><i></i></span>';
      d.appendChild(c);
    }
    if (m.files && m.files.length) {
      const fl = document.createElement("div"); fl.className = "cfiles";
      m.files.forEach((x) => {
        const f = typeof x === "string" ? { path: x } : x;
        const b = document.createElement("button"); b.type = "button"; b.className = "chip cfile";
        b.textContent = "📄 " + f.path + (f.open ? " · đang viết…" : "");
        b.addEventListener("click", () => { const k = files.findIndex((y) => y.path === f.path); if (k >= 0) { activeFile = k; codeFollow = false; renderFiles(); } });
        fl.appendChild(b);
      });
      d.appendChild(fl);
    }
    if (m.deleted && m.deleted.length) {
      const dl = document.createElement("div"); dl.className = "cfiles";
      m.deleted.forEach((x) => { const b = document.createElement("span"); b.className = "chip cfile del"; b.textContent = "🗑 " + x; dl.appendChild(b); });
      d.appendChild(dl);
    }
    return d;
  }

  const codeBubble = (m) => { const d = document.createElement("div"); d.className = "msg " + (m.role === "user" ? "user" : "assistant" + (m.live ? " live" : "")); return fillCode(d, m); };

  // Hội thoại Code không còn khung hiển thị; codeMsgs chỉ giữ làm ngữ cảnh gửi cho AI.
  function renderCodeLog() { updateCodeBtn(); return null; }

  let reviewReady = false;   // true khi lượt sinh vừa xong thành công, để tự kiểm tra ở cuối

  function showCode() {
    renderProjBar();
    if (files.length) renderFiles();
    else { $("codeView").hidden = true; $("codeEmpty").hidden = false; $("fileTabs").textContent = ""; }
  }

  // depth > 0: lượt tự viết tiếp (override là câu nhắc tự sinh). Bị ngắt do quá dài hoặc đứt luồng thì tự gọi lại, không giới hạn số file.
  // Harness tiến độ: đọc số lượng bài/file người dùng yêu cầu ("20 bài", "bài 1 đến bài 20") để tự kiểm tra và làm tiếp đến khi đủ.
  function instructionText(t) {
    t = String(t || "");
    const code = /```|=== FILE:/.test(t) || (t.match(/^\s*(import |export |const |let |var |function |async function |return |if \(|for \(|class |def |<\/?[a-z][^>]*>|\} ?(else|catch))/gim) || []).length >= 4;
    if (!code) return t;
    // Có code dán vào: bỏ code, chỉ giữ phần lời nhắn ở đầu và cuối để không đếm nhầm số "bài/file" nằm trong code
    const prose = t.replace(/```[\s\S]*?```/g, "\n").replace(/=== FILE:[\s\S]*?=== END FILE ===/g, "\n")
      .split("\n").filter((l) => !/[{};`]|=>|^\s*(\/\/|import |export |const |let |var |function |return |<)/.test(l)).join("\n");
    return prose.length > 900 ? prose.slice(0, 450) + "\n" + prose.slice(-450) : prose;
  }

  function parseWant(t) {
    t = instructionText(t);
    // Một .ipynb chứa nhiều bài: không được dùng số bài để đòi N file riêng.
    const separate=/(?:mỗi|từng)\s*(?:bài|câu)[^\n.]{0,65}(?:một|1)\s*(?:file|tệp)|(?:mỗi|từng)\s*(?:bài|câu)[^\n.]{0,60}(?:file|tệp)\s*riêng|tách\s*riêng[^\n.]{0,50}(?:file|tệp)/i.test(t);
    if(!separate && /(?:\.ipynb\b|\bnotebook\b|\bjupyter\b|\bcolab\b|(?:một|1)\s*(?:file|tệp)\b)/i.test(t))return 0;
    if(!separate && !/\b\d{1,3}\s*(?:file|tệp)\b/i.test(t))return 0;
    let n = 0, m;
    const re1 = /(?:^|[^\d])(\d{1,3})\s*(?:bài|câu|file|tệp|problems?|exercises?|tasks?|questions?)/gi;
    while ((m = re1.exec(t))) n = Math.max(n, +m[1]);
    const re2 = /(?:đến|tới|->|–|-)\s*(?:bài|câu)\s*(\d{1,3})/gi;
    while ((m = re2.exec(t))) n = Math.max(n, +m[1]);
    return n >= 3 && n <= 100 ? n : 0;
  }

  // ARK_NOTEBOOK_PRECHECK_V2
  // Kiểm tra CẤU TRÚC JSON toàn bộ, không chạy code của model và không coi bản xem trước bị rút ngắn là bản đầy đủ.
  function arkNotebookPrecheck(resultFiles, sourcePrompt) {
    const errors=[];
    const source=instructionText(sourcePrompt);
    const wantsNb=/(?:\.ipynb\b|\bnotebook\b|\bjupyter\b|\bcolab\b)/i.test(source);
    const inputN = (source.match(/(?:^|\D)(\d{1,2})\s*bài\b/i)||[])[1];
    const rangeN = (source.match(/bài\s*1\s*(?:đến|tới|->|–|-)\s*(?:bài\s*)?(\d{1,2})/i)||[])[1];
    // ARK_NOTEBOOK_COUNT_V11: chỉ ép số THỨ TỰ khi có phạm vi "Bài 1 đến N".
    // "13 bài" là số lượng mục, bao gồm trường hợp 5a/5b; không suy ra Bài 13.
    const expected = Math.min(100, Number(rangeN||0));
    const expectedCount = Math.min(100, Number(inputN||0));
    const nbs = (resultFiles||[]).filter(f=>/\.ipynb$/i.test(f.path||''));
    if (wantsNb && !nbs.length) errors.push('Yêu cầu notebook nhưng chưa có file .ipynb.');
    for (const f of nbs) {
      let nb;
      try {nb=JSON.parse(f.content)}
      catch(e){errors.push(`${f.path}: JSON không hợp lệ (${String(e.message||e).slice(0,90)}).`);continue;}
      if(!nb||nb.nbformat!==4||!Array.isArray(nb.cells)||!nb.cells.length){
        errors.push(`${f.path}: thiếu cấu trúc nbformat 4/cells hợp lệ.`);continue;
      }
      const found=new Set(); const codeFor=new Map(); let current=0;
      for(const cell of nb.cells){
        if(!cell||!['code','markdown','raw'].includes(cell.cell_type)||(!Array.isArray(cell.source)&&typeof cell.source!=='string')){
          errors.push(`${f.path}: có cell sai định dạng.`);break;
        }
        const content=Array.isArray(cell.source)?cell.source.join(''):cell.source;
        if(cell.cell_type==='markdown') {
          for(const m of content.matchAll(/(?:^|\n)\s{0,3}#{1,6}\s*(?:Bài|Bai)(?:\s+tập|\s+tap)?\s*(\d{1,3})([a-z])?(?=\W|$)/gi)) {
            current=String(m[1])+(m[2]||'').toLowerCase();found.add(current);
          }
        }
        if(cell.cell_type==='code'&&current)codeFor.set(current,(codeFor.get(current)||0)+1);
      }
      if(expectedCount>0 && codeFor.size<expectedCount) {
        errors.push(`${f.path}: mới có ${codeFor.size}/${expectedCount} nhóm bài kèm code (tính 5a và 5b riêng khi có).`);
      }
      if(expected && found.size){
        const missing=[];
        for(let n=1;n<=expected;n++)if(![...found].some(k=>parseInt(k,10)===n && codeFor.has(k)))missing.push(n);
        if(missing.length)errors.push(`${f.path}: chưa xác minh đủ Bài ${missing.join(', ')} (thiếu tiêu đề hoặc cell code).`);
      }else if(expected&&!found.size){
        errors.push(`${f.path}: chưa tìm được tiêu đề Bài để xác minh đủ ${expected} bài.`);
      }
    }
    return errors;
  }
  // Tiền tố "Harness Claude · Agent đang chạy · " lấy từ sự kiện máy chủ gửi đầu luồng, để thấy harness suốt lúc AI viết.
  // Giữ ngắn gọn có chủ đích: chỉ tên harness + có agent hay không, không liệt kê công cụ/số vòng vào đây.
  const hsLive = () => { const h = window.__harness; return h ? `Harness ${h.label}${h.agent ? " · Agent đang chạy" : ""} · ` : ""; };

  const hsTag = () => { try { const o = $("model").selectedOptions[0]; return o && o.dataset.harness ? `Harness ${o.dataset.harness}` : "Harness"; } catch { return "Harness"; } };

  // ----- Tự kiểm tra ngầm sau khi sinh/sửa code xong: review → nếu có lỗi nghiêm trọng thì tự sửa → review lại. -----
  // Không mở bong bóng chat riêng cho từng vòng, không cập nhật "Đã hoàn tất" cho tới khi cả chuỗi này kết thúc,
  // để người dùng chỉ thấy đúng MỘT bản file cuối cùng đã được sửa, không phải nhiều bản vá rời rạc theo từng lần review.
  // Trả về true nếu có sửa đổi (cần vẽ lại UI), false nếu không đổi gì (đã sạch ngay từ đầu, hoặc không sửa được).
  // ARK_SELF_CHECK_AUTO_V1
  // Không giới hạn số vòng cố định. Review lại sau mỗi lần sửa; dừng theo kết quả
  // hoặc điều kiện an toàn (thời gian, lặp lỗi, không có thay đổi, lỗi API).
  async function selfCheckLoop(origPrompt) {
    let changed = false;
    const seenIssues = new Set();
    const deadline = performance.now() + SELFCHECK_BUDGET_MS;
    const unfinished = reason => ({ changed, verified: false, reason });
    const timedOut = () => performance.now() >= deadline;

    while (true) {
      if (timedOut()) return unfinished("Hết thời gian tự kiểm tra an toàn; chưa xác nhận hết lỗi.");
      setStatus("AI đang tự kiểm tra chất lượng code…");

      let review;
      try {
        review = await post({
          mode: "review",
          prompt: origPrompt, files: (window.ARKCodeRequirementSourcesV2 || []),
          codeFiles: files.map(f => ({ path: f.path, content: f.content }))
        });
      } catch (error) {
        return unfinished("Không thể kiểm tra code: " + String(error?.message || error).slice(0, 160));
      }
      if (!Array.isArray(review?.issues)) {
        return unfinished("API review không trả về danh sách lỗi hợp lệ.");
      }

      const high = review.issues.filter(x =>
        ["high", "critical"].includes(String(x?.severity || "").toLowerCase())
      );
      if (!high.length) return { changed, verified: true, reason: "" };

      const issueKey = high.map(x => [x.file || "", x.note || "", x.severity || ""]
        .join("|")).sort().join("\n");
      if (seenIssues.has(issueKey)) {
        return unfinished("Các lỗi nghiêm trọng vẫn lặp lại sau khi sửa; cần kiểm tra thủ công.");
      }
      seenIssues.add(issueKey);
      if (timedOut()) return unfinished("Hết thời gian tự kiểm tra an toàn; vẫn còn lỗi nghiêm trọng.");

      setStatus(`AI phát hiện ${high.length} lỗi nghiêm trọng, đang tự sửa…`);
      const fixPrompt = `[Tự kiểm tra nội bộ] Trước khi đưa cho người dùng, hãy sửa ĐÚNG các vấn đề sau, không đổi gì khác, không viết lại cả dự án, xuất đầy đủ các file đã sửa:\n` +
        high.map(x => `- ${x.file ? x.file + ": " : ""}${x.note}`).join("\n");

      const prevFiles = files.map(f => ({ path: f.path, content: f.content }));
      let raw = codeMsgs.slice(-24);
      if (raw[0]?.role === "assistant") raw = raw.slice(1);
      const history = raw.map(m => ({
        role: m.role,
        text: m.role === "assistant"
          ? ((m.text || "") + (m.files?.length ? `\n[Đã tạo/sửa file: ${m.files.join(", ")}]` : "")).trim() || "(đã cập nhật code)"
          : m.text
      }));

      let response;
      try {
        response = await streamRaw({
          mode: "code", prompt: fixPrompt,
          stack: $("stack").value.trim(), files: [], history, codeFiles: prevFiles
        }, () => {});
      } catch (error) {
        return unfinished("Không thể tự sửa code: " + String(error?.message || error).slice(0, 160));
      }

      let list, dels = [];
      try {
        if (response?.json && Array.isArray(response.json.files)) {
          list = response.json.files.map(f => ({ path: f.path, content: f.content }));
          dels = response.json.dels || [];
        } else {
          const parsed = parseCodeLive(response?.text || "");
          if (parsed.files.some(f => f.open)) {
            return unfinished("Kết quả sửa code bị cắt giữa chừng; đã giữ bản trước đó.");
          }
          list = parsed.files;
          dels = parsed.dels || [];
        }
      } catch (error) {
        return unfinished("Không đọc được kết quả sửa code: " + String(error?.message || error).slice(0, 160));
      }
      if (!list.length && !dels.length) {
        return unfinished("AI chưa đưa ra thay đổi để sửa các lỗi nghiêm trọng.");
      }

      const updated = mergeFiles(prevFiles, list, dels);
      if (!Array.isArray(updated) ||
          JSON.stringify(updated.map(f => ({path:f.path,content:f.content}))) === JSON.stringify(prevFiles)) {
        return unfinished("AI không thay đổi được nội dung code để khắc phục lỗi.");
      }

      files = updated;
      changed = true;
      codeMsgs.push(
        { role: "user", text: fixPrompt },
        { role: "assistant", text: "", files: list.map(f => f.path) }
      );
      // Không đánh dấu thành công ở đây: phải review lại mã vừa sửa.
    }
  }

  async function genCode(override, depth = 0, stall = 0, hctx = null) {
    const prompt = override || $("prompt").value.trim();
    if (!prompt) { setStatus("Hãy nhập yêu cầu.", true); return; }
    let again = "", nextStall = stall, waitMs = 0;
    const hc = hctx || { want: override ? 0 : parseWant(prompt), touched: new Set(), orig: prompt };
    // Giữ đề gốc khi auto-continue; không làm mất nội dung PDF khi attach[] được xóa sau lượt đầu.
    if(!hctx){
      const sources=attach.length ? [...attach] : (!NEW_RE.test(prompt) && files.length ? (window.ARKCodeRequirementRawV2||[]) : []);
      hc.arkSources = sources;
      window.ARKCodeRequirementRawV2 = sources;
      window.ARKCodeRequirementSourcesV2 = sources.map(a=>({
        kind:a.kind,name:a.name,text:String(a.text||'').slice(0,80000),
        data:a.kind==='text'?String(a.data||'').slice(0,80000):''
      }));
    }
    // Ảnh chụp khung đang mở để khôi phục nếu lần này lỗi giữa chừng (khung mới tạo dở sẽ bị gỡ, khung cũ nguyên vẹn)
    if (!override && SITE_RE.test(prompt) && (!files.length || SITE_FORCE_RE.test(prompt)) && await wantsNewSite(prompt)) { return runSiteFlow(prompt); }
    const snap = { idx: curProj, files, notes: codeNotes, active: activeFile, msgs: codeMsgs };
    let newProj = (files.length && !override && NEW_RE.test(prompt)) ? addProject() : null;   // gõ "Tạo dự án mới: …" thì mở khung mới ngay, không gửi code cũ cho AI
    const rollbackProj = () => { projects = projects.filter((p) => p !== newProj); curProj = Math.min(snap.idx, projects.length - 1); loadCur(); files = snap.files; codeNotes = snap.notes; activeFile = snap.active; codeMsgs = snap.msgs; projects[curProj].files = files; projects[curProj].msgs = codeMsgs; newProj = null; renderProjBar(true); };
    const prevFiles = files.map((f) => ({ path: f.path, content: f.content })), prevNotes = codeNotes, prevActive = activeFile;
    const attNote = attach.length ? `\n[đính kèm: ${attach.map((a) => a.name).join(", ")}]` : "";
    // Lịch sử gửi kèm: chỉ chữ (ghi chú + tên file đã đổi), code nằm riêng trong codeFiles để không gửi trùng
    let raw = codeMsgs.slice(-24);
    if (raw[0] && raw[0].role === "assistant") raw = raw.slice(1);
    const history = raw.map((m) => ({ role: m.role, text: m.role === "assistant" ? ((m.text || "") + (m.files && m.files.length ? `\n[Đã tạo/sửa file: ${m.files.join(", ")}]` : "") + (m.deleted && m.deleted.length ? `\n[Đã xóa file: ${m.deleted.join(", ")}]` : "")).trim() || "(đã cập nhật code)" : m.text }));
    if (depth === 0) setBusy(true);   // chỉ bật "đang bận" ở lượt gọi gốc; các lượt tự viết tiếp/tự kiểm tra bên dưới dùng chung trạng thái này tới khi cả chuỗi xong
    setStatus(prevFiles.length ? "AI đang chỉnh code…" : "AI đang viết code…");
    codeFollow = true;   // tự chuyển theo file đang viết, bấm vào tab file khác thì dừng theo
    let text = "", timer = 0, last = 0, shown = 0;
    let cost = 0;
    const paint = () => { const t0 = performance.now(); paint1(); last = performance.now(); cost = last - t0; };
    const paint1 = () => {
      timer = 0;
      const p = parseCodeLive(text);
      if (p.fresh && !newProj && prevFiles.length) newProj = addProject();   // AI báo chủ đề mới: mở khung riêng, code cũ giữ nguyên
      codeNotes = p.notes;
      if (!p.files.length) return;
      files = mergeFiles(p.fresh ? [] : prevFiles, p.files, p.dels);
      const lastPath = p.files[p.files.length - 1].path;
      if (codeFollow || activeFile >= files.length) activeFile = Math.max(0, files.findIndex((f) => f.path === lastPath));
      renderFiles();
      const open = p.files[p.files.length - 1].open;
      $("codeInfo").textContent = `${files.length} file${open ? " · đang viết…" : ""}`;
      if (codeFollow) { const pre = $("codeText"); pre.scrollTop = pre.scrollHeight; }
      if (p.files.length !== shown) { shown = p.files.length; setStatus(hc.want ? `${hsTag()}: đang viết ${shown}/${hc.want} (${p.files[shown - 1].path})…` : `${hsLive()}AI đang viết code… (file ${shown}: ${p.files[shown - 1].path})`); }
    };
    let kept = [];
    try {
      const r = await streamRaw({ mode: "code", prompt, stack: $("stack").value.trim(), files: (override && hc.arkSources ? hc.arkSources : attach), history, codeFiles: prevFiles }, (t) => { text = t; if (!timer) timer = setTimeout(paint, Math.max(0, Math.min(500, Math.max(120, cost * 3)) - (performance.now() - last))); });
      clearTimeout(timer); timer = 0;
      let list, notes, fresh = false, dels = [], cut = r.truncated;
      if (r.json && r.json.files) { list = r.json.files.map((f) => ({ path: f.path, content: f.content, open: false })); notes = r.json.notes || ""; fresh = !!r.json.fresh; dels = r.json.dels || []; cut = !!r.json.truncated; }   // gateway không hỗ trợ stream: nhận cả cụm như trước
      else { const p = parseCodeLive(r.text); list = p.files; notes = p.notes; fresh = p.fresh; dels = p.dels; if (list.some((f) => f.open)) cut = true; }
      if (fresh && !list.length && !newProj) fresh = false;
      if (fresh && prevFiles.length && !newProj) newProj = addProject();
      // Đang chỉnh code mà AI chỉ trả lời bằng chữ (hỏi đáp): vẫn ghi vào hội thoại
      // AI trả lời thành công (đã tốn token/tiền) nhưng không viết đúng khuôn "=== FILE: ... ===" nên không tách được file nào:
      // trước đây toàn bộ nội dung bị vứt bỏ, giao diện quay về "Chưa có code" dù API đã trả kết quả. Giờ giữ lại nguyên văn thay vì mất trắng.
      if (!list.length && !dels.length && !(prevFiles.length && notes.trim() && !newProj)) {
        if (r.err) throw new Error(r.err);   // lỗi mạng/gateway thật: vẫn báo lỗi như cũ
        const rawText = (r.text || "").trim();
        // Rỗng hoàn toàn NHƯNG bị cắt giữa chừng (hết token trong lúc model còn đang suy luận ngầm <think>, nhất là
        // DeepSeek): không phải ngõ cụt thật, để rơi xuống cơ chế "tự viết tiếp" bên dưới tự nhắc model trả lời thẳng.
        if (!rawText && !cut) throw new Error("AI không trả về nội dung nào, hãy thử lại");
        if (rawText) {
          const ext = /```(?:js|jsx|ts|tsx)/i.test(rawText) ? "js" : /```python/i.test(rawText) ? "py" : /```html/i.test(rawText) ? "html" : /```css/i.test(rawText) ? "css" : "md";
          list = [{ path: `ket-qua-AI.${ext}`, content: rawText, open: false }];
          notes = "AI không dùng đúng khuôn tách file (=== FILE: ... ===) nên không chia được thành nhiều file riêng. Toàn bộ nội dung AI viết được giữ nguyên trong file ket-qua-AI — bạn đọc/kiểm tra rồi yêu cầu AI chia lại thành từng file nếu cần.";
        }
        // rawText rỗng và cut=true: không tạo file tạm, cứ để list/notes rỗng — khối "tự viết tiếp" phía dưới sẽ tự gửi thêm một lượt
      }
      // File cuối bị cắt dở mà trước đó đã có bản đầy đủ thì giữ bản cũ, không ghi đè bằng bản thiếu
      kept = list.filter((f) => !(f.open && !fresh && prevFiles.some((x) => x.path === f.path)));
      const dropped = list.filter((f) => !kept.includes(f)).map((f) => f.path);
      const gone = fresh ? [] : prevFiles.filter((f) => delHit(f.path, dels)).map((f) => f.path);   // file thật sự bị xóa (không gửi lại ở các lượt sau nên đỡ tốn token)
      files = mergeFiles(fresh ? [] : prevFiles, kept, dels);
      codeNotes = notes;
      kept.forEach((f) => { if (!f.open) hc.touched.add(f.path); });
      codeMsgs.push({ role: "user", text: prompt + attNote }, { role: "assistant", text: notes, files: kept.map((f) => f.path), deleted: gone, fresh });
      if (kept.length && codeFollow) activeFile = Math.max(0, files.findIndex((f) => f.path === kept[0].path));
      else activeFile = Math.min(prevActive, Math.max(0, files.length - 1));
      const pj = projects[curProj];
      if (pj && !pj.name) pj.name = projName(prompt);
      // Xóa hết file của một khung (khi còn khung khác) thì gỡ luôn khung trống đó; khung khác không bị đụng tới
      let removed = "";
      if (!files.length && projects.length > 1 && !newProj) { removed = projLabel(pj, curProj); dropProject(curProj); }
      attach = []; renderAttach();
      renderCodeLog(); showCode(); revealWork(); reviewReady = true;
      autoSwitch("model", r.model);
      const bad = r.err ? `Bị ngắt giữa chừng: ${r.err}. File cuối có thể thiếu hoặc dang dở. Gõ “viết tiếp file cuối” để AI làm nốt, hoặc gửi lại yêu cầu.` : cut ? "Kết quả có thể bị cắt cụt do quá dài (file cuối chưa hoàn chỉnh). Gõ “viết tiếp file cuối” hoặc yêu cầu nhỏ hơn." : "";
      const keepOld = dropped.length ? ` Giữ nguyên bản cũ của ${dropped.join(", ")} vì bản mới bị cắt dở.` : "";
      // Tự viết tiếp: có file dang dở hoặc bị cắt/đứt luồng. Dừng khi 2 vòng liền không thêm được file hoàn chỉnh nào, hoặc quá 40 vòng.
      if ((cut || r.err) && depth < 40) {
        const done = kept.filter((f) => !f.open).length;
        nextStall = done ? 0 : stall + 1;
        if (nextStall < (r.err ? 6 : 2)) {   // lỗi mạng/quá tải: cho thử nhiều vòng hơn, có chờ giữa các vòng
          if (r.err) waitMs = Math.min(10000, 2500 * (nextStall + 1));
          const unfinished = [...new Set(list.filter((f) => f.open).map((f) => f.path))];
          again = `[Tự động viết tiếp] Lượt trước bị ngắt giữa chừng do quá dài${unfinished.length ? `, file dang dở: ${unfinished.join(", ")}. Hãy viết lại ĐẦY ĐỦ từ dòng đầu các file này` : ". Hãy kiểm tra yêu cầu ban đầu của tôi"}, rồi viết nốt TẤT CẢ các file còn thiếu theo đúng cách chia file tôi đã yêu cầu (không gộp, không bỏ bài). Không viết lại các file đã hoàn chỉnh. Nếu đã đủ hết thì chỉ trả lời "Đã đủ".`;
        }
      }
      // Harness tiến độ: yêu cầu có N bài mà mới xuất ít hơn thì tự bắt làm tiếp phần còn thiếu (không phụ thuộc việc bị cắt hay không)
      if (!again && hc.want && hc.touched.size < hc.want && !r.err && depth < 40) {
        const before = hc.lastCount || 0; hc.lastCount = hc.touched.size;
        nextStall = hc.touched.size > before ? 0 : stall + 1;
        if (nextStall < 2) again = `[Harness kiểm tra tiến độ] Yêu cầu gốc của tôi cần ${hc.want} bài/file nhưng mới có ${hc.touched.size} file hoàn chỉnh (${[...hc.touched].slice(0, 30).join(", ")}). Hãy đối chiếu với yêu cầu gốc, liệt kê ngắn các bài CÒN THIẾU rồi viết ĐỦ tất cả các bài còn thiếu, mỗi bài một file đúng cách đặt tên đã dùng, không viết lại các bài đã xong, không gộp, không bỏ bài. Yêu cầu gốc: ${hc.orig}`;
      }
      // AI chỉ xác nhận bằng chữ ("đã rõ, tôi sẽ kiểm tra...") mà không xuất file dù được nhờ đổi code: nhắc lại một lần để xuất file ngay
      let textOnly = false;
      if (!again && depth === 0 && !override && prevFiles.length && !kept.length && !gone.length && !fresh && WANT_EDIT.test(prompt) && !ASK_ONLY.test(prompt) && notes.length < 600) {
        textOnly = true;
        again = `[Thực hiện ngay] Lượt trước bạn chỉ trả lời bằng chữ và chưa xuất khối === FILE === nào nên code chưa đổi. Hãy thực hiện NGAY yêu cầu sau: xuất đầy đủ các file đã sửa hoặc thêm mới, không xác nhận, không hứa hẹn. Yêu cầu: ${prompt}`;
      }
      if (again) setStatus(textOnly ? "AI mới trả lời bằng chữ, chưa xuất file. Đang yêu cầu xuất code…" : hc.want ? `${hsTag()}: mới ${hc.touched.size}/${hc.want} bài, tự làm tiếp phần còn thiếu (lượt ${depth + 1})…` : `Bị ngắt giữa chừng, đang tự viết tiếp (lượt ${depth + 1}, hiện có ${files.length} file)…`);
      else if (!again) setStatus((bad + keepOld).trim() || "", !!(bad || keepOld));   // thông báo cuối cùng thật sự ("Đã hoàn tất.") chỉ phát ra sau vòng tự kiểm tra bên dưới, trừ khi có lỗi/cắt cần người dùng biết ngay
    } catch (e) {
      clearTimeout(timer);
      if (newProj) rollbackProj(); else { files = prevFiles; codeNotes = prevNotes; activeFile = Math.min(prevActive, Math.max(0, files.length - 1)); }
      renderCodeLog(); showCode();   // bỏ bong bóng đang chờ, trả code về như trước khi gửi
      if (!override && !$("prompt").value) $("prompt").value = prompt;   // lỗi thì trả lại câu bạn đã gõ
      // Đang tự viết tiếp mà gặp quá tải/đứt kết nối: chờ rồi thử lại đúng lượt đó, không bỏ dở
      if (override && stall < 6 && /quá tải|overload|\b(429|500|502|503|504|529)\b|timeout|hết thời gian|ngắt|kết thúc sớm|không kết nối/i.test(e.message)) {
        again = override; nextStall = stall + 1; waitMs = Math.min(10000, 2500 * nextStall);
        setStatus(`Máy chủ báo lỗi, thử lại sau ${Math.round(waitMs / 1000)} giây… (${e.message.slice(0, 90)})`, true);
      } else setStatus(e.message, true);
    } finally {
      codeFollow = false;
    }
    if (again) { if (waitMs) await new Promise((ok) => setTimeout(ok, waitMs)); return genCode(again, depth + 1, nextStall, hc); }

    // Vòng tự kiểm tra ngầm: chỉ chạy một lần cho mỗi yêu cầu gốc (hc.selfChecked), ở đúng lá cuối cùng của nhánh thành
    // công (not "again"). Người dùng chỉ thấy bản file cuối cùng sau khi toàn bộ chuỗi review→sửa→review đã xong.
    if (reviewReady) {
      reviewReady = false;
      const hadBad = /Bị ngắt giữa chừng|cắt cụt/.test($("status").textContent || "");
      let check = {changed: false, verified: true, reason: ""};
      if (!hadBad && !hc.selfChecked && kept.length) {
        hc.selfChecked = true;
        check = await selfCheckLoop(hc.orig || prompt);
        if (check.changed) { renderCodeLog(); showCode(); }
      }
      if (!hadBad) {
        if (!check.verified) {
          setStatus("Đã giữ code hiện tại nhưng tự kiểm tra chưa hoàn tất: " + check.reason, true);
        } else {
          setStatus(hc.want && kept.length
            ? (hc.touched.size >= hc.want
                ? `${hsTag()}: Đã hoàn tất. Xong ${hc.touched.size}/${hc.want} bài.`
                : `Đã hoàn tất. Mới được ${hc.touched.size}/${hc.want} bài. Gõ “làm tiếp các bài còn thiếu” để chạy tiếp.`)
            : "Đã hoàn tất.");
        }
      }
      if (check.verified && $("autoReview")?.checked) runReview(hc.orig || prompt);
    }
    // Kiểm chứng lại BẢN FILE THẬT trước khi báo xong. Review model có thể chỉ thấy bản trích.
    const notebookErrors = arkNotebookPrecheck(files,hc.orig||prompt);
    if(notebookErrors.length){
      setStatus('Notebook chưa được xác nhận hoàn chỉnh: '+notebookErrors.slice(0,3).join(' '),true);
    }
    // ARK_GENERATED_REGISTER_CALL_V1: only register FINAL files, never streaming fragments.
    if (files.length && window.ARKGeneratedCodeLibrary?.register) {
      try {
        const project = projects[curProj] || {};
        const count = window.ARKGeneratedCodeLibrary.register(files, {
          projectId: project.id || "code", projectName: project.name || "Dự án Code"
        });
        if (count > 0) console.debug("ARK: tự lưu file AI", count); // ARK_TOAST_V11
      } catch (e) {
        console.error("Không lưu được file AI vào thư viện:", e);
        Toast.notify("Chưa đưa được file AI vào thư viện; hãy tải ZIP để giữ bản sao.", "warn");
      }
    }
    setBusy(false);   // cả chuỗi (viết/tự viết tiếp/tự kiểm tra ngầm) đã thật sự xong ở đây mới tắt trạng thái bận, không tắt sớm ở finally bên trên
  }

  $("gen").addEventListener("click", (e) => dispatch(e));   // bọc lại vì dispatch nằm ở js/modes.js (nạp sau)

  $("copyCode").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(files[activeFile].content); flash($("copyCode"), "Đã chép"); Toast.notify("Đã sao chép file", "ok"); }
    catch { setStatus("Không sao chép được, hãy bôi đen và copy thủ công.", true); }
  });

  // ARK_GENERATED_MANUAL_SAVE_V1
  (() => {
    const existing = document.getElementById("arkSaveAIToLibrary");
    const bar = $("dlZip")?.parentElement;
    if (existing || !bar) return;
    const b = document.createElement("button");
    b.id = "arkSaveAIToLibrary"; b.type = "button"; b.className = "ghost";
    b.textContent = "Lưu file AI vào thư viện";
    b.title = "Đưa các file trong khung Code hiện tại vào danh sách File AI đã tạo";
    b.addEventListener("click", () => {
      if (!files.length) return Toast.notify("Chưa có file Code để lưu.", "info");
      if (!window.ARKGeneratedCodeLibrary?.register)
        return Toast.notify("Thư viện file AI chưa được tải; thử làm mới trang.", "warn");
      const p = projects[curProj] || {};
      const n = window.ARKGeneratedCodeLibrary.register(files, {
        projectId: p.id || "code", projectName: p.name || "Dự án Code"
      });
      Toast.notify(`Đã lưu ${n} file AI vào thư viện.`, "ok");
    });
    bar.insertBefore(b, $("dlZip"));
  })();

  $("dlFile").addEventListener("click", () => {
    const f = files[activeFile];
    if (f) saveBlob(new Blob([f.content], { type: "text/plain;charset=utf-8" }), f.path.split("/").pop());
  });

  $("dlFigma").addEventListener("click", () => saveBlob(makeZip(figmaFiles()), "ark-figma-plugin.zip"));

  $("dlZip").addEventListener("click", () => {
    if (!files.length) return;
    const slug = (projects[curProj] && projects[curProj].name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
    saveBlob(makeZip(withFigma(files)), (projects.length > 1 ? (slug || "khung-" + (curProj + 1)) : "code-claude") + ".zip");   // chỉ gói file của khung đang mở
  });
// ARK_CODE_BUNDLE_V28: only share current generated project when Admin explicitly clicks Build.
window.ARKCodeBundleV28 = function(){
  if(typeof files==='undefined'||!Array.isArray(files)||!files.length)return null;
  const zipped=makeZip(withFigma(files));
  return {blob:zipped,name:'ark-code-current.zip'};
};
