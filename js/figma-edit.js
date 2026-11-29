// Bấm chọn & sửa từng thành phần, thiết kế nhiều thiết bị.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ---------- Bấm chọn & sửa từng thành phần (giống Stitch): mở bản SVG thật trong DOM, bấm vào BẤT KỲ chữ, ô, nút,
  // icon hay khối nào (kể cả chưa có tên lớp) rồi gõ yêu cầu riêng cho đúng phần tử đó.
  // Cách định vị: đánh dấu trực tiếp phần tử vừa bấm bằng thuộc tính tạm data-ark-pick="1" trong chính mã SVG gửi lên,
  // nên không phụ thuộc phần tử đó có id hay không — chọn được cả một dòng chữ rời hay một ô/rect nhỏ trong bảng.
  const ES_PICK_ATTR = "data-ark-pick";

  const esLabel = (el) => {
    if (el.id) return el.id;
    const t = el.tagName.toLowerCase();
    const txt = el.tagName === "text" ? (el.textContent || "").trim().slice(0, 28) : "";
    return txt ? `${t} “${txt}”` : t;
  };

  async function editLayer(markedSvg, i, label) {
    setBusy(true); setStatus(`AI đang chỉnh riêng phần "${label.instr}"… (15–40 giây)`);
    try {
      const d = await post({ mode: "ui", prompt: label.instr, platform: platOfSvg(markedSvg), refine: markedSvg, editTarget: label.name, files: attach.filter((f) => f.kind === "image") });
      if (d.svgs && d.svgs[0]) { imgs[i] = d.svgs[0].replace(new RegExp(`\\s*${ES_PICK_ATTR}="1"`, "g"), ""); renderImgs(); setStatus(`Đã sửa phần "${label.name}". Bấm "Bấm chọn & sửa" để chỉnh tiếp phần khác.`); }
      else setStatus("AI không trả về thiết kế hợp lệ, hãy thử lại.", true);
    } catch (e) { setStatus(e.message, true); }
    setBusy(false);
  }

  function editStage(svg, i) {
    document.getElementById("editStage")?.remove();
    const overlay = document.createElement("div"); overlay.id = "editStage";
    overlay.innerHTML = `<div class="esTop"><span class="esHint">Bấm vào một chữ, ô, nút, icon hoặc khối bất kỳ để yêu cầu AI chỉnh riêng phần đó.</span><div class="esZoom"><button type="button" class="esZoomOut" title="Thu nhỏ (−)">−</button><span class="esZoomPct">100%</span><button type="button" class="esZoomIn" title="Phóng to (+)">+</button><button type="button" class="esZoomReset" title="Về 100%">⟲</button></div><button type="button" class="ghost esClose">Đóng (Esc)</button></div><div class="esWrap"><div class="esHi"></div></div>`;
    const wrap = overlay.querySelector(".esWrap"), hi = overlay.querySelector(".esHi");
    let svgEl;
    try { svgEl = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement; if (svgEl.nodeName !== "svg") throw 0; }
    catch { Toast.notify("Không đọc được bản SVG này để chỉnh từng phần.", "err"); return; }
    svgEl.removeAttribute("width"); svgEl.removeAttribute("height");
    svgEl.style.cssText = "max-width:90vw;max-height:78vh;width:auto;height:auto;cursor:crosshair";
    wrap.insertBefore(svgEl, hi);
    // Phóng to / thu nhỏ: để chọn trúng các thành phần nhỏ (chữ phụ, icon trong bảng) dễ hơn trên bố cục dày đặc.
    let zoom = 1;
    const pctEl = overlay.querySelector(".esZoomPct");
    const setZoom = (z) => {
      zoom = Math.max(0.5, Math.min(4, z));
      svgEl.style.transform = zoom === 1 ? "" : `scale(${zoom})`;
      pctEl.textContent = Math.round(zoom * 100) + "%";
      hi.style.display = "none";   // toạ độ khung highlight cũ không còn đúng sau khi đổi tỉ lệ
    };
    overlay.querySelector(".esZoomIn").onclick = () => setZoom(zoom + (zoom < 1 ? 0.1 : 0.25));
    overlay.querySelector(".esZoomOut").onclick = () => setZoom(zoom - (zoom <= 1 ? 0.1 : 0.25));
    overlay.querySelector(".esZoomReset").onclick = () => setZoom(1);
    overlay.addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); setZoom(zoom + (e.deltaY < 0 ? 0.1 : -0.1)); }, { passive: false });
    // Phần tử có thể bấm chọn: bất kỳ hình/đoạn chữ nào thật sự vẽ được (không phải khối chứa <g> rỗng ý nghĩa, dù vẫn cho bấm g nếu bấm trúng viền của g đó mà không trúng con nào).
    const PICKABLE = new Set(["text", "tspan", "rect", "circle", "ellipse", "line", "polygon", "polyline", "path", "g"]);
    const findTarget = (el) => { let n = el; while (n && n !== svgEl) { if (PICKABLE.has(n.tagName)) return n; n = n.parentElement; } return null; };
    const place = (el) => { const r = el.getBoundingClientRect(), wr = wrap.getBoundingClientRect(); hi.style.left = (r.left - wr.left + wrap.scrollLeft) + "px"; hi.style.top = (r.top - wr.top + wrap.scrollTop) + "px"; hi.style.width = r.width + "px"; hi.style.height = r.height + "px"; hi.style.display = "block"; };
    svgEl.addEventListener("mousemove", (e) => { const t = findTarget(e.target); if (t) place(t); else hi.style.display = "none"; });
    svgEl.addEventListener("mouseleave", () => hi.style.display = "none");
    svgEl.addEventListener("click", (e) => {
      const t = findTarget(e.target);
      if (!t) { Toast.notify("Bấm vào đúng một chữ, hình hoặc khối của thiết kế.", "info"); return; }
      openPop(t, e.clientX, e.clientY);
    });
    function openPop(target, cx, cy) {
      overlay.querySelector(".esPop")?.remove();
      const name = esLabel(target);
      const pop = document.createElement("div"); pop.className = "esPop";
      pop.style.left = Math.max(8, Math.min(cx, window.innerWidth - 296)) + "px";
      pop.style.top = Math.max(8, Math.min(cy, window.innerHeight - 180)) + "px";
      pop.innerHTML = `<div class="esPopTitle">Sửa: <b>${escH(name)}</b></div><textarea class="esPopInput" placeholder="Ví dụ: đổi màu nút thành xanh lá, chữ to và đậm hơn…"></textarea><div class="esPopBtns"><button type="button" class="ghost esCancel">Huỷ</button><button type="button" class="primary esSend">Gửi cho AI</button></div>`;
      overlay.appendChild(pop);
      const ta = pop.querySelector(".esPopInput"); ta.focus();
      pop.querySelector(".esCancel").onclick = () => pop.remove();
      const send = async () => {
        const instr = ta.value.trim(); if (!instr) return;
        target.setAttribute(ES_PICK_ATTR, "1");
        const markedSvg = new XMLSerializer().serializeToString(svgEl);
        target.removeAttribute(ES_PICK_ATTR);
        pop.remove(); close();
        await editLayer(markedSvg, i, { name, instr });
      };
      pop.querySelector(".esSend").onclick = send;
      ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send(); });
    }
    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    overlay.querySelector(".esClose").addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    document.body.appendChild(overlay);
  }

  // ---------- Thiết kế nhiều thiết bị cùng lúc, gộp thành một bảng Figma ----------
  const DEVS = { web: { label: "Desktop", w: 1440 }, tablet: { label: "Tablet", w: 820 }, mobile: { label: "Mobile", w: 390 } };

  const DEV_ORDER = ["web", "tablet", "mobile"];

  const svgDims = (svg) => { const vb = (svg.match(/viewBox\s*=\s*"([^"]+)"/i) || [])[1], p = vb ? vb.trim().split(/[\s,]+/).map(Number) : []; return { w: p[2] > 0 ? p[2] : 1440, h: p[3] > 0 ? p[3] : 900 }; };

  const platOfSvg = (svg) => { const w = svgDims(svg).w; return w >= 1000 ? "web" : w >= 700 ? "tablet" : "mobile"; };

  const svgName = (svg, k) => { const id = (svg.match(/<svg\b[^>]*?\bid\s*=\s*"([^"]+)"/i) || [])[1]; return id ? id.replace(/[-_]+/g, " ").trim() : "Màn hình " + (k + 1); };

  const slugOf = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "Trang";

  const xmlEsc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // Id gradient/clip... của mỗi thiết kế được thêm tiền tố riêng để không trùng khi gộp chung một bảng
  function prefixIds(inner, pre) {
    const ref = new Set([...inner.matchAll(/url\(\s*#([^)\s]+)\s*\)/g)].map((m) => m[1]).concat([...inner.matchAll(/href\s*=\s*"#([^"]+)"/g)].map((m) => m[1])));
    ref.forEach((id) => {
      const e = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      inner = inner.replace(new RegExp('id="' + e + '"', "g"), 'id="' + pre + id + '"').replace(new RegExp("url\\(\\s*#" + e + "\\s*\\)", "g"), "url(#" + pre + id + ")").replace(new RegExp('href="#' + e + '"', "g"), 'href="#' + pre + id + '"');
    });
    return inner;
  }

  // Hàng = trang, cột = thiết bị: desktop | tablet | mobile cạnh nhau, có nhãn tên trang và thiết bị
  // rowLabels (tuỳ chọn): tên hiển thị cho từng hàng theo chỉ số trang, dùng khi ghép nhiều TRANG (không chỉ nhiều màn hình)
  // thay vì lấy tên từ id svg — để nhãn luôn đúng tên trang kể cả khi 1 vài ô bị lỗi hoặc thiếu.
  function buildBoard(byDev, rowLabels) {
    const devs = DEV_ORDER.filter((d) => byDev[d] && byDev[d].some((s) => s)), GAP = 200, LAB = 90, PAD = 160;
    const rows = Math.max(...devs.map((d) => byDev[d].length)), colW = {}, rowH = [];
    devs.forEach((d) => { colW[d] = 0; byDev[d].forEach((s, r) => { if (!s) return; const { w, h } = svgDims(s); colW[d] = Math.max(colW[d], w); rowH[r] = Math.max(rowH[r] || 0, h); }); });
    for (let r = 0; r < rows; r++) if (!rowH[r]) rowH[r] = 1; // hàng không có ô nào hợp lệ (mọi thiết bị đều lỗi): vẫn chừa chỗ, không dồn hàng kế lên
    let x = PAD; const xs = {}; devs.forEach((d) => { xs[d] = x; x += colW[d] + GAP; });
    const W = x - GAP + PAD; let y = PAD; const ys = []; for (let r = 0; r < rows; r++) { ys[r] = y; y += LAB + rowH[r] + GAP; }
    const H = y - GAP + PAD, parts = [`<rect id="Canvas" x="0" y="0" width="${W}" height="${H}" fill="#F1F5F9"/>`]; let k = 0;
    // Viền khung + nền trắng riêng cho MỖI ô, để các trang/màn hình luôn tách bạch rõ ràng, không thể trông như dính nhau dù AI vẽ tràn nhẹ ra ngoài viewBox
    devs.forEach((d) => byDev[d].forEach((svg, r) => {
      if (!svg) return;
      const { w, h } = svgDims(svg), label = (rowLabels && rowLabels[r]) || svgName(svg, r), inner = svg.replace(/^[\s\S]*?<svg\b[^>]*>/i, "").replace(/<\/svg>\s*$/i, "");
      parts.push(`<text id="Nhan-${DEVS[d].label}-${r + 1}" x="${xs[d]}" y="${ys[r] + 44}" font-family="Inter, Arial, sans-serif" font-size="32" font-weight="600" fill="#475569">${xmlEsc(label + " · " + DEVS[d].label)}</text>`);
      parts.push(`<clipPath id="clip-${DEVS[d].label}-${r + 1}"><rect x="${xs[d] - 2}" y="${ys[r] + LAB - 2}" width="${w + 4}" height="${h + 4}"/></clipPath>`);
      parts.push(`<rect id="Khung-${DEVS[d].label}-${r + 1}" x="${xs[d] - 2}" y="${ys[r] + LAB - 2}" width="${w + 4}" height="${h + 4}" fill="#ffffff" stroke="#CBD5E1" stroke-width="2"/>`);
      parts.push(`<g id="${DEVS[d].label}-${r + 1}-${slugOf(label)}" transform="translate(${xs[d]} ${ys[r] + LAB})" clip-path="url(#clip-${DEVS[d].label}-${r + 1})">${prefixIds(inner, "b" + k++ + "-")}</g>`);
    }));
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`;
  }

  // Tóm tắt bản thiết kế đầu (màu, chữ tiêu biểu, tên trang) để các thiết bị sau giữ cùng nhận diện
  function makeBrief(svgs) {
    const cnt = {};
    svgs.forEach((s) => (s.match(/(?:fill|stroke|stop-color)\s*=\s*"#[0-9a-fA-F]{3,8}"/g) || []).forEach((m) => { const c = m.match(/#[0-9a-fA-F]{3,8}/)[0].toUpperCase(); cnt[c] = (cnt[c] || 0) + 1; }));
    const colors = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 10).map((e) => e[0]);
    const texts = [...svgs[0].matchAll(/<text\b[^>]*>([^<]{2,60})<\/text>/g)].map((m) => m[1].trim()).filter(Boolean).slice(0, 16);
    const tkAttr = (svgs[0].match(/data-ark-tokens='([^']*)'/) || [])[1];
    const tokLine = tkAttr ? `\nBộ token dùng chung (JSON): ${tkAttr.replace(/&#39;/g, "'")}.` : "";
    return { names: svgs.map((s, k) => svgName(s, k)), text: `Bảng màu đã dùng (hex, nhiều đến ít): ${colors.join(", ")}.\nChữ tiêu biểu của bản gốc (giữ tên thương hiệu, giọng văn, số liệu): ${texts.join(" | ")}${tokLine}` };
  }

  function syncUiOpts() { const multi = $("uiPlat").value !== "ref"; ["uiDevsBox", "uiTypeBox", "uiBoardBox"].forEach((id) => { $(id).hidden = !multi; }); }

  $("uiPlat").addEventListener("change", syncUiOpts);
