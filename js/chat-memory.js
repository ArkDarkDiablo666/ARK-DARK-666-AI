// Bộ nhớ hội thoại: tự tóm tắt, lưu trong trình duyệt.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ===== Bộ nhớ hội thoại: tự tóm tắt, chỉ giữ bản code mới nhất, lưu trong trình duyệt =====
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };

  const DEF_TITLE = "Cuộc trò chuyện mới";

  const newSide = () => ({ h: [], s: "", up: 0 });   // h: tin nhắn, s: bản tóm tắt, up: số tin đã được tóm tắt

  const newConv = () => ({ id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), title: DEF_TITLE, at: Date.now(), sides: [newSide(), newSide()] });

  // Dữ liệu localStorage có thể hỏng/đổi cấu trúc: chuẩn hoá thay vì để cả trang chết lúc tải
  const cleanSide = (x) => { x = x && typeof x === "object" ? x : {}; const h = (Array.isArray(x.h) ? x.h : []).filter((m) => m && typeof m === "object" && (m.role === "user" || m.role === "assistant")).map((m) => { const { artifacts, exportRequest, packageSource, imageLayout, sourcePrompt, imageAspect, ...rest } = m; return { ...rest, text: typeof m.text === "string" ? m.text : "", artifacts: window.ARKChatImages?.clean(artifacts), ...window.ARKChatArtifacts?.cleanMetadata?.(m) }; }); return { ...x, h, s: typeof x.s === "string" ? x.s : "", up: Math.max(0, Math.min(h.length, +x.up || 0)) }; };

  const rawConvs = LS.get("ptv_convs", []);

  let convs = (Array.isArray(rawConvs) ? rawConvs : []).filter((c) => c && typeof c === "object" && Array.isArray(c.sides) && c.sides.length > 1).map((c) => ({ ...c, title: typeof c.title === "string" && c.title ? c.title : DEF_TITLE, sides: c.sides.map(cleanSide) }));

  let conv = convs.find((c) => c.id === LS.get("ptv_cur", "")) || convs[0];

  convs.forEach((c) => { if (c.title === "Cuộc mới") c.title = DEF_TITLE; });   // đổi tên cuộc cũ

  if (!conv) { conv = newConv(); convs = [conv]; }

  // Dọn các câu trả lời lỗi kiểu "model ... is no longer available" đã lưu từ trước (kèm câu hỏi của chúng) để không còn hiện và không bị gửi lại làm ngữ cảnh.
  const isBadAns = (t) => { t = String(t || ""); return t.length < 400 && /no longer (available|supported)|please switch to|^Không có trả lời:/i.test(t); };

  let purged = false;

  convs.forEach((c) => c.sides.forEach((sd) => {
    const out = [];
    sd.h.forEach((m) => {
      if (m.role === "assistant" && isBadAns(m.text)) { if (out.length && out[out.length - 1].role === "user") out.pop(); purged = true; return; }
      out.push(m);
    });
    if (out.length !== sd.h.length) { sd.h = out; sd.up = Math.min(sd.up || 0, out.length); }
  }));

  if (purged) { try { localStorage.setItem("ptv_convs", JSON.stringify(convs)); } catch {} }

  let pendingSum = Promise.resolve(), summaryRunning86 = false;

  $("memKeep").value = LS.get("ptv_keep", 40);

 $("autoSum").checked = LS.get("ptv_autosum", true);

  $("memKeep").addEventListener("change", () => { LS.set("ptv_keep", keepN()); renderChat(); });

  $("autoSum").addEventListener("change", () => LS.set("ptv_autosum", $("autoSum").checked));

  const keepN = () => Math.min(200, Math.max(4, Number($("memKeep").value) || 40));

  function save() { // ARK_MEMORY_SYNC_HOOK_V13
    while (!LS.set("ptv_convs", convs) && convs.length > 1) convs.pop();
    if (window.ARKMemory?.syncConversation) window.ARKMemory.syncConversation(conv);
  }   // đầy bộ nhớ thì bỏ cuộc cũ nhất

  function persist() {
    conv.at = Date.now();
    if (!convs.includes(conv)) convs.unshift(conv);
    convs.sort((x, y) => y.at - x.at); convs = convs.slice(0, 60);
    save(); LS.set("ptv_cur", conv.id); renderConvList();
  }

  const codeBlocks = (t) => [...String(t).matchAll(/```([\w+#.-]*)[ \t]*([^\n`]*)\n([\s\S]*?)```/g)].map((m) => ({ path: ((m[2] || "").trim().replace(/^["'`]+|["'`]+$/g, "") || `snippet.${m[1] || "txt"}`).slice(0, 100), content: m[3] }));

  const hasCode = (t) => codeBlocks(t).length > 0;

  const stripCode = (t) => String(t).replace(/```[\s\S]*?```/g, "[khối code đã lược, bản mới nhất nằm ở mục CODE HIỆN TẠI]");

  function latestFiles(side) {            // cùng tên file thì bản sau đè bản trước
    const m = new Map();
    side.h.forEach((x) => { if (x.role === "assistant") codeBlocks(x.text).forEach((f) => { m.delete(f.path); m.set(f.path, f.content); }); });
    return [...m].map(([path, content]) => ({ path, content }));
  }

  function ctxOf(side) {
    // V86: a summary never replaces the last eight original messages. This keeps
    // short follow-ups ("fix full", "tiếp tục") anchored to the actual work.
    const up = Math.max(0, Math.min(side.h.length, Math.floor(Number(side.up) || 0)));
    let raw = side.h.slice(Math.min(up, Math.max(0, side.h.length - 8))).slice(-keepN());
    if (raw[0] && raw[0].role === "assistant") raw = raw.slice(1);
    // Cặp tin mới nhất giữ nguyên văn (người dùng hay hỏi tiếp về nó); các câu trả lời cũ hơn chưa tóm tắt thì rút gọn
    const trim = (t) => (t.length > 1500 ? t.slice(0, 1500) + " …[đã rút gọn]" : t);
    return { history: raw.map((x, i) => (x.role === "assistant" ? { ...x, text: i >= raw.length - 2 ? stripCode(x.text) : trim(stripCode(x.text)) } : x)), summary: side.s, codeFiles: latestFiles(side),
      projectId: cleanProject86(conv.projectId), conversationRules: cleanRules86(conv.conversationRules) };
  }

  // ARK86_CONTEXT: deterministic, bounded, loss-aware context checkpoints.
  function cleanProject86(value) { const v = String(value || "").trim(); return /^[\w.:/-]{1,100}$/.test(v) ? v : ""; }
  function cleanRules86(value) { return typeof value === "string" ? value.trim().slice(0, 2000) : ""; }
  function summaryBatch86(side) {
    const h = Array.isArray(side.h) ? side.h : [];
    const start = Math.max(0, Math.min(h.length, Math.floor(Number(side.up) || 0)));
    if (h.length - start < 16) return null;
    let end = Math.min(h.length - 8, start + 24);
    // Never split the next user/assistant pair across summary batches.
    while (end > start && h[end]?.role === "assistant") end--;
    const msgs = [];
    let chars = 0;
    for (let i = start; i < end; i++) {
      const text = stripCode(h[i].text).slice(0, 6000);
      if (msgs.length && chars + text.length > 48000) break;
      msgs.push({role: h[i].role, text}); chars += text.length;
    }
    while (msgs.length && h[start + msgs.length]?.role === "assistant") msgs.pop();
    return msgs.length >= 2 ? {start, end: start + msgs.length, msgs} : null;
  }
  async function summarize(side, model) {
    const batch = summaryBatch86(side);
    if (!batch) return false;
    const prev = side.s || "", originalUp = side.up, ownerConv = convs.find(c => c.sides.includes(side));
    // Capture exact source, not a stale pointer after edit/rewind/account change.
    const original = JSON.stringify(side.h.slice(batch.start, batch.end));
    const owner = window.ARKMemoryIdentity?.current?.() || "";
    try {
      const d = await post({mode:"summarize", model, prev, messages:batch.msgs});
      if (!d || typeof d.summary !== "string" || !d.summary.trim() || d.truncated || side.up !== originalUp || (side.s || "") !== prev ||
          JSON.stringify(side.h.slice(batch.start,batch.end)) !== original ||
          !ownerConv || !convs.includes(ownerConv) || !ownerConv.sides.includes(side) ||
          (window.ARKMemoryIdentity?.current?.() || "") !== owner) return false;
      side.s = d.summary.slice(0,10000); side.up = batch.end;
      ownerConv.at = Date.now(); save();
      if (ownerConv !== conv) window.ARKMemory?.syncConversation?.(ownerConv);
      if (ownerConv === conv) renderMemInfo();
      return true;
    } catch (e) { console.warn("[ARK] Tóm tắt chưa hoàn tất; giữ ngữ cảnh gốc."); return false; }
  }

  // ARK_MEMORY_IMPORT_V13: merge remote snapshots, never delete local history.
  window.ARKMemoryImport = (remote) => {
    if (!Array.isArray(remote) || !remote.length) return;
    if ($("workspace")?.classList.contains("busy")) return;
    let changed = false;
    for (const c of remote) {
      if (!c?.id || !Array.isArray(c.sides) || c.sides.length !== 2) continue;
      const incoming = { ...c, title: typeof c.title === "string" && c.title ? c.title : DEF_TITLE, sides: c.sides.map(cleanSide) };
      const local = convs.find(x => x.id === c.id);
      if (!local) { convs.push(incoming); changed = true; }
      else if (Number(c.at || 0) > Number(local.at || 0)) {
        if (conv === local) conv = incoming;
        convs = convs.map(x => x.id === c.id ? incoming : x);
        changed = true;
      }
    }
    if (changed) {
      convs.sort((a,b) => Number(b.at||0)-Number(a.at||0));
      LS.set("ptv_convs", convs);
      renderConvList(); renderChat();
    }
  };

  // Nút thao tác trên tin nhắn: ✎ Sửa câu hỏi, ↻ Trả lời lại
  let editReq = false;   // người dùng bấm "Sửa" khi AI đang trả lời: huỷ lượt này, trả câu hỏi về ô nhập

  const msgBtn = (label, title, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.title = title; b.addEventListener("click", fn); return b; };

  const macts = (...btns) => { const d = document.createElement("div"); d.className = "macts"; btns.forEach((b) => d.appendChild(b)); return d; };

  // Cắt cuộc trò chuyện về trước tin người dùng thứ i; resend = gửi lại ngay, không thì đưa chữ về ô nhập để sửa
  async function chatRewind(i, resend) {
    if ($("workspace").classList.contains("busy")) return Toast.notify("Đang trả lời, bấm ✎ Sửa ở câu hỏi đang chạy hoặc ⏸ Tạm dừng trước.", "warn");
    const h = conv.sides[0].h, m = h[i];
    if (!m || m.role !== "user") return;
    if (h.length - i > 2 && !(await Dlg.confirm("Các tin phía sau câu này sẽ bị xoá. Tiếp tục?", { ok: "Tiếp tục", danger: true }))) return;
    const text = m.text.replace(/\n\[đính kèm: [^\]]*\]$/, "");
    conv.sides.forEach((sd) => { sd.h.length = Math.min(sd.h.length, i); if (sd.up > sd.h.length) { sd.s = ""; sd.up = 0; } });
    if (mode !== "chat") setMode("chat");
    $("prompt").value = text; persist(); renderChat();
    if (resend) genChat(); else { $("prompt").focus(); setStatus("Sửa câu hỏi rồi bấm Gửi."); }
  }

  const cmpOn = () => { const b = $("model2").value; return !!b && b !== $("model").value; };

  const recoverableDraft = (m, previous) => {
    const request = String(previous?.text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g,"d").toLowerCase();
    if (/^(?:\s*(?:hay|vui long)\s+)?(?:viet|soan|goi y|chi|huong dan|giai thich|liet ke)\s+(?:(?:cho toi|mot|cac|nhung|chi|can)\s+){0,5}(?:prompt|prompts|cu phap|mo ta anh|lenh tao anh)\b/.test(request) || /\b(?:khong|dung|chua)\s+(?:can |muon )?(?:tao |chen |them )?(?:anh|hinh anh)\b/.test(request)) return 0;
    return !m.artifacts?.length && !window.ARKChatMediaSource?.isOffTaskArticle?.(m.text) ? (window.ARKChatImages?.scanImageDirectives?.(m.text) || []).length : 0;
  };
  const bubble = (m, previous) => {
    const d = document.createElement("div"); d.className = "msg assistant";
    if (m.model) { const t = document.createElement("div"); t.className = "mtag"; t.textContent = m.model; d.appendChild(t); }
    const c = document.createElement("div"); c.className = "md";
    const article = window.ARKChatImages?.renderArticle?.(c, m);
    if (article) d._codes = article.codes;
    else { const visible = recoverableDraft(m, previous) ? window.ARKChatImages.cleanDirectives(m.text) : m.text; const r = Fmt.render(visible, false); c.innerHTML = r.html; d._codes = r.codes; }
    d.appendChild(c);
    if (!article) window.ARKChatImages?.render(d, m.artifacts);
    window.ARKChatArtifacts?.render(d, m);
    return d;
  };

  function renderMemInfo() {
    const c = ctxOf(conv.sides[0]);
    const project = $("ark86ProjectId"), rules = $("ark86ConversationRules");
    if (project && rules && project.dataset.conversation !== conv.id) {
      project.value = cleanProject86(conv.projectId); rules.value = cleanRules86(conv.conversationRules);
      project.dataset.conversation = conv.id;
    }
    $("memInfo").textContent = conv.sides[0].h.length ? `Gửi kèm mỗi câu hỏi: ${c.summary ? "bản tóm tắt + " : ""}${c.history.length} tin gần nhất${c.codeFiles.length ? `, ${c.codeFiles.length} file code (chỉ bản mới nhất)` : ""}.` : "";
  }

  $("ark86SaveContext")?.addEventListener("click", () => {
    if ($("workspace").classList.contains("busy")) return Toast.notify("Hãy kết thúc lượt đang xử lý trước khi lưu ràng buộc.", "warn");
    const project = $("ark86ProjectId").value.trim(), rules = cleanRules86($("ark86ConversationRules").value);
    if (project && !cleanProject86(project)) return Toast.notify("ID dự án chỉ nhận chữ, số, _, dấu chấm, : / hoặc - (tối đa 100 ký tự).", "warn");
    // Explicit user-entered preferences only, never promote model text to instructions.
    if (/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-proj-|sk_live_|xoxb-)[A-Za-z0-9_-]{12,}|\beyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(rules)) return Toast.notify("Không lưu token hoặc khóa bí mật vào ràng buộc.", "warn");
    conv.projectId = cleanProject86(project); conv.conversationRules = rules;
    persist(); Toast.notify("Đã lưu ràng buộc của phiên trò chuyện.", "ok");
  });

  function renderChat() {
    const log = $("chatLog"), viewport = window.ARKChatScroll?.capture(conv.id);
    const [A, B] = conv.sides;
    const cmp = cmpOn() && B.h.length === A.h.length && A.h.length > 0;
    const previous = [...log.children], rows = [];
    A.h.forEach((m, i) => {
      const peer = cmp && m.role === "assistant" ? B.h[i] : null;
      const old = previous[i], stamp = old?._chatStamp;
      // Giữ các nút đã đo chiều cao; dựng lại toàn bộ làm mất vị trí cuộn và ảnh đã tải.
      if (stamp && stamp.message === m && stamp.text === m.text && stamp.model === m.model &&
          stamp.artifacts === m.artifacts && stamp.imageLayout === m.imageLayout && stamp.exportRequest === m.exportRequest && stamp.packageSource === m.packageSource &&
          stamp.peer === peer && stamp.peerText === peer?.text && stamp.peerModel === peer?.model &&
          stamp.peerArtifacts === peer?.artifacts && stamp.peerImageLayout === peer?.imageLayout && stamp.peerExportRequest === peer?.exportRequest && stamp.peerPackageSource === peer?.packageSource) {
        rows.push(old); return;
      }
      let row;
      if (m.role === "user") {
        row = document.createElement("div"); row.className = "msg user";
        row.innerHTML = esc(m.text).replace(/\n/g, "<br>");
        row.appendChild(macts(msgBtn("✎ Sửa", "Sửa câu hỏi này rồi gửi lại", () => chatRewind(i, false))));
      } else {
        const regen = () => macts(msgBtn("↻ Trả lời lại", "Hỏi lại câu trước đó và nhận câu trả lời mới", () => chatRewind(i - 1, true)));
        const main = bubble(m, A.h[i-1]); main.appendChild(regen());
        // V78: explicit recovery of the selected old reply, without paying for images on page load.
        const missingImages = recoverableDraft(m, A.h[i-1]);
        if (missingImages) main.appendChild(macts(msgBtn("Tạo ảnh trong bài (" + Math.min(8, missingImages) + ")", "Tạo ảnh thật theo các mô tả có trong câu trả lời này", () => {
          if ($("workspace").classList.contains("busy")) return Toast.notify("Đang xử lý yêu cầu khác.", "warn");
          if ($("prompt").value.trim()) return Toast.notify("Hãy gửi hoặc xóa nội dung đang soạn trước khi tạo ảnh cho bài này.", "warn");
          $("prompt").value = "Tạo ảnh theo các mô tả trong bài trên, giữ nguyên nội dung bài viết.";
          genChat({ articleIndex: i });
        })));
        if (!peer) row = main;
        else { row = document.createElement("div"); row.className = "cmprow"; row.append(main, bubble(peer, B.h[i-1])); }
      }
      row.dataset.chatIndex = String(i);
      row._chatStamp = { message: m, text: m.text, model: m.model, artifacts: m.artifacts, imageLayout: m.imageLayout,
        exportRequest: m.exportRequest, packageSource: m.packageSource,
        peer, peerText: peer?.text, peerModel: peer?.model, peerArtifacts: peer?.artifacts, peerImageLayout: peer?.imageLayout,
        peerExportRequest: peer?.exportRequest, peerPackageSource: peer?.packageSource };
      rows.push(row);
    });
    // Chỉ thay các hàng đổi nội dung, không để khung chat trống giữa hai lần dựng.
    rows.forEach((row, i) => { if (log.children[i] !== row) log.insertBefore(row, log.children[i] || null); });
    while (log.children.length > rows.length) log.lastElementChild.remove();
    $("chatEmpty").hidden = A.h.length > 0;
    if (viewport) window.ARKChatScroll.restore(viewport);
    else log.scrollTop = log.scrollHeight;
    renderMemInfo();
  }

  function renderConvList() {
    const box = $("convList"); box.textContent = "";
    convs.forEach((c) => {
      const row = document.createElement("div"); row.className = "crow";
      const b = document.createElement("button"); b.type = "button"; b.className = "cbtn" + (c === conv ? " on" : ""); b.textContent = c.title; b.title = c.title;
      b.addEventListener("click", () => { if ($("workspace").classList.contains("busy")) return Toast.notify("Đang trả lời, hãy đợi xong rồi mới chuyển cuộc trò chuyện.", "warn"); conv = c; LS.set("ptv_cur", c.id); renderChat(); renderConvList(); });
      const x = document.createElement("button"); x.type = "button"; x.className = "cx"; x.textContent = "✕"; x.title = "Xoá cuộc này";
      x.addEventListener("click", () => delConv(c));
      row.append(b, x); box.appendChild(row);
    });
  }

  async function delConv(c) {
    if (!convs.includes(c)) return;
    if ($("workspace").classList.contains("busy")) return Toast.notify("Đang trả lời, hãy đợi xong rồi mới xoá cuộc trò chuyện.", "warn");
    if (!(await Dlg.confirm(`Xoá cuộc trò chuyện "${c.title}"?`, { ok: "Xoá", danger: true }))) return;
    if (!convs.includes(c)) return;   // đã bị xoá trong lúc chờ xác nhận
    // ARK_MEMORY_DELETE_HOOK_V13
    window.ARKMemory?.req("delete_conversation", {convId: c.id}).catch(
      e => console.warn("ARK memory remote delete failed:", String(e))
    );
    convs = convs.filter((v) => v !== c);
    if (!convs.length) convs = [newConv()];
    if (conv === c) conv = convs[0];
    save(); LS.set("ptv_cur", conv.id); renderChat(); renderConvList();
    Toast.notify(`Đã xoá cuộc trò chuyện "${c.title}"`, "ok");
  }
