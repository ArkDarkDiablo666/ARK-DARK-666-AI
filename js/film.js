// Tab PHIM: ảnh → kịch bản → phim, chèn chữ/ảnh.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ================= Tab Phim: ảnh → kịch bản → phim =================
  const film = { title: "", bible: "", look: "", pics: [], shots: [] };

  const fel = (t, p = {}, ...k) => { const e = document.createElement(t); Object.assign(e, p); k.forEach((c) => e.append(c)); return e; };

  const fsay = (m, err) => { $("fStatus").textContent = m || ""; $("fStatus").classList.toggle("error", !!err); Toast.status("film", m, err); };

  const fBusy = (b) => { $("filmPane").classList.toggle("fbusy", b); Toast.busy("film", b); };

  let fLoaded = false, fModelsP = Promise.resolve();

  async function fLoadModels() {
    if (fLoaded) return; fLoaded = true;
    const fill = async (sid, task, svg) => {
      const sel = $(sid); sel.textContent = "";
      try {
        const d = await fetchModels(task, svg);
        const list = d.models.map((m) => (typeof m === "string" ? { id: m, kind: "text" } : m)).filter((m) => task !== "video" || m.kind === "video");
        const gem = (m) => /gemini/i.test(m.id);
        if (task === "film") list.sort((a, b) => gem(b) - gem(a));   // tab Phim: ưu tiên Gemini
        list.forEach((m) => sel.append(fel("option", { value: m.id, textContent: m.id })));
        if (!list.length) sel.append(fel("option", { value: "", textContent: "(không có model phù hợp)" }));
        else if (list.some((m) => m.id === d.default)) sel.value = d.default;
        else if (task === "film" && list.some(gem)) sel.value = list.find(gem).id;
      } catch { sel.append(fel("option", { value: "", textContent: "Mặc định của máy chủ" })); fLoaded = false; }
    };
    const fillAgents = async () => {
      const sel = $("fAgent"); if (!sel) return; sel.textContent = "";
      sel.append(fel("option", { value: "", textContent: "ARK Agent (mặc định)" }));
      try {
        const r = await fetch("/api/agents?task=film");
        const d = await r.json().catch(() => ({ agents: [] }));
        (d.agents || []).forEach((a) => sel.append(fel("option", { value: a.id, textContent: a.name + (a.isDefault ? " (mặc định)" : "") })));
      } catch {}
    };
    await Promise.all([fill("fMText", "film", false), fLoadImg(), fill("fMVid", "video", false), fillAgents()]);
  }

  // Bộ lọc model ảnh giống tab Ảnh: mặc định chỉ model tạo ảnh thật, tick ô để thêm model chat vẽ SVG; có ô tìm và nhóm theo loại.
  let fImgList = [];

  function fRenderImg() {
    const sel = $("fMImg"), q = $("fImgFind").value.trim().toLowerCase(), keep = sel.value;
    sel.textContent = "";
    [["image", "", "Model tạo ảnh"], ["text", "gemini", "Gemini (ưu tiên)"], ["text", "anthropic", "Vẽ ảnh SVG (Anthropic)"], ["text", "openai", "Vẽ ảnh SVG bằng model chat (OpenAI)"], ["text", "", "Model"]].forEach(([k, f, label]) => {
      const items = fImgList.filter((m) => (m.kind || "text") === k && (k === "image" || (f === "gemini" ? /gemini/i.test(m.id) : !/gemini/i.test(m.id) && (m.format || "") === f)) && (!q || m.id.toLowerCase().includes(q)));
      if (!items.length) return;
      const g = fel("optgroup", { label }); items.forEach((m) => g.append(fel("option", { value: m.id, textContent: m.id }))); sel.append(g);
    });
    if (!sel.options.length) sel.append(fel("option", { value: "", textContent: "(không có model phù hợp)" }));
    else if ([...sel.options].some((o) => o.value === keep)) sel.value = keep;
  }

  async function fLoadImg() {
    try {
      const d = await fetchModels("image", $("fImgSvg").checked);
      fImgList = d.models.map((m) => (typeof m === "string" ? { id: m, kind: "text" } : m));
      const keep = $("fMImg").value; fRenderImg();
      if (!keep && [...$("fMImg").options].some((o) => o.value === d.default)) $("fMImg").value = d.default;
    } catch { $("fMImg").textContent = ""; $("fMImg").append(fel("option", { value: "", textContent: "Mặc định của máy chủ" })); fLoaded = false; }
  }

  const fRatio = () => normAspect($("fAsp").value);

  const fBadRatio = () => { if (fRatio()) return false; fsay("Tỉ lệ chưa hợp lệ. Ví dụ: 16:9, 4:5, 21:9 hoặc 1920x1080.", true); return true; };

  const fTitle = (label, t) => fel("strong", { textContent: label + (t ? ": " + t : "") });

  const picOf = (i) => (film.pics[i] && film.pics[i].img) || "";

  // Khung 1: ảnh (làm trước, là khung hình gốc của từng cảnh)
  function fInfo() {
    $("fPicInfo").textContent = `${film.pics.filter((p) => p.img).length}/${film.pics.length} ảnh`;
    $("fScriptInfo").textContent = `${film.shots.length} cảnh`;
    $("fFilmInfo").textContent = `${film.shots.filter((x) => x.clip).length}/${film.shots.length} cảnh`;
  }

  function renderPics() {
    fInfo();
    const box = $("fPics"); box.textContent = "";
    film.pics.forEach((p, i) => box.append(fel("div", { className: "fshot" }, fTitle(`Ảnh ${i + 1}`),
      p.img ? fel("img", { src: p.img, alt: "" }) : fel("p", { className: "hint", textContent: "Chưa có ảnh." }),
      fel("label", { textContent: "Ghi chú cho khung hình này (tuỳ chọn)" }),
      fel("textarea", { rows: 2, value: p.note || "", oninput: (e) => { p.note = e.target.value; } }),
      fel("div", { className: "frow" },
        fel("button", { type: "button", className: "ghost", textContent: p.img ? (p.up ? "Thay bằng ảnh AI" : "Tạo lại ảnh") : "Tạo ảnh", onclick: () => fPics([i]) }),
        fel("button", { type: "button", className: "ghost", textContent: "Xoá ảnh", onclick: () => { film.pics.splice(i, 1); $("fNPic").value = film.pics.length || 1; renderPics(); renderScript(); renderClips(); Toast.notify(`Đã xoá ảnh ${i + 1}`, "ok"); } })))));
  }

  function fPicsNew() {
    const n = Math.min(12, Math.max(1, Number($("fNPic").value) || 4));
    while (film.pics.length < n) film.pics.push({ note: "", img: "" });
    while (film.pics.length > n && !film.pics[film.pics.length - 1].up) film.pics.pop();   // ảnh người dùng tải lên thì giữ lại
    renderPics(); return fPics(film.pics.map((_, i) => i).filter((i) => !film.pics[i].up));
  }

  async function fPics(list) {
    if (fBadRatio()) return;
    const idea = $("fPicIdea").value.trim();
    if (!idea) { fsay("Hãy mô tả ảnh (nhân vật, bối cảnh, phong cách).", true); return; }
    fBusy(true);
    try {
      for (const i of list) {
        const p = film.pics[i], n = film.pics.length; fsay(`Đang tạo ảnh ${i + 1}/${n}…`);
        const prompt = `${idea}\n${p.note || `Khung hình ${i + 1} trên ${n} của cùng một câu chuyện, các khung liên tiếp, giữ nhân vật, trang phục và phong cách nhất quán.`}`.slice(0, 3900);
        const d = await post({ mode: "image", model: $("fMImg").value || undefined, svg: $("fImgSvg").checked, prompt, style: "cinematic film still, consistent characters and palette", size: fRatio(), have: 0, res: Number($("fResImg").value) || 0 });
        const u = d.images ? d.images[0] : d.svgs && d.svgs[0] ? svgUrl(d.svgs[0]) : "";
        if (!u) throw new Error("Không nhận được ảnh, hãy thử lại.");
        p.img = u; p.up = false; renderPics(); renderScript(); renderClips();
      }
      fsay("Xong ảnh. Sang khung 2 để viết kịch bản bám theo các ảnh này.");
    } catch (e) { fsay(e.message, true); } finally { fBusy(false); }
  }

  // Khung 2: kịch bản (đọc các ảnh ở khung 1, sửa được)
  function renderScript() {
    fInfo();
    const box = $("fScriptOut"); box.textContent = "";
    if (!film.shots.length) return;
    box.append(fel("h3", { textContent: film.title || "Phim", style: "margin:14px 0 0;font-size:16px" }));
    film.shots.forEach((s, i) => box.append(fel("div", { className: "fshot" }, fTitle(`Cảnh ${i + 1}`, s.title),
      picOf(i) ? fel("img", { src: picOf(i), alt: "" }) : fel("span"),
      fel("p", { className: "hint", textContent: s.narration || "" }),
      fel("label", { textContent: "Prompt video (tiếng Anh)" }),
      fel("textarea", { rows: 4, value: s.video_prompt || "", oninput: (e) => { s.video_prompt = e.target.value; } }))));
  }

  async function picFiles() {
    const out = [];
    for (const [i, p] of film.pics.entries()) {
      if (!p.img || p.img.startsWith("data:image/svg")) continue;   // SVG: AI dựa vào ghi chú, không đọc được ảnh
      try { out.push({ kind: "image", name: `anh-${i + 1}.jpg`, mime: "image/jpeg", data: await shrink(await (await fetch(p.img)).blob()) }); } catch {}
    }
    return out;
  }

  // Tải ảnh của người dùng: mỗi ảnh là khung hình của một cảnh theo thứ tự
  async function fAddPics(files) {
    const policy = await window.ARK88Policy?.refresh();
    const lim = policy || {batchFiles:20,pendingFiles:60,fileMiB:8,requestMiB:64};
    const list = [...files].filter(x => x.type.startsWith("image/"));
    if (!list.length) return;
    if (list.length > lim.batchFiles) return fsay(`Tối đa ${lim.batchFiles} file mỗi lần chọn.`, true);
    let added=0, failed=0, reason="";
    for (const f of list) {
      if (film.pics.length >= Math.min(12,lim.pendingFiles-(fScriptPdf?1:0))) { failed++; reason="Đã đạt giới hạn số ảnh."; continue; }
      try {
        if(f.size>lim.fileMiB*1048576)throw Error(`File ${f.name} vượt ${lim.fileMiB} MiB.`);
        const data=await shrink(f), refs=film.pics.filter(p=>p.img?.startsWith("data:image/jpeg;base64,")).map(p=>({kind:"image",data:p.img.split(",")[1]}));
        window.ARK88Policy?.validate([...refs,...(fScriptPdf?[fScriptPdf]:[]),{kind:"image",name:f.name,data}]);
        film.pics.push({note:"",img:"data:image/jpeg;base64,"+data,up:true});added++;
      } catch(e) { failed++;reason=e?.message||`Không đọc được ${f.name}.`; }
    }
    $("fNPic").value = film.pics.length || 1; renderPics(); renderScript(); renderClips();
    if(failed)fsay(`Đã thêm ${added} ảnh, ${failed} ảnh không được thêm. ${reason}`,true);
    else fsay(`Đã thêm ${added} ảnh. Sang khung 2 để viết kịch bản bám theo các ảnh này.`);
  }

  // Kịch bản của người dùng: dán trực tiếp, hoặc tải .txt/.md (đọc thành chữ) / .pdf (gửi nguyên file cho AI)
  let fScriptPdf = null;

  function fScriptTag() { const b = $("fScriptName"); b.hidden = !fScriptPdf; b.textContent = fScriptPdf ? `📄 ${fScriptPdf.name} ✕` : ""; }

  async function fLoadScriptFile(f) {
    try {
      const lim=await window.ARK88Policy?.refresh();
      if(lim&&f.size>lim.fileMiB*1048576)throw Error(`File vượt ${lim.fileMiB} MiB.`);
      if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
        if (f.size > 8e6) throw new Error("PDF lớn hơn 8MB.");
        const pdf = { kind: "pdf", name: f.name, data: (await readAs(f, "readAsDataURL")).split(",")[1] };
        window.ARK88Policy?.validate([...await picFiles(),pdf]);
        fScriptPdf=pdf;
        fsay(`Đã đính kèm kịch bản PDF: ${f.name}`);
      } else {
        if (f.size > 2e6) throw new Error("File kịch bản lớn hơn 2MB.");
        const t = await readAs(f, "readAsText");
        $("fScriptText").value = t.slice(0, 12000); fScriptPdf = null;
        fsay(t.length > 12000 ? "Kịch bản dài hơn 12.000 ký tự, chỉ dùng phần đầu. Hãy chia phim thành nhiều phần." : `Đã nạp kịch bản: ${f.name}`, t.length > 12000);
      }
      fScriptTag();
    } catch (e) { fsay(e.message || `Không đọc được ${f.name}.`, true); }
  }

  async function fScript() {
    if (fBadRatio()) return;
    const idea = $("fIdea").value.trim(), txt = $("fScriptText").value.trim();
    if (!idea && !txt && !fScriptPdf) { fsay("Hãy nhập ý tưởng, dán kịch bản hoặc tải file kịch bản.", true); return; }
    fBusy(true); fsay("AI đang đọc ảnh và kịch bản…");
    try {
      const secs = fShotSecs(), files = await picFiles();
      if (fScriptPdf) files.push(fScriptPdf);
      await window.ARK88Policy?.refresh();window.ARK88Policy?.validate(files);
      const d = await post({ mode: "film-script", model: $("fMText").value || undefined, agentId: ($("fAgent") && $("fAgent").value) || undefined, prompt: idea, script: txt || (fScriptPdf ? "(xem file PDF kịch bản đính kèm)" : ""), n: secs.length, secs, sec: FCLIP, aspect: fRatio(), files, pics: film.pics.length, notes: film.pics.map((p) => p.note || "") });
      film.title = d.title; film.bible = d.bible; film.look = "";
      film.shots = d.shots.map((s, i) => ({ ...s, clip: "", sec: secs[i] || FCLIP }));
      renderScript(); renderClips();
      fsay(`Đã viết ${film.shots.length} cảnh (${film.shots.map((s) => s.sec).join(" + ")} giây). Sửa prompt nếu cần rồi sang khung 3 để tạo phim.` + (d.note ? " " + d.note : ""));
    } catch (e) { fsay(e.message, true); } finally { fBusy(false); }
  }

  // ----- Chèn chữ / ảnh: dùng chung cho tab Phim (từng cảnh, thẻ) và tab Video (toàn video) -----
  const newOv = (o = {}) => ({ text: "", tpos: "bottom", tsize: 6, tcolor: "#ffffff", img: "", ipos: "tr", isize: 18, ...o });

  const ovHas = (o) => !!(o && (String(o.text || "").trim() || o.img));

  const vOv = newOv();

  async function fileToUrl(f, max = 1400) {
    const b = await createImageBitmap(f), k = Math.min(1, max / Math.max(b.width, b.height));
    const c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
    return c.toDataURL(/png|webp|gif/i.test(f.type) ? "image/png" : "image/jpeg", 0.9);   // PNG giữ nền trong suốt của logo
  }

  const fsel = (opts, val, on) => { const s = fel("select", {}); opts.forEach(([v, t]) => s.append(fel("option", { value: String(v), textContent: t }))); s.value = String(val); s.onchange = () => on(s.value); return s; };

  function ovForm(o, rerender) {
    const pick = fel("input", { type: "file", accept: "image/*", hidden: true });
    pick.onchange = async () => { const f = pick.files[0]; pick.value = ""; if (!f) return; try { o.img = await fileToUrl(f); (rerender || (() => {}))(); } catch { fsay("Không đọc được ảnh.", true); } };
    const box = fel("div", {},
      fel("label", { textContent: "Chữ chèn (phụ đề, tiêu đề)" }),
      fel("textarea", { rows: 2, value: o.text || "", oninput: (e) => { o.text = e.target.value; } }),
      fel("div", { className: "frow" },
        fsel([["top", "Chữ ở trên"], ["center", "Chữ ở giữa"], ["bottom", "Chữ ở dưới"]], o.tpos, (v) => { o.tpos = v; }),
        fsel([[4, "Chữ nhỏ"], [6, "Chữ vừa"], [9, "Chữ lớn"], [13, "Chữ rất lớn"]], o.tsize, (v) => { o.tsize = Number(v); }),
        fel("input", { type: "color", value: o.tcolor || "#ffffff", title: "Màu chữ", oninput: (e) => { o.tcolor = e.target.value; }, style: "width:48px;padding:2px" })),
      fel("label", { textContent: "Ảnh chèn (logo, hình)" }),
      o.img ? fel("img", { src: o.img, alt: "", style: "max-height:90px;width:auto;object-fit:contain" }) : fel("span"),
      fel("div", { className: "frow" },
        fel("button", { type: "button", className: "ghost", textContent: o.img ? "Đổi ảnh" : "⬆ Tải ảnh", onclick: () => pick.click() }),
        o.img ? fel("button", { type: "button", className: "ghost", textContent: "Bỏ ảnh", onclick: () => { o.img = ""; (rerender || (() => {}))(); } }) : fel("span")),
      fel("div", { className: "frow" },
        fsel([["tl", "Góc trên trái"], ["tr", "Góc trên phải"], ["bl", "Góc dưới trái"], ["br", "Góc dưới phải"], ["c", "Giữa khung"]], o.ipos, (v) => { o.ipos = v; }),
        fsel([[10, "Ảnh nhỏ"], [18, "Ảnh vừa"], [30, "Ảnh lớn"], [50, "Ảnh rất lớn"]], o.isize, (v) => { o.isize = Number(v); })),
      pick);
    return box;
  }

  const FONT = '"Be Vietnam Pro", "Segoe UI", system-ui, sans-serif';

  function ovWrap(g, text, maxW) {
    const out = [];
    for (const para of String(text).split("\n")) { let line = ""; for (const w of para.split(/\s+/).filter(Boolean)) { const t = line ? line + " " + w : w; if (line && g.measureText(t).width > maxW) { out.push(line); line = w; } else line = t; } out.push(line); }
    return out;
  }

  function drawText(g, W, H, text, tpos, tsize, color) {
    const size = Math.max(10, Math.round((H * (tsize || 6)) / 100));
    g.save(); g.font = `700 ${size}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
    const lines = ovWrap(g, text, W * 0.88), lh = size * 1.25, bh = lines.length * lh;
    const cy = tpos === "top" ? H * 0.07 + bh / 2 : tpos === "center" ? H / 2 : H * 0.94 - bh / 2;
    const bw = Math.min(W * 0.96, Math.max(...lines.map((l) => g.measureText(l).width)) + size * 1.2), bx = (W - bw) / 2, by = cy - bh / 2 - size * 0.3;
    g.fillStyle = "rgba(0,0,0,0.5)"; g.beginPath(); g.roundRect ? g.roundRect(bx, by, bw, bh + size * 0.6, size * 0.4) : g.rect(bx, by, bw, bh + size * 0.6); g.fill();
    g.fillStyle = color || "#fff"; lines.forEach((l, k) => g.fillText(l, W / 2, cy - bh / 2 + lh * (k + 0.5)));
    g.restore();
  }

  function drawImg(g, W, H, img, ipos, isize) {
    if (!img) return;
    const w = (W * (isize || 18)) / 100, h = w * (img.naturalHeight / img.naturalWidth), m = W * 0.03;
    const x = ipos === "c" ? (W - w) / 2 : ipos[1] === "l" ? m : W - w - m, y = ipos === "c" ? (H - h) / 2 : ipos[0] === "t" ? m : H - h - m;
    g.drawImage(img, x, y, w, h);
  }

  function drawOv(g, W, H, o) { if (!o) return; if (o.imgEl) drawImg(g, W, H, o.imgEl, o.ipos, o.isize); if (String(o.text || "").trim()) drawText(g, W, H, o.text.trim(), o.tpos, o.tsize, o.tcolor); }

  function drawCard(g, W, H, c) {
    g.fillStyle = c.bg || "#0b0b0c"; g.fillRect(0, 0, W, H);
    const hasT = String(c.text || "").trim();
    if (c.imgEl) { const k = Math.min((W * 0.7) / c.imgEl.naturalWidth, (H * (hasT ? 0.5 : 0.8)) / c.imgEl.naturalHeight), w = c.imgEl.naturalWidth * k, h = c.imgEl.naturalHeight * k; g.drawImage(c.imgEl, (W - w) / 2, hasT ? H * 0.1 : (H - h) / 2, w, h); }
    if (hasT) drawText(g, W, H, c.text.trim(), c.imgEl ? "bottom" : "center", c.tsize || 8, c.tcolor || "#fff");
  }

  const imgCache = new Map();

  const loadImg = (src) => !src ? Promise.resolve(null) : (imgCache.get(src) || (imgCache.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; })), imgCache.get(src)));

  let composeTok = 0;

  // Phát hoặc ghi lại cả phim: video + chữ/ảnh chèn + thẻ tĩnh, vẽ lên canvas (ghi: MediaRecorder, thời gian thực, cần giữ tab mở).
  async function composeFilm(items, { record = false, say = () => {}, canvas = null } = {}) {
    if (!items.length) throw new Error("Chưa có gì để phát.");
    if (record && (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream)) throw new Error("Trình duyệt này không hỗ trợ ghép video. Hãy dùng Chrome/Edge hoặc tải từng cảnh.");
    const tok = ++composeTok, dead = () => tok !== composeTok;
    for (const it of items) { if (it.ov) it.ov.imgEl = await loadImg(it.ov.img); if (it.card) it.card.imgEl = await loadImg(it.card.img); }
    const srcs = [];
    for (const [i, it] of items.entries()) {
      if (!it.url) { srcs.push(null); continue; }
      if (!record) { srcs.push(it.url); continue; }
      say(`Đang tải cảnh ${i + 1}/${items.length} để ghép…`);
      try { const r = await fetch(it.url); if (!r.ok) throw 0; srcs.push(URL.createObjectURL(await r.blob())); }
      catch { throw new Error("Không tải được cảnh để ghép (máy chủ video có thể chặn CORS). Hãy bấm Tải để lưu từng cảnh."); }
    }
    const v = document.createElement("video"); v.playsInline = true; v.preload = "auto";
    v.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px"; document.body.appendChild(v);
    const load = (src) => new Promise((ok, no) => { v.onloadedmetadata = () => ok(); v.onerror = () => no(new Error("Không đọc được một cảnh.")); v.src = src; });
    let ac = null, rec = null, alive = true;
    try {
      const first = srcs.find(Boolean); let W = 1280, H = 720;
      if (first) { await load(first); W = v.videoWidth || W; H = v.videoHeight || H; } else { const a = fRatio() || "16:9", [aw, ah] = a.split(":").map(Number); if (ah > aw) { W = 720; H = 1280; } }
      const c = canvas || document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
      let mime = "", chunks = [], stopped = null;
      if (record) {
        const tracks = [...c.captureStream(30).getVideoTracks()];
        try { ac = new (window.AudioContext || window.webkitAudioContext)(); const dest = ac.createMediaStreamDestination(); ac.createMediaElementSource(v).connect(dest); tracks.push(...dest.stream.getAudioTracks()); } catch { ac = null; }
        mime = ["video/mp4;codecs=avc1,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
        rec = new MediaRecorder(new MediaStream(tracks), mime ? { mimeType: mime, videoBitsPerSecond: 8e6 } : {});
        rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        stopped = new Promise((ok) => { rec.onstop = ok; });
        rec.start(500);
      }
      let cur = null;   // mục đang vẽ
      const tick = () => {
        if (!alive || dead()) return;
        try { if (cur && cur.card) drawCard(g, W, H, cur.card); else if (cur) { g.drawImage(v, 0, 0, W, H); drawOv(g, W, H, cur.ov); } } catch {}
        requestAnimationFrame(tick);
      };
      tick();
      for (const [i, it] of items.entries()) {
        if (dead()) break;
        cur = it; say(`${record ? "Đang ghép" : "Đang phát"} ${i + 1}/${items.length}…${record ? " (theo thời gian thực, giữ tab này mở)" : ""}`);
        if (it.card) { await new Promise((ok) => setTimeout(ok, (it.dur || 3) * 1000)); continue; }
        if (i || v.src !== srcs[i]) await load(srcs[i]);
        if (ac) await ac.resume();
        await new Promise((ok, no) => { v.onended = () => ok(); v.onerror = () => no(new Error(`Lỗi khi phát cảnh ${i + 1}.`)); v.play().catch(no); });
      }
      if (!record) return null;
      alive = false; rec.stop(); await stopped;
      return { blob: new Blob(chunks, { type: (mime || "video/webm").split(";")[0] }), ext: mime.startsWith("video/mp4") ? "mp4" : "webm" };
    } finally { alive = false; try { if (rec && rec.state !== "inactive") rec.stop(); } catch {} srcs.forEach((s) => s && s.startsWith("blob:") && URL.revokeObjectURL(s)); v.remove(); if (ac) ac.close().catch(() => {}); }
  }

  film.cards = [];

  const fItems = () => {
    const items = [], n = film.shots.length, at = (k) => film.cards.filter((c) => Math.min(c.at, n) === k).forEach((c) => items.push({ card: c, dur: c.sec || 3 }));
    film.shots.forEach((s, i) => { at(i); if (s.clip) items.push({ url: s.clip, ov: s.ov }); });
    at(n);
    return items;
  };

  // Khung 3: dựng phim từng cảnh rồi phát nối tiếp
  function renderCard(c) {
    return fel("div", { className: "fshot" }, fTitle("Thẻ", c.at === 0 ? "mở đầu" : c.at >= film.shots.length ? "kết" : `trước cảnh ${c.at + 1}`),
      fel("div", { className: "frow" }, fsel([[2, "2 giây"], [3, "3 giây"], [4, "4 giây"], [6, "6 giây"]], c.sec || 3, (v) => { c.sec = Number(v); }),
        fel("input", { type: "color", value: c.bg || "#0b0b0c", title: "Màu nền", oninput: (e) => { c.bg = e.target.value; }, style: "width:48px;padding:2px" })),
      ovFormCard(c),
      fel("button", { type: "button", className: "ghost", textContent: "Xoá thẻ", onclick: () => { film.cards = film.cards.filter((x) => x !== c); renderClips(); Toast.notify("Đã xoá thẻ", "ok"); } }));
  }

  // Thẻ dùng cùng form chèn chữ/ảnh nhưng ảnh nằm giữa khung (ipos "c"), chữ ở dưới hoặc giữa
  function ovFormCard(c) { return ovForm(c, renderClips); }

  function addCard(at) { film.cards.push({ at, sec: 3, bg: "#0b0b0c", text: "", img: "", tpos: "center", tsize: 8, tcolor: "#ffffff", ipos: "c", isize: 50 }); renderClips(); Toast.notify("Đã thêm thẻ mới", "ok"); }

  function renderClips() {
    fInfo();
    const box = $("fClips"); box.textContent = "";
    const n = film.shots.length, cardsAt = (k) => film.cards.filter((c) => Math.min(c.at, n) === k);
    film.shots.forEach((s, i) => {
      cardsAt(i).forEach((c) => box.append(renderCard(c)));
      s.ov = s.ov || newOv();
      box.append(fel("div", { className: "fshot" }, fTitle(`Cảnh ${i + 1}`, s.title),
        s.clip ? fel("video", { src: s.clip, controls: true, playsInline: true }) : picOf(i) ? fel("img", { src: picOf(i), alt: "" }) : fel("p", { className: "hint", textContent: "Chưa có cảnh." }),
        fel("button", { type: "button", className: "ghost", textContent: s.clip ? "Tạo lại cảnh" : "Tạo cảnh", onclick: () => fClips([i]) }),
        (() => { const d = fel("details", { open: ovHas(s.ov), style: "margin-top:8px" }, fel("summary", { textContent: "Chèn chữ / ảnh vào cảnh này" }), ovForm(s.ov, renderClips)); return d; })(),
        fel("button", { type: "button", className: "ghost", style: "margin-top:8px", textContent: "+ Thẻ ảnh/chữ trước cảnh này", onclick: () => addCard(i) })));
    });
    cardsAt(n).forEach((c) => box.append(renderCard(c)));
  }

  async function fClips(list) {
    if (fBadRatio()) return;
    const vm = $("fMVid").value;
    if (!film.shots.length) { fsay("Chưa có kịch bản. Viết kịch bản ở khung 2 trước.", true); return; }
    if (!vm) { fsay("Chưa có model tạo video.", true); return; }
    if (list.length > 3 && !(await Dlg.confirm(`Sẽ tạo ${list.length} cảnh, mỗi cảnh một lần gọi model video (tốn phí, vài phút mỗi cảnh). Tiếp tục?`, { ok: "Tiếp tục" }))) return;
    fBusy(true);
    const pool = { cur: vm, alts: [...$("fMVid").options].map((o) => o.value).filter((v) => v && v !== vm) };
    try {
      for (const i of list) {
        const s = film.shots[i], n = film.shots.length, label = `Cảnh ${i + 1}/${n}`;
        if (!i) film.look = "";   // dựng lại cảnh 1 thì hình thật đã đổi, mô tả cũ không còn đúng
        if (i && !film.look && film.shots[0].clip) { fsay(`${label}: đang ghi nhớ nhân vật và bối cảnh từ cảnh 1…`); film.look = await describeLook(film.shots[0].clip); }
        let frame = "";
        const prevClip = i && film.shots[i - 1].clip;
        if (i && $("fChain").checked && prevClip) { fsay(`${label}: đang lấy khung hình cuối của cảnh trước để nối liền…`); frame = await lastFrame(prevClip); }
        const p = continuityPrompt(film.bible, i, n, film.shots, !!frame, film.look || "");
        fsay(`${label}: đang gửi yêu cầu tới model video…${i && $("fChain").checked && !frame ? " (chưa có khung cuối cảnh trước, nối bằng mô tả chữ)" : ""}`);
        const pic = $("fChain").checked && i && frame ? "" : picOf(i);
        s.clip = await runClipSafe(p, fRatio(), false, label, { say: fsay, res: Number($("fResVid").value) || 0, seconds: s.sec || FCLIP, image: frame || ($("fUseImg").checked && pic && !pic.startsWith("data:image/svg") ? pic : "") }, pool);
        renderClips();
      }
      fsay("Xong. Bấm Phát cả phim hoặc Tải các cảnh.");
    } catch (e) { fsay(e.message, true); } finally { fBusy(false); }
  }

  async function fPlay() {
    const items = fItems();
    if (!items.length) { fsay("Chưa có cảnh nào để phát.", true); return; }
    $("fPlayer").hidden = true; $("fPlayer").pause && $("fPlayer").pause();
    const cvp = $("fCanvas"); cvp.hidden = false;
    try { await composeFilm(items, { canvas: cvp, say: fsay }); fsay("Đã phát xong."); } catch (e) { fsay(e.message, true); }
  }

  async function fDownload() {
    const urls = film.shots.map((s) => s.clip).filter(Boolean);
    for (const [i, u] of urls.entries()) { try { saveBlob(await (await fetch(u)).blob(), `phim-canh${i + 1}.mp4`); } catch { window.open(u, "_blank"); } await new Promise((r) => setTimeout(r, 400)); }
  }

  // Thời lượng: nhập tay (giây/phút/giờ) hoặc bấm chọn sẵn. Mỗi cảnh ~8 giây, tối đa 30 cảnh mỗi lần.
  const FCLIP = 8, FMAX = 30;

  const fSecs = () => Math.max(1, Math.round((Number($("fDur").value) || 0) * Number($("fUnit").value)));

  // Chia tổng thời lượng thành các cảnh 4/6/8 giây (model video chỉ nhận các độ dài này): 20 giây = 8 + 8 + 4.
  const splitSecs = (total) => {
    const out = []; let left = Math.max(4, Math.round(total));
    while (left > 0) {
      let s = Math.min(8, left);
      if (left - s > 0 && left - s < 4 && left - 4 >= 4) s = left - 4;   // chừa ít nhất 4 giây cho cảnh sau
      s = Math.max(4, Math.min(8, s)); if (s % 2) s++;
      out.push(s); left -= s;
    }
    return out;
  };

  const fShotSecs = () => { const s = splitSecs(fSecs()).slice(0, FMAX); while (s.length < film.pics.length && s.length < FMAX) s.push(FCLIP); return s; };   // có nhiều ảnh hơn thì mỗi ảnh một cảnh

  const fShotsN = () => fShotSecs().length;

  const fHuman = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} giờ ` : "") + (s % 3600 >= 60 ? `${Math.floor((s % 3600) / 60)} phút ` : "") + (s % 60 ? `${s % 60} giây` : "");

  [[8, "8 giây"], [16, "16 giây"], [32, "32 giây"], [60, "1 phút"], [120, "2 phút"], [240, "4 phút"]].forEach(([s, t]) =>
    $("fPresets").append(fel("button", { type: "button", className: "seg", textContent: t, onclick: () => { const m = s % 60 === 0; $("fUnit").value = m ? "60" : "1"; $("fDur").value = m ? s / 60 : s; } })));

  $("fImgSvg").addEventListener("change", fLoadImg);

 $("fImgFind").addEventListener("input", fRenderImg);

  $("fImgAll").addEventListener("click", fPicsNew);

  $("fPicUp").addEventListener("click", () => $("fPicFile").click());

  $("fPicFile").addEventListener("change", (e) => { fAddPics(e.target.files); e.target.value = ""; });

  $("fScriptUp").addEventListener("click", () => $("fScriptFile").click());

  $("fScriptFile").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) fLoadScriptFile(f); });

  $("fScriptName").addEventListener("click", () => { fScriptPdf = null; fScriptTag(); Toast.notify("Đã bỏ file kịch bản", "info"); });

  $("fScriptBtn").addEventListener("click", fScript);

  $("fFilmAll").addEventListener("click", () => fClips(film.shots.map((s, i) => (s.clip ? -1 : i)).filter((i) => i >= 0)));

  $("fPlay").addEventListener("click", fPlay);

  $("fCards").addEventListener("click", () => addCard(0));

  $("fCardEnd").addEventListener("click", () => addCard(film.shots.length));

  $("fCaps").addEventListener("click", () => { if (!film.shots.length) { fsay("Chưa có kịch bản.", true); return; } film.shots.forEach((s) => { s.ov = s.ov || newOv(); s.ov.text = s.narration || ""; }); renderClips(); fsay("Đã đặt lời dẫn làm phụ đề cho từng cảnh. Phát cả phim để xem."); });

  const renderVOv = () => { $("vOvBox").textContent = ""; $("vOvBox").append(ovForm(vOv, renderVOv)); };

  renderVOv();

  fInfo();

  $("fDl").addEventListener("click", fDownload);

  $("fMerge").addEventListener("click", async () => {
    const items = fItems();
    if (!items.some((x) => x.url)) { fsay("Chưa có cảnh nào đã tạo để ghép.", true); return; }
    fBusy(true);
    try { const r = await composeFilm(items, { record: true, say: fsay }); saveBlob(r.blob, `phim-${Date.now()}.${r.ext}`); fsay("Đã ghép xong, file đã được tải về."); }
    catch (e) { fsay(e.message, true); } finally { fBusy(false); }
  });

  const baseF = setMode;

  setMode = function (m) {
    const f = m === "film";
    baseF(f ? "video" : m);
    $("shell").classList.toggle("film", f);
    $("filmPane").hidden = !f;
    if (f) { stop(); $("videoPane").hidden = true; ALL.forEach((n) => $("m" + n).classList.remove("active")); mode = "film"; const firstLoad = !fLoaded, p = fLoadModels(); if (firstLoad) fModelsP = p; }
    $("mFilm").classList.toggle("active", f);
    document.documentElement.dataset.mode = m;
    try { localStorage.setItem("ptv_tab", m); } catch {}   // nhớ tab đang mở để F5 không nhảy về Chat
  };

  $("mFilm").addEventListener("click", () => setMode("film"));