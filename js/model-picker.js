// Chọn model cho từng tab.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Chọn model: mỗi tab tải lại danh sách model phù hợp với tác vụ đó -----
  let curList = [], curDef = "", curTask = "chat";

  const HINT_BASE = "Bấm vào ô để tìm và chọn model.";

  // ----- Báo model mới: nhớ lần đầu thấy mỗi model; model xuất hiện sau lần đầu được gắn nhãn "Mới" trong 7 ngày -----
  const NEW_KEY = "ark_models_seen", NEW_DAYS = 7;
  function markNew(task, list) {
    let seen = {};
    try { seen = JSON.parse(localStorage.getItem(NEW_KEY) || "{}"); } catch {}
    const first = !seen[task], now = Date.now(), fresh = [];
    seen[task] = seen[task] || {};
    list.forEach((m) => { if (seen[task][m.id] === undefined) { seen[task][m.id] = first ? 0 : now; if (!first) fresh.push(m.id); } });   // lần đầu mở app: coi tất cả là cũ
    try { localStorage.setItem(NEW_KEY, JSON.stringify(seen)); } catch {}
    if (fresh.length) Toast.notify(`Có ${fresh.length} model mới: ${fresh.slice(0, 3).join(", ")}${fresh.length > 3 ? "…" : ""}`, "ok");
    return seen[task];
  }
  const isNewModel = (id) => { const t = (JSON.parse(localStorage.getItem(NEW_KEY) || "{}")[curTask] || {})[id]; return !!t && Date.now() - t < NEW_DAYS * 864e5; };

  function renderModels(want) {
    try { markNew(curTask, curList); } catch {}
    const sel = $("model"), s2 = $("model2");
    const keep2 = s2.value;
    const pass = () => true;
    const groups = [
      ["image", "", "Model tạo ảnh"],
      ["video", "", "Model tạo video"],
      ["text", "gemini", "Gemini (ưu tiên)"],
      ["text", "anthropic", curTask === "image" ? "Vẽ ảnh SVG (Anthropic)" : "Anthropic"],
      ["text", "openai", curTask === "image" ? "Vẽ ảnh SVG bằng model chat (OpenAI)" : "OpenAI (GPT và các model khác)"],
      ["text", "", "Model"],
    ];
    if (curTask !== "image" && curTask !== "video") {   // Chat, Code: Gemini không được ưu tiên, xếp sau các nhóm khác
      const gi = groups.findIndex((g) => g[1] === "gemini"), gg = groups.splice(gi, 1)[0];
      gg[2] = "Gemini"; groups.splice(groups.length - 1, 0, gg);
    }
    const fill = (el, list, withDefault) => groups.forEach(([k, f, label]) => {
      const isGem = (m) => /gemini/i.test(m.id) && (m.kind || "text") === "text";   // Gemini luôn gom lên đầu, không lẫn vào nhóm định dạng
      const items = list.filter((m) => (m.kind || "text") === k && (k === "image" || k === "video" || (f === "gemini" ? isGem(m) : (!isGem(m) && (m.format || "") === f))));
      if (!items.length) return;
      const g = document.createElement("optgroup"); g.label = label;
      items.forEach((m) => { const o = document.createElement("option"); o.value = m.id; o.dataset.kind = m.kind || "text"; o.dataset.harness = m.harnessLabel || ""; try { if (isNewModel(m.id)) o.dataset.isNew = "1"; } catch {} o.textContent = m.id; g.appendChild(o); });
      el.appendChild(g);
    });
    sel.innerHTML = ""; fill(sel, curList.filter((m) => pass(m, want)), true);
    if (curList.some((m) => m.id === want)) sel.value = want;
    s2.innerHTML = '<option value="">Không so sánh</option>'; fill(s2, curList.filter((m) => pass(m, keep2)), false);
    if (curList.some((m) => m.id === keep2)) s2.value = keep2;
    syncCombo();
  }

  // ----- Ô chọn model: chỉ hiện tên model đang dùng, bấm vào mới xổ danh sách để tìm -----
  const combo = { open: false, act: -1, rows: [] };

  function showHarness() {
    const h = $("modelHint"), o = $("model").selectedOptions[0];
    if (!h || !curList.length) return;
    h.textContent = o && o.dataset.harness && o.dataset.kind === "text" ? `Harness ${o.dataset.harness} đang bật. ` + HINT_BASE : HINT_BASE;
  }

  function syncCombo() { if (!combo.open) $("modelFilter").value = $("model").value || ""; showHarness(); }

  function comboRows(q) {
    q = (q || "").trim().toLowerCase();
    const list0 = $("comboList"); list0.textContent = ""; const list = document.createDocumentFragment(); combo.rows = []; combo.act = -1;
    $("model").querySelectorAll("optgroup").forEach((g) => {
      const opts = [...g.querySelectorAll("option")].filter((o) => !q || o.value.toLowerCase().includes(q));
      if (!opts.length) return;
      const h = document.createElement("div"); h.className = "cgroup"; h.textContent = g.label; list.appendChild(h);
      opts.forEach((o) => {
        const r = document.createElement("div"); r.className = "copt" + (o.value === $("model").value ? " on" : ""); r.setAttribute("role", "option"); r.textContent = o.value; r.dataset.id = o.value;
        if (o.dataset.harness && o.dataset.kind === "text") { const b = document.createElement("small"); b.className = "hbadge"; b.textContent = o.dataset.harness; b.style.cssText = "margin-left:8px;opacity:.6;font-size:11px"; r.appendChild(b); }
        if (o.dataset.isNew) { const nb = document.createElement("small"); nb.className = "newbadge"; nb.textContent = "Mới"; r.appendChild(nb); }
        list.appendChild(r); combo.rows.push(r);
      });
    });
    if (!combo.rows.length) { const n = document.createElement("div"); n.className = "cgroup"; n.textContent = "Không có model nào khớp."; list.appendChild(n); }
    list0.appendChild(list);
  }

  $("comboList").addEventListener("mousedown", (e) => { const r = e.target.closest(".copt"); if (r) { e.preventDefault(); pickModel(r.dataset.id); } });   // mousedown để không mất focus trước khi chọn

  function openCombo() {
    const inp = $("modelFilter"), list = $("comboList");
    if (!combo.open) { combo.open = true; inp.select(); }
    inp.placeholder = "Tìm model…"; inp.setAttribute("aria-expanded", "true");
    comboRows(""); list.classList.add("show");
    const r = inp.getBoundingClientRect(), below = innerHeight - r.bottom;
    list.classList.toggle("up", below < 340 && r.top > below);
    const on = list.querySelector(".on"); if (on) list.scrollTop = Math.max(0, on.offsetTop - list.clientHeight / 2 + on.offsetHeight / 2);
  }

  function closeCombo() {
    combo.open = false; $("comboList").classList.remove("show"); $("modelFilter").setAttribute("aria-expanded", "false"); $("modelFilter").placeholder = "Chọn model…";
    syncCombo();   // không chọn model mới thì trả ô về tên model đang dùng
  }

  function pickModel(id) { const sel = $("model"); sel.value = id; sel.dispatchEvent(new Event("change")); closeCombo(); $("modelFilter").blur(); }

  $("modelFilter").addEventListener("focus", openCombo);

  $("modelFilter").addEventListener("click", () => { if (!combo.open) openCombo(); });

  $("modelFilter").addEventListener("input", () => { combo.open = true; comboRows($("modelFilter").value); $("comboList").classList.add("show"); });

  $("modelFilter").addEventListener("blur", closeCombo);

  $("modelFilter").addEventListener("keydown", (e) => {
    const rs = combo.rows;
    if (e.key === "Escape") { closeCombo(); $("modelFilter").blur(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); if (!combo.open) openCombo(); if (!rs.length) return;
      combo.act = (combo.act + (e.key === "ArrowDown" ? 1 : -1) + rs.length) % rs.length;
      rs.forEach((r, i) => r.classList.toggle("act", i === combo.act)); rs[combo.act].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && combo.open) { e.preventDefault(); const r = rs[combo.act >= 0 ? combo.act : 0]; if (r) pickModel(r.dataset.id); }
  });

  // Danh sách model có cache 5 phút; tải sẵn mọi tab từ lúc mở trang nên đăng nhập xong hiện ngay
  function fetchModels(task, svg) {
    // Key cache phải gồm cả tài khoản đang đăng nhập (ptv_gid): nếu không, danh sách model
    // tải trước khi đăng nhập (lúc chưa có tài khoản) sẽ bị trả lại y nguyên cho tài khoản
    // mới đăng nhập trong vòng 5 phút tiếp theo, dù server đã có dữ liệu mới cho tài khoản đó.
    let gid = ""; try { gid = localStorage.getItem("ptv_gid") || ""; } catch {}
    const mc = (fetchModels.c = fetchModels.c || new Map()), k = (window.ARKSuiteSession?"admin-user-":"") + task + (svg ? ":svg" : "") + "|" + gid, hit = mc.get(k);
    if (hit && Date.now() - hit.t < 30000) return hit.p;
    const e = { t: Date.now(), p: post({ mode: "models", task, svg: !!svg }) };
    mc.set(k, e);
    e.p.catch(() => { if (mc.get(k) === e) mc.delete(k); });   // lỗi thì không nhớ, lần sau gọi lại
    return e.p;
  }

  async function loadModels(task = mode) {
    const sel = $("model"), hint = $("modelHint"), my = ++loadSeq;
    const atask = task === "image" && ($("imgKind")?.value === "ui" || $("imgSvg")?.checked) ? "image-plan" : task === "video" && $("vidChat")?.checked ? "video-plan" : task;
    if (window.__loadAgentsFor) window.__loadAgentsFor(atask);
    hint.textContent = `Đang tải model cho tab ${TASK_NAME[task] || task}…`;
    try {
      const d = await fetchModels(atask, false);
      if (my !== loadSeq) return;                                  // đã chuyển tab khác, bỏ kết quả cũ
      let saved = ""; try { saved = localStorage.getItem("ptv_model_" + (window.ARKSuiteSession?"admin-user-":"") + atask) || ""; } catch {}
      curList = d.models.map((m) => (typeof m === "string" ? { id: m, format: "", kind: "text" } : m));
      curDef = d.default; curTask = task;
      renderModels(curList.some((m) => m.id === saved) ? saved : d.default);
      if (task === "image") { useGemini($("model")); if ($("imgKind").value === "ui") ensureTextModel(); }
      hint.textContent = curList.length ? HINT_BASE
        : task === "video" ? "Chưa thấy model video nào. Tick “Gồm cả model chat” để dựng bằng canvas/3D, hoặc đặt VIDEO_MODELS ở máy chủ."
        : "Không có model phù hợp.";
    } catch (e) {
      console.error("loadModels lỗi:", task, e);
      if (my === loadSeq) hint.textContent = "Không tải được danh sách model (lỗi mạng hoặc máy chủ). Thử lại bằng cách tải lại trang.";
    }
  }

  window.addEventListener('storage',e=>{if(e.key==='ark88-policy-version'){fetchModels.c?.clear();if(typeof fLoaded!=='undefined')fLoaded=false;if(typeof mode==='string'&&['chat','image','video','code'].includes(mode))void loadModels(mode);}});
  $("imgSvg").addEventListener("change", () => loadModels("image"));

  $("vidChat").addEventListener("change", () => loadModels("video"));

  $("model").addEventListener("change", () => {
    try { localStorage.setItem("ptv_model_" + (window.ARKSuiteSession?"admin-user-":"") + mode, $("model").value); } catch {}   // lưu trước để lỗi hiển thị không làm mất lựa chọn
    showHarness();
  });