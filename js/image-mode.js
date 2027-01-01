// Tab ẢNH: nhiều ảnh mỗi lần.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Ảnh (nhiều ảnh mỗi lần, số lượng theo mô tả) -----
  let imgs = [], imgMeta = [];   // imgMeta: thiết bị và tên trang của từng thiết kế (cùng thứ tự với imgs)

  const svgUrl = (v) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(v);

  const mkBtn = (t, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "ghost"; b.textContent = t; b.addEventListener("click", fn); return b; };

  function toPng(svg, i) {
    const vb = (svg.match(/viewBox\s*=\s*"([^"]+)"/i) || [])[1], p = vb ? vb.trim().split(/[\s,]+/).map(Number) : [];
    const w0 = p[2] > 0 ? p[2] : 1024, h0 = p[3] > 0 ? p[3] : 1024, k = 2048 / Math.max(w0, h0);
    const im = new Image();
    im.onload = () => {
      const c = document.createElement("canvas"); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      c.toBlob((b) => saveBlob(b, `anh-${i + 1}.png`), "image/png");
    };
    im.src = svgUrl(svg);
  }

  const isRaster = (v) => /^(data:image\/|https?:\/\/)/i.test(v);   // ảnh thật từ model tạo ảnh (khác SVG do model chat vẽ)

  async function dlRaster(src, i) {
    try {
      const b = await (await fetch(src)).blob();
      saveBlob(b, `anh-${i + 1}.${(b.type.split("/")[1] || "png").replace("jpeg", "jpg")}`);
    } catch { window.open(src, "_blank"); }                       // URL ngoài bị chặn CORS thì mở tab mới để lưu
  }

  const SVGI = (d) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  const ICON = {"copy": "<rect x='9' y='9' width='11' height='11' rx='2'/><path d='M5 15V6a2 2 0 0 1 2-2h8'/>", "dl": "<path d='M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14'/>", "fig": "<path d='M8 3h4v6H8a3 3 0 0 1 0-6zM12 3h4a3 3 0 0 1 0 6h-4zM8 9h4v6H8a3 3 0 0 1 0-6zM8 15h4v3a3 3 0 1 1-4-2.8M12 9h1a3 3 0 1 1 0 6h-1z'/>", "ext": "<path d='M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'/>", "img": "<rect x='4' y='5' width='16' height='14' rx='2'/><circle cx='9' cy='10' r='1.5'/><path d='M5 17l5-4 3 3 3-2 3 3'/>", "wand": "<path d='M5 19 17 7M15 5l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM6 5l.6 1.4L8 7l-1.4.6L6 9l-.6-1.4L4 7l1.4-.6z'/>", "cmp": "<path d='M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6'/>", "pick": "<path d='M5 3l5.5 15 2-6 6-2z'/><path d='M13.5 13.5 20 20'/>"};

  const mkBtnI = (icon, t, fn, cls) => { const b = document.createElement("button"); b.type = "button"; b.className = cls || "ghost"; b.innerHTML = SVGI(ICON[icon]) + `<span class="lbl"></span>`; b.querySelector(".lbl").textContent = t; b.addEventListener("click", fn); return b; };

  function zoomImg(src, w) {
    const z = document.createElement("div"); z.id = "zoomBox"; if (w) z.style.setProperty("--zw", Math.min(w, 2400) + "px");
    const im = new Image(); im.src = src; const x = document.createElement("button"); x.className = "zx"; x.textContent = "Đóng (Esc)";
    const close = () => { z.remove(); document.removeEventListener("keydown", esc); }, esc = (e) => { if (e.key === "Escape") close(); };
    z.addEventListener("click", close); document.addEventListener("keydown", esc); z.append(im, x); document.body.appendChild(z);
  }

  async function saveImageToLibrary87(source,i,button){if(button.disabled)return;button.disabled=true;let progress;try{const suite=window.ARKUserSuiteV80;if(!suite?.saveLocal||!window.ARKUserTabPolicyV2?.tabs?.library)throw Error('Thư viện chưa được bật.');const owner=suite.account();progress=window.ARKUIV71.notify('Đang lưu ảnh vào thư viện…','run',0);let blob;if(isRaster(source)){const res=await fetch(source,{credentials:'omit',signal:AbortSignal.timeout(30000)});if(!res.ok)throw Error('Không đọc được dữ liệu ảnh.');if(Number(res.headers.get('content-length'))>16*1024*1024)throw Error('Ảnh vượt 16 MiB.');blob=await res.blob();if(!/^image\/(png|jpeg|webp|gif|avif)$/i.test(blob.type))throw Error('Dữ liệu trả về không phải ảnh raster được hỗ trợ.');}else blob=new Blob([source],{type:'image/svg+xml'});if(suite.account()!==owner)throw Error('Tài khoản đã thay đổi.');const ext=(blob.type.split('/')[1]||'png').replace('jpeg','jpg').replace('svg+xml','svg');const result=await suite.saveLocal('ARK-anh-'+(i+1)+'.'+ext,blob);progress.finish(result,'ok');}catch(e){if(progress)progress.finish(String(e.message||e),'err');else window.ARKUIV71?.notify(String(e.message||e),'err');}finally{button.disabled=false;}}
  function renderImgs() {
    const g = $("imgGrid"); g.textContent = "";
    imgs.forEach((svg, i) => {
      const card = document.createElement("figure"); card.className = "imgcard";
      const im = new Image(); im.alt = `Ảnh ${i + 1}`;
      const bar = document.createElement("div"); bar.className = "imgbar";
      if (isRaster(svg)) { im.src = svg; card.classList.add("sq"); bar.append(mkBtnI("dl", "Tải ảnh", () => dlRaster(svg, i), "primary")); }
      else {
        const vb = (svg.match(/viewBox\s*=\s*"([^"]+)"/i) || [])[1], p = vb ? vb.trim().split(/[\s,]+/).map(Number) : [];
        const r = p[2] > 0 && p[3] > 0 ? p[2] / p[3] : 1;
        card.classList.add(r >= 1.25 ? "wide" : r <= 0.8 ? "tall" : "sq");
        im.src = svgUrl(svg); im.title = "Bấm để phóng to"; im.addEventListener("click", () => zoomImg(svgUrl(svg), p[2]));
        const open = document.createElement("a"); open.className = "ghost"; open.href = "https://www.figma.com/files"; open.target = "_blank"; open.rel = "noopener"; open.innerHTML = SVGI(ICON.ext) + "<span class=\"lbl\">Mở Figma</span>";
        bar.append(open, mkBtnI("dl", "Tải SVG", () => saveBlob(new Blob([svg], { type: "image/svg+xml" }), `anh-${i + 1}.svg`)), mkBtnI("img", "Tải PNG", () => toPng(svg, i)));
        if ($("imgKind").value === "ui") {
          if (!(imgMeta.length === imgs.length && imgMeta[i] && imgMeta[i].board)) bar.append(mkBtnI("pick", "Bấm chọn & sửa", () => editStage(svg, i)));
          if (attach.some((f) => f.kind === "image")) bar.append(mkBtnI("cmp", "Chỉnh cho giống hơn", () => refineUi(svg, i)));
          if (!(imgMeta.length === imgs.length && imgMeta[i] && imgMeta[i].board)) bar.append(mkBtnI("wand", "Làm đẹp bố cục", () => refineUi(svg, i, true)));
        }
        bar.append(mkBtnI("fig", "Chép sang Figma", () => copyFigma(svg), "primary"));
      }
      const lib=mkBtn('Lưu thư viện',()=>saveImageToLibrary87(svg,i,lib));bar.append(lib);
      const meta = imgMeta.length === imgs.length ? imgMeta[i] : null; if (meta && meta.board) card.classList.add("board");
      const info = document.createElement("span"); info.className = "time push"; info.textContent = meta ? (meta.board ? "Bảng Figma · tất cả thiết bị" : `${DEVS[meta.dev].label} · ${meta.name}`) : `Ảnh ${i + 1}/${imgs.length}`; bar.append(info);
      card.append(im, bar); g.appendChild(card);
    });
    $("imgEmpty").hidden = imgs.length > 0; $("imgBtns").hidden = !imgs.length; $("imgCount").textContent = `${imgs.length} ảnh`;
        $("dlAll").hidden = !imgs.some((v) => !isRaster(v));
  }

  async function genImage() {
    if (useGemini($("model"))) Toast.notify("Đã tự chuyển sang " + $("model").value + " cho phù hợp chế độ này.", "info");
    if ($("imgKind").value === "ui") return genUi();
    const prompt = $("prompt").value.trim();
    if (!prompt && !attach.length) { setStatus("Hãy nhập mô tả ảnh.", true); return; }
    const size = normAspect($("isize").value);
    if (!size) { setStatus("Tỉ lệ chưa hợp lệ. Ví dụ: 1:1, 16:9, 1080x1350.", true); return; }
    imgs = []; renderImgs(); setBusy(true);
    let err = "", more = false;
    try {
      for (let round = 0; round < 8; round++) {
        const raster = $("model").selectedOptions[0]?.dataset.kind === "image";
        setStatus(raster ? "Đang tạo ảnh… (có thể mất 20–60 giây)" : round ? `AI đang vẽ tiếp… (${imgs.length} ảnh xong)` : "AI đang vẽ ảnh…");
        const d = await post({ mode: "image", svg: $("imgSvg").checked, prompt, style: styleValue(), size, files: attach, have: imgs.length, res: Number($("ires").value) || 0 });
        if (Array.isArray(d.images) && d.images.length > 0) { imgs.push(...d.images); renderImgs(); more = false; break; }
        imgs.push(...d.svgs); renderImgs();
        more = !!d.truncated && d.svgs.length > 0;
        if (!more) break;
      }
    } catch (e) { err = e.message; }
    setBusy(false);
    setStatus(err ? (imgs.length ? `Dừng sau ${imgs.length} ảnh: ${err}` : err) : more ? `Đã vẽ ${imgs.length} ảnh, có thể còn thiếu. Gõ "vẽ tiếp" hoặc chia nhỏ yêu cầu.` : `Đã hoàn tất. Xong ${imgs.length} ảnh. Tải từng ảnh${imgs.some((v) => !isRaster(v)) ? " hoặc tải tất cả" : ""}.`, !!(err || more));
  }

  $("dlAll").addEventListener("click", () => { const l = imgs.map((c, i) => ({ path: `anh-${i + 1}.svg`, content: c })).filter((f) => !isRaster(f.content)); if (l.length) saveBlob(makeZip(l), "anh-claude.zip"); });