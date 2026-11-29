// Bộ nhớ hội thoại: tự tóm tắt, lưu trong trình duyệt.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ===== Bộ nhớ hội thoại: tự tóm tắt, chỉ giữ bản code mới nhất, lưu trong trình duyệt =====
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };

  const DEF_TITLE = "Cuộc trò chuyện mới";

  const newSide = () => ({ h: [], s: "", up: 0 });   // h: tin nhắn, s: bản tóm tắt, up: số tin đã được tóm tắt

  const newConv = () => ({ id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), title: DEF_TITLE, at: Date.now(), sides: [newSide(), newSide()] });

  // Dữ liệu localStorage có thể hỏng/đổi cấu trúc: chuẩn hoá thay vì để cả trang chết lúc tải
  const cleanSide = (x) => { x = x && typeof x === "object" ? x : {}; const h = (Array.isArray(x.h) ? x.h : []).filter((m) => m && typeof m === "object" && (m.role === "user" || m.role === "assistant")).map((m) => ({ ...m, text: typeof m.text === "string" ? m.text : "" })); return { ...x, h, s: typeof x.s === "string" ? x.s : "", up: Math.max(0, Math.min(h.length, +x.up || 0)) }; };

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

  let pendingSum = Promise.resolve();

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
    let raw = side.h.slice(side.up).slice(-keepN());
    if (raw[0] && raw[0].role === "assistant") raw = raw.slice(1);
    // Cặp tin mới nhất giữ nguyên văn (người dùng hay hỏi tiếp về nó); các câu trả lời cũ hơn chưa tóm tắt thì rút gọn
    const trim = (t) => (t.length > 1500 ? t.slice(0, 1500) + " …[đã rút gọn]" : t);
    return { history: raw.map((x, i) => (x.role === "assistant" ? { ...x, text: i >= raw.length - 2 ? stripCode(x.text) : trim(stripCode(x.text)) } : x)), summary: side.s, codeFiles: latestFiles(side) };
  }

  function summarize(side, model) {
    const end = side.h.length, msgs = side.h.slice(side.up).map((x) => ({ role: x.role, text: stripCode(x.text).slice(0, 6000) }));
    if (msgs.length < 2) return Promise.resolve();
    return post({ mode: "summarize", model, prev: side.s, messages: msgs })
      .then((d) => { if (d.summary) { side.s = d.summary; side.up = end; save(); renderMemInfo(); } }).catch(() => {});
  }

  // ARK_MEMORY_IMPORT_V13: merge remote snapshots, never delete local history.
  window.ARKMemoryImport = (remote) => {
    if (!Array.isArray(remote) || !remote.length) return;
    if ($("workspace")?.classList.contains("busy")) return;
    let changed = false;
    for (const c of remote) {
      if (!c?.id || !Array.isArray(c.sides) || c.sides.length !== 2) continue;
      const local = convs.find(x => x.id === c.id);
      if (!local) { convs.push(c); changed = true; }
      else if (Number(c.at || 0) > Number(local.at || 0)) {
        if (conv === local) conv = c;
        convs = convs.map(x => x.id === c.id ? c : x);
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

  const bubble = (m) => {
    const d = document.createElement("div"); d.className = "msg assistant";
    if (m.model) { const t = document.createElement("div"); t.className = "mtag"; t.textContent = m.model; d.appendChild(t); }
    const c = document.createElement("div"); c.className = "md";
    const r = Fmt.render(m.text, false); c.innerHTML = r.html; d._codes = r.codes;   // _codes: các khối code, dùng cho nút Sao chép / Xem demo
    d.appendChild(c); return d;
  };

  function renderMemInfo() {
    const c = ctxOf(conv.sides[0]);
    $("memInfo").textContent = conv.sides[0].h.length ? `Gửi kèm mỗi câu hỏi: ${c.summary ? "bản tóm tắt + " : ""}${c.history.length} tin gần nhất${c.codeFiles.length ? `, ${c.codeFiles.length} file code (chỉ bản mới nhất)` : ""}.` : "";
  }

  function renderChat() {
    const log = $("chatLog"); log.textContent = "";
    const [A, B] = conv.sides;
    const cmp = cmpOn() && B.h.length === A.h.length && A.h.length > 0;
    A.h.forEach((m, i) => {
      if (m.role === "user") { const d = document.createElement("div"); d.className = "msg user"; d.innerHTML = esc(m.text).replace(/\n/g, "<br>"); d.appendChild(macts(msgBtn("✎ Sửa", "Sửa câu hỏi này rồi gửi lại", () => chatRewind(i, false)))); log.appendChild(d); return; }
      const regen = () => macts(msgBtn("↻ Trả lời lại", "Hỏi lại câu trước đó và nhận câu trả lời mới", () => chatRewind(i - 1, true)));
      if (!cmp) { const bb = bubble(m); bb.appendChild(regen()); log.appendChild(bb); return; }
      const row = document.createElement("div"); row.className = "cmprow";
      const b1 = bubble(m); b1.appendChild(regen());
      row.appendChild(b1); row.appendChild(bubble(B.h[i])); log.appendChild(row);
    });
    $("chatEmpty").hidden = A.h.length > 0;
    log.scrollTop = log.scrollHeight;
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
