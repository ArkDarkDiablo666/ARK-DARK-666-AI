// Vẽ khung hình canvas, phát, ghi hình và tiện ích tải file.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ---------- Vẽ khung hình ----------
  function paintBg(bg, alpha) {
    const W = cv.width, H = cv.height;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (Array.isArray(bg)) {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, bg[0] || "#000");
      g.addColorStop(1, bg[1] || bg[0] || "#000");
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = bg || "#000";
    }
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function wrapLines(text, maxW) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawElement(el, lt, fade) {
    const W = cv.width, H = cv.height;
    const a = el.anim || {};
    const delay = a.delay || 0, dur = a.duration || 0.8;
    const p = a.type && a.type !== "none" ? ease(clamp((lt - delay) / dur)) : 1;
    let alpha = 1, dx = 0, dy = 0, scale = 1;
    switch (a.type) {
      case "fade": alpha = p; break;
      case "slideUp": alpha = p; dy = (1 - p) * 0.08 * H; break;
      case "slideLeft": alpha = p; dx = (1 - p) * 0.1 * W; break;
      case "slideRight": alpha = p; dx = -(1 - p) * 0.1 * W; break;
      case "zoom": alpha = p; scale = 0.6 + 0.4 * p; break;
    }
    if (a.loop === "float") dy += Math.sin(lt * 2) * 0.015 * H;
    if (a.loop === "pulse") scale *= 1 + Math.sin(lt * 4) * 0.05;
    alpha *= fade * (el.opacity ?? 1);
    if (alpha <= 0.001) return;

    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.translate((el.x ?? 0.5) * W + dx, (el.y ?? 0.5) * H + dy);
    ctx.scale(scale, scale);
    ctx.fillStyle = el.color || "#fff";

    if (el.type === "text" || el.type === "emoji") {
      const size = (el.size || 0.06) * H;
      const weight = el.type === "emoji" ? 400 : (el.weight || 600);
      ctx.font = `${weight} ${size}px "Be Vietnam Pro", "Segoe UI", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.textAlign = el.align || "center";
      ctx.textBaseline = "middle";
      const lines = el.type === "emoji" ? [el.text] : wrapLines(el.text || "", (el.maxWidth || 0.85) * W);
      const lh = size * 1.25;
      const y0 = -((lines.length - 1) * lh) / 2;
      if (el.type === "text") { ctx.shadowColor = "rgba(0,0,0,0.25)"; ctx.shadowBlur = size * 0.15; }
      lines.forEach((ln, i) => ctx.fillText(ln, 0, y0 + i * lh));
    } else if (el.type === "rect") {
      const w = (el.w || 0.2) * W, h = (el.h || 0.05) * H;
      const r = Math.min((el.radius || 0) * H, w / 2, h / 2);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-w / 2, -h / 2, w, h, r); else ctx.rect(-w / 2, -h / 2, w, h);
      ctx.fill();
    } else if (el.type === "circle") {
      const r = (el.r || 0.1) * Math.min(W, H);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function draw(t) {
    if (!script) return;
    t = clamp(t, 0, total);
    let acc = 0, idx = 0;
    for (; idx < script.scenes.length; idx++) {
      if (t < acc + script.scenes[idx].duration) break;
      acc += script.scenes[idx].duration;
    }
    if (idx >= script.scenes.length) { idx = script.scenes.length - 1; acc = total - script.scenes[idx].duration; }
    const sc = script.scenes[idx];
    const lt = t - acc;
    const FADE = 0.35;
    const toEnd = sc.duration - lt;
    const next = script.scenes[idx + 1];

    paintBg(sc.background, 1);
    if (next && toEnd < FADE) paintBg(next.background, 1 - toEnd / FADE);
    const fade = next ? clamp(toEnd / FADE) : 1;
    drawMeshes(sc, lt, fade);
    (sc.elements || []).filter((el) => el.type !== "mesh").forEach((el) => drawElement(el, lt, fade));

    // Cập nhật timeline
    $("playhead").style.left = `calc(${(t / total) * 100}% - 1px)`;
    document.querySelectorAll(".seg").forEach((n, i) => n.classList.toggle("active", i === idx));
    $("time").textContent = `${fmt(t)} / ${fmt(total)}`;
  }

  // ---------- Phát & ghi hình ----------
  function loop(now) {
    if (!playing) return;
    const t = (now - startedAt) / 1000 + offset;
    draw(t);
    if (t >= total) { finish(); return; }
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (!script) return;
    if (offset >= total) offset = 0;
    playing = true;
    startedAt = performance.now();
    $("play").textContent = "Dừng";
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    if (playing) offset += (performance.now() - startedAt) / 1000;
    playing = false;
    cancelAnimationFrame(raf);
    $("play").textContent = "Phát";
  }

  function finish() {
    playing = false;
    offset = 0;
    $("play").textContent = "Phát";
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }

  $("play").addEventListener("click", () => (playing ? stop() : start()));

  $("rec").addEventListener("click", () => {
    if (!script) return;
    if (!window.MediaRecorder) { setStatus("Trình duyệt không hỗ trợ ghi video. Hãy dùng Chrome hoặc Edge.", true); return; }
    stop(); offset = 0; draw(0);
    const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"]
      .find((m) => MediaRecorder.isTypeSupported(m));
    const chunks = [];
    recorder = new MediaRecorder(cv.captureStream(30), { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      const ext = mime && mime.includes("mp4") ? "mp4" : "webm";
      const url = URL.createObjectURL(new Blob(chunks, { type: mime || "video/webm" }));
      const a = document.createElement("a");
      a.href = url; a.download = `video-${Date.now()}.${ext}`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      $("rec").disabled = false; $("play").disabled = false; $("stage").classList.remove("recording");
      setStatus("Đã xuất video. Kiểm tra thư mục Downloads.");
      recorder = null;
    };
    $("rec").disabled = true; $("play").disabled = true; $("stage").classList.add("recording");
    setStatus("Đang ghi hình theo thời gian thực, giữ tab này mở…");
    recorder.start();
    start();
  });

  // ---------- Tiện ích tải file ----------
  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    Toast.notify("Đã tải xuống " + name, "ok");
  }

  // Tạo ZIP (không nén) ngay trên trình duyệt, không cần thư viện ngoài
  const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();

  const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
