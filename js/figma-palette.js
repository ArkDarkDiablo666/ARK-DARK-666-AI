// Bảng màu gợi ý / tự chọn cho Figma.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ---------- Bảng màu gợi ý / tự chọn (Figma) ----------
  const PALETTES = [
    { id: "none", name: "Để AI tự chọn" },
    { id: "ark", name: "Đỏ - đen hiện đại", bg: "#0b0b0c", text: "#f4f1f1", accent: "#e11d2e", second: "#2f2a2b" },
    { id: "tech", name: "Xanh dương - trắng công nghệ", bg: "#ffffff", text: "#0f172a", accent: "#2563eb", second: "#e2e8f0" },
    { id: "nature", name: "Xanh lá - be thiên nhiên", bg: "#faf6ee", text: "#1f2a22", accent: "#2f7d4f", second: "#d8cdb4" },
    { id: "pastel", name: "Pastel ấm", bg: "#fff7f2", text: "#3a2b2b", accent: "#ff8a5c", second: "#ffd9c7" },
    { id: "creative", name: "Tím - hồng sáng tạo", bg: "#120f1e", text: "#f3eefc", accent: "#a855f7", second: "#ec4899" },
    { id: "mono", name: "Đơn sắc xám", bg: "#f5f5f5", text: "#141414", accent: "#141414", second: "#9a9a9a" },
    { id: "finance", name: "Xanh ngọc - vàng tài chính", bg: "#0a1a17", text: "#eaf6f1", accent: "#d4af37", second: "#10b981" },
  ];

  let activePalette = "none";

  const palBox = $("uiPalettes"), palCustom = $("uiPalCustom");

  PALETTES.forEach((p) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pal" + (p.id === "none" ? " none" : ""); b.dataset.id = p.id;
    if (p.id === "none") b.textContent = p.name;
    else b.innerHTML = `<span class="sw">${[p.bg, p.accent, p.second].map((c) => `<i style="background:${c}"></i>`).join("")}</span><span>${p.name}</span>`;
    b.addEventListener("click", () => {
      activePalette = p.id;
      [...palBox.children].forEach((c) => c.classList.toggle("active", c === b));
      palCustom.classList.toggle("on", p.id === "custom");
      if (p.id !== "custom" && p.id !== "none") { palBg.value = p.bg; palText.value = p.text; palAccent.value = p.accent; palSecond.value = p.second; }
    });
    palBox.append(b);
  });

  const customBtn = document.createElement("button");

  customBtn.type = "button";

 customBtn.className = "pal none";

 customBtn.dataset.id = "custom";

 customBtn.textContent = "Tự chọn màu";

  customBtn.addEventListener("click", () => { activePalette = "custom"; [...palBox.children].forEach((c) => c.classList.toggle("active", c === customBtn)); palCustom.classList.add("on"); });

  palBox.append(customBtn);

  palBox.firstElementChild.classList.add("active");   // "Để AI tự chọn" mặc định

  function paletteSuffix() {
    if (activePalette === "none" || $("imgKind").value !== "ui") return "";
    const bg = $("palBg").value, text = $("palText").value, accent = $("palAccent").value, second = $("palSecond").value;
    return ` — Bảng màu bắt buộc (dùng đúng các mã màu sau cho toàn bộ thiết kế, không tự đổi): nền ${bg}, chữ ${text}, điểm nhấn ${accent}, màu phụ ${second}.`;
  }

  function styleValue() { return ($("istyle").value.trim() + paletteSuffix()).trim(); }

  async function genUiMulti() {
    const prompt = $("prompt").value.trim();
    if (!prompt && !attach.length) { setStatus("Hãy mô tả giao diện cần thiết kế.", true); return; }
    ensureTextModel();   // đang chọn model tạo ảnh/video: tự đổi sang model chat rồi chạy luôn
    const kd = $("model").selectedOptions[0] && $("model").selectedOptions[0].dataset.kind;
    if (kd && kd !== "text") { setStatus("Hãy chọn model chat (Claude, GPT...) để thiết kế giao diện, không dùng model tạo ảnh hoặc video.", true); return; }
    const devs = DEV_ORDER.filter((d) => document.querySelector('.uiDev[value="' + d + '"]').checked);
    if (!devs.length) { setStatus("Hãy chọn ít nhất một thiết bị.", true); return; }
    if ($("uiType").value === "multisite") return genSiteDesign(prompt, devs);
    const n = Math.min(8, Math.max(1, Number($("uiN").value) || 1)), site = $("uiType").value === "site", style = styleValue();
    const byDev = {}, errs = [];
    imgs = []; imgMeta = []; renderImgs(); $("imgGrid").dataset.plat = devs[0]; setBusy(true);
    const show = () => {
      const list = [], meta = [];
      devs.forEach((d) => (byDev[d] || []).forEach((s, i) => { list.push(s); meta.push({ dev: d, name: svgName(s, i) }); }));
      if ($("uiBoard").checked && list.length > 1) { list.unshift(buildBoard(byDev)); meta.unshift({ board: true }); }
      imgs = list; imgMeta = meta; renderImgs();
    };
    // Vòng lặp tiếp tục khi AI bị cắt giữa chừng (như thiết kế một thiết bị)
    const run = async (dev, extra) => {
      const want = extra.pages ? extra.pages.length : n, out = [];
      for (let round = 0; round < 10 && out.length < want; round++) {
        const d = await postR({ mode: "ui", research: researchOn(), prompt, platform: dev, style, screens: want, files: attach, have: out.length, fullPage: site, ...extra });
        if (!d.svgs.length) break;
        out.push(...d.svgs);
        if (!(d.truncated && out.length < want)) break;
      }
      return out;
    };
    try {
      const first = devs[0], rest = devs.slice(1);
      setStatus(`AI đang thiết kế ${DEVS[first].label}… (30–90 giây${rest.length ? "; xong sẽ thiết kế " + rest.map((d) => DEVS[d].label).join(" và ") + " cùng lúc" : ""})`);
      byDev[first] = await run(first, {}); show();
      if (rest.length && byDev[first].length) {
        const brief = makeBrief(byDev[first]);
        setStatus(`Đã xong ${DEVS[first].label}. Đang thiết kế ${rest.map((d) => DEVS[d].label).join(" và ")} cùng lúc… (30–90 giây)`);
        const res = await Promise.allSettled(rest.map((d) => run(d, { brief: brief.text, pages: brief.names })));
        res.forEach((r, i) => { if (r.status === "fulfilled") byDev[rest[i]] = r.value; else errs.push(`${DEVS[rest[i]].label}: ${(r.reason && r.reason.message) || "lỗi"}`); });
      }
    } catch (e) { errs.push(e.message); }
    show(); setBusy(false);
    const total = devs.reduce((a, d) => a + (byDev[d] || []).length, 0);
    setStatus(errs.length ? (total ? `Xong ${total} thiết kế nhưng có lỗi: ${errs.join("; ")}` : errs.join("; ")) : `Xong ${total} thiết kế${imgMeta[0] && imgMeta[0].board ? ", đã gộp thành 1 bảng Figma ở đầu danh sách" : ""}. Bấm “Chép sang Figma” rồi dán vào Figma (Ctrl + V).`, !!errs.length);
  }

  // Trộn 2 mã hex theo tỉ lệ (0..1) để tính màu phụ/viền từ màu nền và chữ chính, giữ nhất quán giữa mọi lượt gọi AI
  function mixHex(a, b, t) {
    const pa = parseInt((a || "#000000").replace("#", ""), 16), pb = parseInt((b || "#ffffff").replace("#", ""), 16);
    const ch = (p, s) => (p >> s) & 255;
    const rgb = [0, 1, 2].map((i) => Math.round(ch(pa, 16 - i * 8) * (1 - t) + ch(pb, 16 - i * 8) * t));
    return "#" + rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
  }

  // Bảng cỡ chữ cố định theo thiết bị, để mọi trang/màn hình dùng chung một thang chữ
  const TYPE_SCALE = {
    desktop: { h1: "48px/56px", h2: "32px/40px", h3: "22px/28px", body: "16px/24px", small: "13px/18px", button: "15px/20px" },
    tablet: { h1: "36px/44px", h2: "26px/32px", h3: "20px/26px", body: "15px/22px", small: "12px/16px", button: "14px/18px" },
    mobile: { h1: "28px/34px", h2: "22px/28px", h3: "18px/24px", body: "14px/20px", small: "12px/16px", button: "14px/18px" },
  };

  function designSystemBlock(palIn, dev, fonts, opt) {
    opt = opt || {};
    const p = normalizePalette(palIn), t = TYPE_SCALE[dev] || TYPE_SCALE.desktop, L = LAYOUT_SPEC[dev] || LAYOUT_SPEC.web, ref = opt.ref;
    const hf = fontInfo(fonts && fonts.heading), bf = fontInfo(fonts && fonts.body), dl = DEVS[dev] ? DEVS[dev].label : dev;
    const titles = (opt.titles || []).join(", ");
    const hfLines = ref
      ? `- Header và Footer: HỆ THỐNG SẼ CHÈN bản chung (lấy từ trang đầu). KHÔNG vẽ Header và Footer. Chừa trống (chỉ có nền trang) dải y từ 0 đến ${ref.headerH}, và dải cuối trang cao ${ref.footerH} (từ H-${ref.footerH} đến H). Nội dung bắt đầu ngay dưới y=${ref.headerH}, CTA-Band kết thúc đúng tại y=H-${ref.footerH}.`
      : `- Header: một thẻ <g id="Header"> cấp 1, nền ${p.headerBg}, bắt đầu y=0, rộng hết trang, cao đúng ${L.header}px; logo (chữ) bên trái, menu gồm ĐÚNG các trang: ${titles || "các trang của website"}; một nút hành động chính ở cùng bên phải${dev === "mobile" ? " (mobile: logo và icon menu, không bày cả menu)" : ""}.\n- Footer: một thẻ <g id="Footer"> cấp 1, nền ${p.footerBg}, rộng hết trang, cạnh dưới trùng đúng y=H, cao khoảng ${L.footer}px, ${L.footerCols} cột (thương hiệu và mô tả, liên kết các trang, liên hệ) và dòng bản quyền. Header và Footer này sẽ được dùng lại NGUYÊN VĂN cho mọi trang khác nên phải hoàn chỉnh.`;
    return [
      "BẢNG THIẾT KẾ BẮT BUỘC (dùng ĐÚNG, không tự đổi):",
      `Màu — chủ đạo ${p.primary}; nhấn phụ ${p.accent}; nền trang ${p.bg}; nền thẻ/khối ${p.surface}; chữ chính ${p.text}; chữ phụ ${p.muted}; viền/đường kẻ ${p.border}; nền Header ${p.headerBg}; nền Footer ${p.footerBg}; chữ trên nút chủ đạo ${p.onPrimary}. Không dùng mã hex nào ngoài danh sách này (chỉ đổi độ trong suốt bằng fill-opacity).`,
      `Font — tiêu đề (chữ từ 22px trở lên): ${hf.n}, độ đậm chỉ ${hf.w.join("/")}, mỗi ký tự rộng khoảng ${hf.wf} × font-size; nội dung (chữ nhỏ hơn 22px): ${bf.n}, độ đậm chỉ ${bf.w.join("/")}, mỗi ký tự rộng khoảng ${bf.wf} × font-size. Mọi thẻ text ghi font-family="Tên Font, Arial, sans-serif".`,
      `Cỡ chữ (font-size/line-height, px) cho thiết bị ${dl} — H1: ${t.h1}; H2: ${t.h2}; H3: ${t.h3}; nội dung: ${t.body}; chú thích: ${t.small}; chữ nút: ${t.button}.`,
      `Mỗi màn hình chỉ có đúng MỘT thẻ H1. Nút chính: nền ${p.primary}, chữ ${p.onPrimary}; nút phụ: viền ${p.border}, chữ ${p.text}. Thẻ: nền ${p.surface}, viền ${p.border}. Các section xen kẽ nền ${p.bg} và ${p.surface}.`,
      "",
      `KHUNG BỐ CỤC CHUNG (một khuôn duy nhất cho MỌI trang của website trên ${dl}, không tự đổi số):`,
      `- Trang rộng ${L.W}px. Nội dung nằm trong khung rộng ${L.container}px căn giữa (lề trái và phải ${L.margin}px), lưới ${L.cols} cột, khe ${L.gutter}px.`,
      `- Thứ tự khối cố định, mỗi khối là một thẻ <g id="..."> cấp 1: Header → ${opt.home ? `Hero (cao ${L.hero}px: H1, mô tả, nút chính, hình minh hoạ)` : `Page-Hero (cao đúng ${L.pageHero}px, căn trái theo lề: breadcrumb, H1, một dòng mô tả)`} → Section-1, Section-2... → CTA-Band → Footer.`,
      `- Section: lề trên và dưới mỗi section ${L.sectionPad}px; đầu mỗi section là H2 rồi một dòng mô tả (cách nhau 12px), cách phần nội dung bên dưới 40px; các khối con bám theo lưới cột.`,
      `- CTA-Band: rộng hết trang, cao đúng ${L.cta}px, nền ${p.primary}, một H2 và một nút, bố cục GIỐNG HỆT ở mọi trang, nằm ngay trên Footer.`,
      `- Thẻ: bo ${L.card}px, padding ${L.cardPad}px, khoảng cách giữa các thẻ ${L.gutter}px. Nút: cao ${L.btn}px, bo ${L.btnR}px, padding ngang ${L.btnPx}px. Ô nhập: cao ${L.input}px, bo ${L.btnR}px.`,
      hfLines,
    ].join("\n");
  }

  // Thiết kế trọn bộ website: nhận dạng loại web, cho chọn trang, rồi thiết kế TỪNG trang (mỗi trang một lượt AI)
  async function genSiteDesign(prompt, devs) {
    const errs = [];
    setBusy(true); imgs = []; imgMeta = []; renderImgs(); $("imgGrid").dataset.plat = devs[0];
    try {
      setStatus("AI đang nhận dạng website và đề xuất các trang…");
      const plan = await postR({ mode: "site-plan", research: researchOn(), prompt, stack: "", files: attach });
      setBusy(false);
      const choice = await pickPages(plan);
      if (!choice || !choice.pages.length) { setStatus("Đã huỷ, chưa thiết kế trang nào."); return; }
      setBusy(true);
      const pal = normalizePalette(choice.palette || plan.palette), fonts = choice.fonts || { heading: "Inter", body: "Inter" }, refs = {}, warns = [];
      const styleDesc = choice.style || plan.style || "";
      const pages = choice.pages, siteMap = pages.map((p) => p.title).join(", ");
      const wantBoard = $("uiBoard").checked && (pages.length > 1 || devs.length > 1);
      // Mỗi thiết bị giữ MỘT mảng có độ dài = số trang, svg của trang i nằm đúng ô thứ i.
      // Nhờ vậy nếu 1 trang bị lỗi ở 1 thiết bị, các trang còn lại không bị xô lệch hàng khi ghép bảng Figma
      // (tránh tình trạng trang này dán đè lên trang khác do lệch vị trí).
      const byDev = {}; devs.forEach((d) => { byDev[d] = new Array(pages.length).fill(null); });
      for (let i = 0; i < pages.length; i++) {
        const pg = pages[i];
        for (const dev of devs) {
          setStatus(`Thiết kế "${pg.title}" (${i + 1}/${pages.length}) · ${DEVS[dev].label}…`);
          try {
            const d = await postR({
              mode: "ui", research: researchOn(), prompt: `${prompt.slice(0, 1500)}\nWebsite gồm các trang: ${siteMap}.\nTrang cần thiết kế lúc này: ${pg.title}. Mục đích: ${pg.purpose}.` +
                (pg.h1 ? ` Tiêu đề H1 gợi ý: ${pg.h1}.` : "") + `\n\n${designSystemBlock(pal, dev, fonts, { home: i === 0, ref: refs[dev], titles: pages.map((x) => x.title) })}`,
              platform: dev, style: styleDesc, screens: 1, files: attach, have: 0, fullPage: true, pages: [pg.title],
            });
            if (d.svgs && d.svgs[0]) {
              let sv = applyFonts(figmaSafe(d.svgs[0]), fonts);   // làm sạch cho Figma và ép đúng font đã chọn
              if (i === 0) { refs[dev] = captureHF(sv); if (!refs[dev]) warns.push(`${DEVS[dev].label}: không tách được Header/Footer của trang đầu để dùng chung, các trang sau tự vẽ riêng`); }
              else if (refs[dev]) sv = injectHF(sv, refs[dev]);   // Header/Footer giống hệt trang đầu
              byDev[dev][i] = sv;
            }
            else errs.push(`${pg.title} · ${DEVS[dev].label}: AI không trả về thiết kế`);
          } catch (e) { errs.push(`${pg.title} · ${DEVS[dev].label}: ${(e && e.message) || "lỗi"}`); }
        }
        // Hiện ngay sau mỗi trang để bạn xem trước, không đợi cả bộ (bản chưa gộp, mỗi ô 1 thẻ riêng)
        const list = [], meta = [];
        devs.forEach((d) => byDev[d].forEach((svg, r) => { if (!svg) return; list.push(svg); meta.push({ dev: d, name: pages[r].title }); }));
        imgs = list; imgMeta = meta; renderImgs();
      }
      const total = devs.reduce((a, d) => a + byDev[d].filter(Boolean).length, 0);
      if (wantBoard && total > 0) {
        const board = buildBoard(byDev, pages.map((p) => p.title));
        const list = [board], meta = [{ board: true }];
        devs.forEach((d) => byDev[d].forEach((svg, r) => { if (!svg) return; list.push(svg); meta.push({ dev: d, name: pages[r].title }); }));
        imgs = list; imgMeta = meta; renderImgs();
      }
      setStatus(errs.length ? `Xong ${total} thiết kế, có lỗi: ${errs.join("; ")}` : `Xong ${total} thiết kế cho ${pages.length} trang${wantBoard ? ", đã gộp thành 1 bảng Figma ở đầu danh sách" : ""}. Bấm Chép sang Figma rồi dán vào Figma (Ctrl + V).${warns.length ? " Lưu ý: " + warns.join("; ") + "." : ""}`, !!errs.length);
    } catch (e) {
      setStatus((e && e.message) || "Lỗi thiết kế website", true);
    } finally {
      setBusy(false);
    }
  }

  async function genUi() {
    if ($("uiPlat").value !== "ref") return genUiMulti();
    const prompt = $("prompt").value.trim();
    if (!prompt && !attach.length) { setStatus("Hãy mô tả giao diện cần thiết kế.", true); return; }
    ensureTextModel();
    const k = $("model").selectedOptions[0] && $("model").selectedOptions[0].dataset.kind;
    if (k && k !== "text") { setStatus("Hãy chọn model chat (Claude, GPT...) để thiết kế giao diện, không dùng model tạo ảnh hoặc video.", true); return; }
    const plat = $("uiPlat").value, gridPlat = plat === "ref" ? "web" : plat, n = Math.min(8, Math.max(1, Number($("uiN").value) || 1));
    imgs = []; renderImgs(); $("imgGrid").dataset.plat = gridPlat; setBusy(true);
    let err = "", more = false;
    try {
      for (let round = 0; round < 10 && imgs.length < n; round++) {
        setStatus(round ? `AI đang thiết kế tiếp… (${imgs.length}/${n} màn hình)` : "AI đang thiết kế giao diện… (có thể mất 30–90 giây)");
        const d = await postR({ mode: "ui", research: researchOn(), prompt, platform: plat, style: styleValue(), screens: n, files: attach, have: imgs.length, ...(plat === "ref" && attach.some((f) => f.kind === "image") ? await imgSize(attach.find((f) => f.kind === "image")) : {}) });
        if (!d.svgs.length) break;
        imgs.push(...d.svgs); renderImgs();
        more = !!d.truncated && imgs.length < n;
        if (!more) break;
      }
    } catch (e) { err = e.message; }
    setBusy(false);
    setStatus(err ? (imgs.length ? `Dừng sau ${imgs.length} màn hình: ${err}` : err) : more ? `Đã thiết kế ${imgs.length}/${n} màn hình, có thể còn thiếu. Gõ lại yêu cầu cho phần còn lại.` : `Xong ${imgs.length} màn hình. Bấm “Sao chép cho Figma” rồi dán vào Figma (Ctrl + V).`, !!(err || more));
  }

  window.__applyKind(false);

  ["chat", "image", "video", "code"].forEach((t) => fetchModels(t, false).catch(() => {}));   // tải sẵn danh sách model của mọi tab

  try { localStorage.removeItem("ptv_code"); } catch (e) {}   // xoá mã truy cập cũ đã lưu

  // BUG FIX: runSiteFlow() dùng setBusy/setStatus/post/$/attach/files/mergeFiles/renderFiles/showCode,
  // là các biến/hàm chỉ tồn tại TRONG IIFE này. Hàm phải được định nghĩa ở đây (trước khi đóng IIFE),
  // không được để ở scope toàn cục bên ngoài như bản gốc, nếu không sẽ lỗi "setBusy is not defined"
  // ngay khi người dùng gõ yêu cầu khớp SITE_RE (vd "tạo một website bán hàng").
  // Khớp từ khoá chưa đủ: nhờ AI đọc yêu cầu để biết có thật sự là "tạo website mới" không. AI lỗi/quá chậm thì dùng looksLikeCode làm dự phòng.
  async function wantsNewSite(prompt) {
    try {
      setStatus("Đang đọc yêu cầu để xác định tác vụ…");
      const d = await Promise.race([post({ mode: "site-intent", prompt, hasFiles: files.length > 0, names: attach.map((a) => a.name) }), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 10000))]);
      setStatus("");
      if (d && d.intent === "new") return true;
      if (d && d.intent === "other") return false;
    } catch {}
    setStatus("");
    return !looksLikeCode(prompt);
  }

  async function runSiteFlow(prompt) {
    setBusy(true); setStatus("AI đang nhận dạng website và đề xuất các trang…");
    let plan;
    try { plan = await postR({ mode: "site-plan", research: researchOn(), prompt, stack: $("stack").value.trim(), files: attach }); }
    catch (e) { setBusy(false); setStatus((e && e.message) || "Lỗi tạo kế hoạch", true); return; }
    setBusy(false); setStatus("");

    const choice = await pickPages(plan);
    if (!choice || !choice.pages.length) { setStatus("Đã huỷ, chưa tạo trang nào."); return; }

    const chosen = choice.pages;
    const site = { name: plan.name, style: choice.style || plan.style, palette: choice.palette || plan.palette, font: (choice.fonts && choice.fonts.body) || plan.font, pages: chosen, cssFramework: choice.cssFramework || "tailwind" };
    setBusy(true);
    let out = [];
    const add = (list) => { out = mergeFiles(out, list || [], []); files = out; renderFiles(); showCode(); };
    try {
      setStatus("Đang viết CSS và JS dùng chung…");
      const sh = await post({ mode: "site-build", step: "shared", prompt, site, baseUrl: choice.baseUrl, files: attach });
      add(sh.files);
      for (let i = 0; i < chosen.length; i++) {
        setStatus(`Đang viết trang ${i + 1}/${chosen.length}: ${chosen[i].title}…`);
        const r = await post({ mode: "site-build", step: "page", site, page: chosen[i], shared: out, baseUrl: choice.baseUrl, prompt, files: attach });
        add(r.files);
      }
      if (choice.seo) {
        setStatus("Đang tạo robots.txt và sitemap.xml…");
        const sg = await post({ mode: "site-build", step: "seo", site, baseUrl: choice.baseUrl, prompt, files: attach });
        add(sg.files);
      }
      setStatus(`Xong ${out.length} file cho ${chosen.length} trang.`);
    } catch (e) {
      setStatus(`Dừng giữa chừng: ${(e && e.message) || e}. Các file đã xong vẫn được giữ lại.`, true);
    } finally {
      setBusy(false);
    }
  }


// ---------- Tham khảo web trước khi thiết kế (agent nghiên cứu ở server) ----------
// Bật bằng ô "Tham khảo web" ở mục Bảng màu. Server tìm site cùng chủ đề, tóm tắt xu hướng rồi đưa vào prompt thiết kế.
function researchOn() { const c = $("uiResearch"); return !!(c && c.checked); }

async function postR(body) {
  const d = await post(body);
  if (d && d.research) noteResearch(d.research);
  return d;
}

function noteResearch(r) {
  const box = $("uiResearchNote"); if (!box) return;
  box.textContent = "";
  if (!r.used) { box.textContent = r.note || "Chưa tham khảo được web lần này, AI thiết kế theo yêu cầu của bạn."; return; }
  box.append("Đã tham khảo xu hướng từ: ");
  (r.sources || []).slice(0, 5).forEach((s, i) => {
    if (i) box.append(", ");
    const a = document.createElement("a");
    a.textContent = s.title; a.href = s.url; a.target = "_blank"; a.rel = "noopener noreferrer";
    box.appendChild(a);
  });
}
