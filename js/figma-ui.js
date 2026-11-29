// Giao diện Figma: SVG nhiều lớp, Studio tách khối và dựng trang.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Thiết kế giao diện UI: SVG nhiều lớp, sao chép để dán vào Figma -----
  function figmaSvg(svg) {
    svg = figmaSafe(svg);   // bỏ filter/mask/style/rgba()... mà Figma nhập hay lỗi
    const m = svg.match(/<svg\b[^>]*>/i);
    if (!m) return svg;
    let tag = m[0];
    const vb = (tag.match(/viewBox\s*=\s*"([^"]+)"/i) || [])[1], p = vb ? vb.trim().split(/[\s,]+/).map(Number) : [];
    if (p[2] > 0 && p[3] > 0) { tag = tag.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, ""); tag = tag.replace(/<svg/i, `<svg width="${p[2]}" height="${p[3]}"`); }
    if (!/xmlns\s*=/.test(tag)) tag = tag.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    return svg.replace(m[0], () => tag);
  }

  async function copyFigma(svg) {
    const ok = await copyText(figmaSvg(svg));
    Toast.notify(ok ? "Đã sao chép. Mở Figma, bấm vào canvas rồi nhấn Ctrl + V." : "Không sao chép được, hãy dùng Tải SVG rồi kéo file vào Figma.", ok ? "ok" : "err");
  }

  // Tự chọn model hợp với chế độ, nhưng KHÔNG ghi đè khi lựa chọn hiện tại đã phù hợp. Trả về true nếu đã đổi.
  //  - Ảnh thường: ưu tiên model tạo ảnh thật (không phải SVG). Đang tick "vẽ SVG bằng model chat" thì giữ nguyên.
  //  - Thiết kế giao diện (Figma): cần model chat, ưu tiên Gemini.
  //  - Video và các tab khác: không đụng tới.
  function useGemini(sel) {
    if (mode !== "image") return false;
    const cur = sel.selectedOptions[0];
    const ui = $("imgKind").value === "ui";
    let pick;
    if (!ui) {
      if ($("imgSvg").checked) return false;                         // người dùng chủ động chọn vẽ SVG
      if (cur && cur.dataset.kind === "image") return false;         // đã là model tạo ảnh: giữ
      pick = [...sel.options].find((o) => o.dataset.kind === "image" && !o.disabled);
    } else {
      if (cur && cur.dataset.kind === "text") return false;          // đã là model chat: giữ lựa chọn của bạn
      pick = [...sel.options].find((o) => /gemini/i.test(o.value) && o.dataset.kind === "text" && !o.disabled);
    }
    if (!pick || sel.value === pick.value) return false;
    sel.value = pick.value; syncCombo(); return true;
  }

  function ensureTextModel() {
    const sel = $("model");
    if (useGemini(sel)) return;
    const o = sel.selectedOptions[0];
    if (o && o.dataset.kind === "text") return;
    const t = [...sel.options].filter((x) => x.dataset.kind === "text");
    const pick = t.find(x => !x.disabled);
    if (pick) { sel.value = pick.value; syncCombo(); }
  }

  window.__applyKind = function (ensure) {
    const ui = $("imgKind").value === "ui";
    $("uiOpts").hidden = !ui; syncUiOpts(); $("isizeBox").hidden = ui; $("iresBox").hidden = ui; $("imgSvgBox").hidden = ui;
    if (mode === "image") {
      if (ui) {
        $("heading").textContent = "Bạn muốn thiết kế giao diện gì?";
        $("lead").textContent = "Mô tả app hoặc website, chọn Desktop, Tablet, Mobile cùng lúc. AI thiết kế đủ các thiết bị với cùng nhận diện, gộp thành một bảng Figma để dán một lần.";
        $("promptLabel").textContent = "Mô tả giao diện";
        $("prompt").placeholder = "Ví dụ: App đặt cà phê cho quán Mộc: màn hình chính có danh sách món, giỏ hàng và nút đặt hàng, tông nâu kem ấm.";
        $("gen").textContent = "Tạo giao diện";
      } else { [$("heading").textContent, $("lead").textContent, $("promptLabel").textContent, $("prompt").placeholder] = hint.image; $("gen").textContent = "Tạo ảnh"; }
    }
    if (ensure && ui) modelsReady.then(ensureTextModel);
  };

  window.__setKind = async function (k) {
    $("imgKind").value = k;
    const ui = k === "ui";
    $("imgSvg").checked = ui;
    window.__applyKind(false);
    if (!ui) delete $("imgGrid").dataset.plat;
    await loadModels("image");
    if (ui) ensureTextModel();
  };

  $("imgKind").addEventListener("change", () => window.__setKind($("imgKind").value));

  // ----- Khung Studio (trong khu vực Giao diện Figma): tách khối, chọn khối, dựng trang, thông báo và nhật ký -----
  {
    const stQ = (id) => document.getElementById(id);
    const ST_TYPES = ["navbar", "hero", "features", "cards", "pricing", "testimonial", "faq", "cta", "footer", "form", "gallery", "table", "sidebar", "stats", "other"];
    const ST_TOKEN_LABELS = { primary: "Màu chủ đạo", onPrimary: "Chữ trên nút", accent: "Màu nhấn", bg: "Nền trang", surface: "Nền thẻ", text: "Chữ chính", muted: "Chữ phụ", border: "Viền" };
    const ST_FONTS = ["Be Vietnam Pro", "Inter", "Roboto", "Open Sans", "Montserrat", "Nunito", "Noto Sans", "Lexend", "Plus Jakarta Sans", "Quicksand", "Raleway", "Work Sans", "Source Sans 3", "Playfair Display", "Lora", "Merriweather", "Barlow"];
    const ST_PRESETS = ["Giới thiệu", "Bảng giá", "Liên hệ", "Sản phẩm", "Tin tức", "Câu hỏi thường gặp"];
    const ST = { ref: null, name: "", designMd: "", tokens: {}, fonts: { heading: "Be Vietnam Pro", body: "Be Vietnam Pro" }, radius: "12px", comps: [], pages: [], outputs: [] };

    // ----- Nhật ký: lưu trong trình duyệt (localStorage), tối đa 300 dòng -----
    const ST_LOG_KEY = "ptv_studio_log", ST_LOG_MAX = 300;
    const ST_LOG = (() => { try { const a = JSON.parse(localStorage.getItem(ST_LOG_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } })();
    const stLogRender = () => {
      const box = stQ("stLogList"); box.innerHTML = "";
      ST_LOG.slice().reverse().forEach((e) => {
        const row = document.createElement("div"); row.className = "stLogRow lv-" + e.lv;
        const t = document.createElement("span"); t.className = "stLogT"; t.textContent = e.t;
        const m = document.createElement("span"); m.textContent = e.msg;
        row.append(t, m); box.appendChild(row);
      });
      stQ("stLogCount").textContent = ST_LOG.length ? `(${ST_LOG.length})` : "";
    };
    const stLog = (lv, msg) => {
      ST_LOG.push({ d: new Date().toISOString(), t: new Date().toLocaleTimeString("vi-VN", { hour12: false }), lv, msg: String(msg).slice(0, 500) });
      if (ST_LOG.length > ST_LOG_MAX) ST_LOG.splice(0, ST_LOG.length - ST_LOG_MAX);
      try { localStorage.setItem(ST_LOG_KEY, JSON.stringify(ST_LOG)); } catch {}
      stLogRender();
    };

    // ----- Thông báo: mọi sự kiện quan trọng đều có toast (kênh "misc" cho tiến trình) và được ghi vào nhật ký -----
    const stToast = (kind, msg) => {
      if (kind === "progress") Toast.status("misc", msg, false);
      else if (kind === "err") Toast.status("misc", msg, true);
      else Toast.notify(msg, kind);
      stLog(kind === "progress" ? "info" : kind, msg);
    };
    const stMsg = (id, t, err) => { const el = stQ(id); el.textContent = t; el.classList.toggle("err", !!err); };
    const stSlug = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const stFileFor = (t) => (stSlug(t) === "trang-chu" ? "index.html" : (stSlug(t) || "trang") + ".html");
    const stRead = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error("Không đọc được file")); r.readAsDataURL(f); });
    const stMkBtn = (label, fn, disabled, cls) => { const b = document.createElement("button"); b.type = "button"; b.className = "stBtn sm" + (cls ? " " + cls : ""); b.textContent = label; b.disabled = !!disabled; b.onclick = fn; return b; };
    const stHex = (v) => (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(v || "")) ? v : "");
    const stModel = () => ($("model").value || "mặc định");

    // ----- Ảnh mẫu -----
    const stSetRef = async (f) => {
      if (!f || !/^image\//.test(f.type)) { stMsg("stStatus", "Hãy chọn file ảnh PNG, JPG hoặc WebP.", true); return stToast("warn", "File không phải ảnh PNG, JPG hoặc WebP."); }
      try {
        const url = await stRead(f);
        ST.ref = { kind: "image", name: f.name, mime: f.type, data: url.split(",")[1], url };
        stQ("stPreview").src = url; stQ("stPreview").hidden = false;
        stQ("stAnalyze").disabled = false;
        stMsg("stStatus", `Đã nhận ${f.name}. Bấm phân tích để tách khối.`);
        stToast("ok", `Đã nhận ảnh ${f.name} (${(f.size / 1024).toFixed(0)} KB).`);
      } catch (e) { stToast("err", e.message); }
    };
    stQ("stFile").addEventListener("change", (e) => stSetRef(e.target.files[0]));
    stQ("stPick").addEventListener("click", () => stQ("stFile").click());
    const stDrop = stQ("stDrop");
    ["dragenter", "dragover"].forEach((ev) => stDrop.addEventListener(ev, (e) => { e.preventDefault(); stDrop.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) => stDrop.addEventListener(ev, (e) => { e.preventDefault(); stDrop.classList.remove("over"); }));
    stDrop.addEventListener("drop", (e) => stSetRef(e.dataTransfer.files[0]));

    stQ("stAnalyze").onclick = async () => {
      stQ("stAnalyze").disabled = true;
      stMsg("stStatus", "AI đang tách khối và đọc phong cách…");
      stToast("progress", "AI đang tách khối và đọc phong cách…");
      try {
        const a = await post({ mode: "studio-analyze", files: [ST.ref] });
        ST.name = a.name; ST.designMd = a.designMd; ST.tokens = a.tokens; ST.fonts = a.fonts; ST.radius = a.radius;
        ST.comps = a.components.map((c) => ({ ...c, on: true }));
        if (!ST.pages.some((p) => p.mode === "copy")) ST.pages.unshift({ title: "Dựng lại trang gốc", file: "index.html", mode: "copy", on: true });
        stQ("stDesign").value = ST.designMd;
        stRenderStyle(); stRenderComps(); stRenderPages(); stRenderPresets();
        ["stSelAll", "stSelNone", "stAddPage"].forEach((id) => (stQ(id).disabled = false));
        stMsg("stStatus", `Đã tách ${a.components.length} khối. Có thể sửa tên, mô tả, thứ tự rồi chọn trang.`);
        if (a.components.length) stToast("ok", `Đã tách ${a.components.length} khối (model ${a.usedModel || stModel()}).`);
        else stToast("warn", "Không tách được khối nào. Thử ảnh rõ hơn hoặc ảnh chụp màn hình giao diện.");
      } catch (e) { stMsg("stStatus", e.message, true); stToast("err", "Phân tích thất bại: " + e.message); }
      finally { stQ("stAnalyze").disabled = false; }
    };

    // ----- Phong cách -----
    const stRenderStyle = () => {
      stQ("stDesign").oninput = (e) => { ST.designMd = e.target.value; };
      stQ("stDesign").onchange = () => stLog("info", "Đã sửa DESIGN.md");
      const tk = stQ("stTokens"); tk.innerHTML = "";
      Object.keys(ST_TOKEN_LABELS).forEach((k) => {
        const wrap = document.createElement("label"); wrap.className = "stTok";
        const inp = document.createElement("input"); inp.type = "color"; inp.value = stHex(ST.tokens[k]) || "#888888";
        inp.oninput = () => { ST.tokens[k] = inp.value; };
        inp.onchange = () => stLog("info", `Đổi ${ST_TOKEN_LABELS[k]} thành ${inp.value}`);
        const t = document.createElement("span"); t.textContent = ST_TOKEN_LABELS[k];
        wrap.append(inp, t); tk.appendChild(wrap);
      });
      [["stFontH", "heading", "tiêu đề"], ["stFontB", "body", "nội dung"]].forEach(([id, key, label]) => {
        const sel = stQ(id); sel.innerHTML = "";
        ST_FONTS.forEach((f) => { const o = document.createElement("option"); o.value = f; o.textContent = f; if (f === ST.fonts[key]) o.selected = true; sel.appendChild(o); });
        sel.onchange = () => { ST.fonts[key] = sel.value; stToast("info", `Font ${label}: ${sel.value}.`); };
      });
    };

    // ----- Khối: ảnh cắt xem trước, bật/tắt, sửa tên và mô tả, đổi thứ tự -----
    const stUpdateBuild = () => {
      stQ("stBuild").disabled = !ST.ref || !ST.pages.some((p) => p.on);
      stQ("stCount").textContent = ST.comps.length ? `${ST.comps.filter((c) => c.on).length}/${ST.comps.length} khối` : "";
    };
    const stMove = (i, d) => {
      const j = i + d; if (j < 0 || j >= ST.comps.length) return;
      const name = ST.comps[i].name;
      [ST.comps[i], ST.comps[j]] = [ST.comps[j], ST.comps[i]];
      stLog("info", `Đổi thứ tự khối "${name}" ${d < 0 ? "lên" : "xuống"}`);
      stRenderComps();
    };
    const stRenderComps = () => {
      const box = stQ("stComps"); box.innerHTML = "";
      ST.comps.forEach((c, i) => {
        const row = document.createElement("div"); row.className = "stComp" + (c.on ? "" : " off");
        const chk = document.createElement("input"); chk.type = "checkbox"; chk.checked = c.on; chk.setAttribute("aria-label", "Giữ khối " + c.name);
        chk.onchange = () => { c.on = chk.checked; stLog("info", `${c.on ? "Giữ" : "Bỏ"} khối "${c.name}"`); stRenderComps(); };
        const th = document.createElement("div"); th.className = "stThumb";
        const { x, y, w, h } = c.box;
        th.style.backgroundImage = `url("${ST.ref.url}")`;
        th.style.backgroundSize = `${(100 / w).toFixed(2)}% ${(100 / h).toFixed(2)}%`;
        th.style.backgroundPosition = `${(1 - w > 0.001 ? (x / (1 - w)) * 100 : 0).toFixed(2)}% ${(1 - h > 0.001 ? (y / (1 - h)) * 100 : 0).toFixed(2)}%`;
        const info = document.createElement("div");
        const meta = document.createElement("div"); meta.className = "stCMeta";
        const name = document.createElement("input"); name.type = "text"; name.value = c.name; name.setAttribute("aria-label", "Tên khối");
        name.oninput = () => { c.name = name.value; };
        name.onchange = () => stLog("info", `Đổi tên khối thành "${c.name}"`);
        const tag = document.createElement("span"); tag.className = "stTag"; tag.textContent = c.type;
        meta.append(name, tag);
        const desc = document.createElement("textarea"); desc.value = c.description; desc.setAttribute("aria-label", "Mô tả khối");
        desc.oninput = () => { c.description = desc.value; };
        desc.onchange = () => stLog("info", `Đã sửa mô tả khối "${c.name}"`);
        const btns = document.createElement("div"); btns.className = "stCBtns";
        btns.append(stMkBtn("▲", () => stMove(i, -1), i === 0), stMkBtn("▼", () => stMove(i, 1), i === ST.comps.length - 1));
        info.append(meta, desc, btns);
        row.append(chk, th, info);
        box.appendChild(row);
      });
      stUpdateBuild();
    };
    stQ("stSelAll").onclick = () => { ST.comps.forEach((c) => (c.on = true)); stRenderComps(); stToast("info", `Đã chọn cả ${ST.comps.length} khối.`); };
    stQ("stSelNone").onclick = () => { ST.comps.forEach((c) => (c.on = false)); stRenderComps(); stToast("info", "Đã bỏ chọn tất cả khối."); };

    // ----- Trang cần tạo -----
    const stRenderPages = () => {
      const box = stQ("stPages"); box.innerHTML = "";
      ST.pages.forEach((p, i) => {
        const row = document.createElement("div"); row.className = "stPage";
        const chk = document.createElement("input"); chk.type = "checkbox"; chk.checked = p.on; chk.setAttribute("aria-label", "Tạo trang " + p.title);
        chk.onchange = () => { p.on = chk.checked; stLog("info", `${p.on ? "Chọn" : "Bỏ chọn"} trang "${p.title}"`); stUpdateBuild(); };
        const pt = document.createElement("div"); pt.className = "pt";
        const b = document.createElement("b"); b.textContent = p.title;
        const s = document.createElement("span"); s.textContent = `${p.file} · ${p.mode === "copy" ? "dựng lại đúng gốc" : "trang mới cùng phong cách"}`;
        pt.append(b, s);
        row.append(chk, pt);
        if (p.mode !== "copy") row.appendChild(stMkBtn("×", () => {
          const gone = ST.pages.splice(i, 1)[0];
          stToast("info", `Đã bỏ trang "${gone.title}".`);
          stRenderPages(); stRenderPresets();
        }));
        box.appendChild(row);
      });
      stUpdateBuild();
    };
    const stRenderPresets = () => {
      const box = stQ("stPresets"); box.innerHTML = "";
      ST_PRESETS.filter((t) => !ST.pages.some((p) => p.title === t)).forEach((t) => {
        const b = document.createElement("button"); b.type = "button"; b.className = "stChip"; b.textContent = "+ " + t;
        b.onclick = () => stAddPage(t);
        box.appendChild(b);
      });
    };
    const stAddPage = (title) => {
      title = String(title || "").trim();
      if (!title) return stToast("warn", "Hãy nhập tên trang trước khi thêm.");
      if (ST.pages.some((p) => p.title.toLowerCase() === title.toLowerCase())) return stToast("warn", `Đã có trang "${title}" trong danh sách.`);
      ST.pages.push({ title, file: stFileFor(title), mode: "new", on: true });
      stQ("stNewPage").value = "";
      stToast("ok", `Đã thêm trang "${title}" (${stFileFor(title)}).`);
      stRenderPages(); stRenderPresets();
    };
    stQ("stAddPage").onclick = () => stAddPage(stQ("stNewPage").value);
    stQ("stNewPage").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); stAddPage(stQ("stNewPage").value); } });

    // ----- Dựng các trang đã chọn, từng trang một -----
    const stSpec = () => ({
      designMd: ST.designMd,
      tokens: ST.tokens,
      fonts: ST.fonts,
      radius: ST.radius,
      components: ST.comps.filter((c) => c.on).map(({ id, name, type, description, box }) => ({ id, name, type, description, box })),
      pages: ST.pages.map((p) => ({ title: p.title, file: p.file })),
    });
    stQ("stBuild").onclick = async () => {
      const todo = ST.pages.filter((p) => p.on);
      if (!ST.ref) return stToast("warn", "Hãy tải ảnh mẫu trước khi dựng trang.");
      if (!todo.length) return stToast("warn", "Chưa chọn trang nào để tạo.");
      stQ("stBuild").disabled = true;
      ST.outputs = []; stRenderOutputs();
      stToast("progress", `Bắt đầu dựng ${todo.length} trang với model ${stModel()}…`);
      stLog("info", `Trang cần tạo: ${todo.map((p) => p.title).join(", ")}; khối giữ: ${ST.comps.filter((c) => c.on).length}`);
      const failed = [];
      for (let i = 0; i < todo.length; i++) {
        const p = todo[i];
        stMsg("stBuildStatus", `Đang viết trang ${i + 1}/${todo.length}: ${p.title}…`);
        stToast("progress", `Đang viết trang ${i + 1}/${todo.length}: ${p.title}…`);
        try {
          const r = await post({ mode: "studio-build", files: [ST.ref], spec: { ...stSpec(), page: { title: p.title, file: p.file, purpose: p.purpose || "", mode: p.mode } } });
          ST.outputs.push({ file: r.file, title: r.title, html: r.html, truncated: r.truncated });
          stRenderOutputs();
          stToast("ok", `Đã viết xong "${r.title}" (${r.file}).`);
          stLog("info", `Model ${r.usedModel || stModel()} tạo ${r.file}, ${(r.html.length / 1024).toFixed(1)} KB`);
          if (r.truncated) stToast("warn", `Trang ${r.file} có thể bị cắt cuối, nên kiểm tra lại.`);
        } catch (e) {
          failed.push(`${p.title}: ${e.message}`);
          stToast("err", `Lỗi khi viết "${p.title}": ${e.message}`);
        }
      }
      if (failed.length) stToast("warn", `Xong ${ST.outputs.length}/${todo.length} trang, ${failed.length} trang lỗi.`);
      else stToast("ok", `Đã tạo xong ${ST.outputs.length} trang.`);
      stQ("stBuild").disabled = false;
      stUpdateBuild();
    };

    // ----- Kết quả: xem trước, tải từng file, tải cả dự án -----
    const stRenderOutputs = () => {
      stQ("stOutSec").hidden = !ST.outputs.length;
      const box = stQ("stOuts"); box.innerHTML = "";
      ST.outputs.forEach((o) => {
        const card = document.createElement("div"); card.className = "stOut";
        const top = document.createElement("div"); top.className = "ot";
        const b = document.createElement("b"); b.textContent = o.title;
        const s = document.createElement("span"); s.textContent = o.file + (o.truncated ? " (có thể bị cắt)" : "");
        top.append(b, s);
        const btns = document.createElement("div"); btns.className = "stOutBtns";
        btns.append(
          stMkBtn("Xem trước", () => { const v = stQ("stViewer"); v.setAttribute("sandbox", "allow-scripts"); v.srcdoc = o.html; v.hidden = false; stLog("info", `Xem trước ${o.file}`); }),
          stMkBtn("Tải HTML", () => { stDownload(o.file, new Blob([o.html], { type: "text/html" })); stToast("ok", `Đã tải xuống ${o.file}`); })
        );
        card.append(top, btns);
        box.appendChild(card);
      });
    };
    const stDesignDoc = () => {
      const lines = Object.entries(ST.tokens).map(([k, v]) => `- ${ST_TOKEN_LABELS[k] || k}: \`${v}\``).join("\n");
      return `# ${ST.name}\n\n${ST.designMd}\n\n## Bảng màu\n${lines}\n\n## Font\n- Tiêu đề: ${ST.fonts.heading}\n- Nội dung: ${ST.fonts.body}\n\n## Bo góc\n${ST.radius}\n\n## Trang trong dự án\n${ST.outputs.map((o) => `- ${o.file}: ${o.title}`).join("\n")}\n`;
    };
    const stDownload = (name, blob) => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    };
    stQ("stZip").onclick = () => {
      if (!ST.outputs.length) return stToast("warn", "Chưa có trang nào để tải.");
      const name = (stSlug(ST.name) || "studio-project") + ".zip";
      const entries = [
        { name: "DESIGN.md", data: stDesignDoc() },
        { name: "design-tokens.json", data: JSON.stringify({ tokens: ST.tokens, fonts: ST.fonts, radius: ST.radius }, null, 2) },
        ...ST.outputs.map((o) => ({ name: o.file, data: o.html })),
      ];
      stDownload(name, stMakeZip(entries));
      stToast("ok", `Đã tải xuống ${name} (${entries.length} file).`);
    };

    // ----- Nhật ký: xuất ra .txt, xoá (có hỏi xác nhận) -----
    stQ("stLogExport").onclick = () => {
      if (!ST_LOG.length) return stToast("warn", "Nhật ký đang trống.");
      const txt = ST_LOG.map((e) => `${e.d}\t[${e.lv}]\t${e.msg}`).join("\n");
      stDownload("studio-nhat-ky.txt", new Blob([txt], { type: "text/plain;charset=utf-8" }));
      stToast("ok", `Đã xuất ${ST_LOG.length} dòng nhật ký.`);
    };
    stQ("stLogClear").onclick = async () => {
      if (!ST_LOG.length) return stToast("warn", "Nhật ký đang trống.");
      const yes = await Toast.ask(`Xoá ${ST_LOG.length} dòng nhật ký Studio?`, { ok: "Xoá", danger: true });
      if (!yes) return;
      ST_LOG.length = 0;
      try { localStorage.removeItem(ST_LOG_KEY); } catch {}
      stLogRender();
      stToast("info", "Đã xoá nhật ký Studio.");
    };

    // Zip không nén (store), đủ cho vài file HTML
    const stCrcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
    const stCrc32 = (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = stCrcT[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    const stMakeZip = (entries) => {
      const enc = new TextEncoder(), parts = [], central = [];
      let offset = 0;
      for (const e of entries) {
        const nameB = enc.encode(e.name), data = enc.encode(e.data), crc = stCrc32(data);
        const lh = new DataView(new ArrayBuffer(30));
        lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
        lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true);
        lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nameB.length, true); lh.setUint16(28, 0, true);
        parts.push(new Uint8Array(lh.buffer), nameB, data);
        const ch = new DataView(new ArrayBuffer(46));
        ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
        ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true);
        ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nameB.length, true);
        ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true);
        ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
        central.push(new Uint8Array(ch.buffer), nameB);
        offset += 30 + nameB.length + data.length;
      }
      const cdSize = central.reduce((s, a) => s + a.length, 0);
      const end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
      end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
      return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
    };

    // ----- Chỉ hiện khung Studio khi đang ở Giao diện Figma (imgKind = "ui") -----
    const stOn = () => mode === "image" && $("imgKind").value === "ui";
    const stSync = () => { $("shell").classList.toggle("stOn", stOn()); };
    const stBaseKind = window.__setKind;
    window.__setKind = async function (k) { await stBaseKind(k); stSync(); };
    const stBaseMode = setMode;
    setMode = function (m) { stBaseMode(m); stSync(); };
    stRenderPresets();
    stRenderStyle();
    stLogRender();
    stSync();
  }

  // Kết xuất SVG hiện tại ra ảnh, gửi kèm ảnh gốc để AI so sánh rồi vẽ lại cho khớp hơn.
  const imgSize = (f) => new Promise((ok) => { const im = new Image(); im.onload = () => ok({ refW: im.naturalWidth, refH: im.naturalHeight }); im.onerror = () => ok({}); im.src = "data:" + (f.mime || "image/jpeg") + ";base64," + f.data; });

  async function refineUi(svg, i, polish) {
    const vb = (svg.match(/viewBox\s*=\s*"([^"]+)"/i) || [])[1], p = vb ? vb.trim().split(/[\s,]+/).map(Number) : [];
    const w0 = p[2] > 0 ? p[2] : 1440, h0 = p[3] > 0 ? p[3] : 900, k = Math.min(1, 1800 / Math.max(w0, h0));
    setBusy(true); setStatus(polish ? "AI đang thiết kế lại bố cục cho đẹp… (30–90 giây)" : "AI đang so sánh với ảnh gốc và chỉnh lại… (30–90 giây)");
    try {
      const data = await new Promise((ok, no) => { const im = new Image(); im.onload = () => { const c = document.createElement("canvas"); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL("image/jpeg", 0.85).split(",")[1]); }; im.onerror = () => no(new Error("Không kết xuất được SVG")); im.src = svgUrl(svg); });
      const files = [...attach.filter((f) => f.kind === "image"), { kind: "image", name: "ban-ve-hien-tai.jpg", mime: "image/jpeg", data }];
      const d = await post({ mode: "ui", prompt: $("prompt").value.trim(), platform: $("uiPlat").value === "ref" ? "ref" : platOfSvg(svg), refine: svg, polish: !!polish, files, ...(attach.some((f) => f.kind === "image") ? await imgSize(attach.find((f) => f.kind === "image")) : {}) });
      if (d.svgs && d.svgs[0]) { imgs[i] = d.svgs[0]; renderImgs(); setStatus(polish ? "Đã làm đẹp bố cục. Bấm “Làm đẹp bố cục” thêm lần nữa nếu muốn tinh chỉnh tiếp." : "Đã chỉnh lại. Bấm “Chỉnh cho giống hơn” thêm lần nữa nếu vẫn lệch."); }
    } catch (e) { setStatus(e.message, true); }
    setBusy(false);
  }