// Video AI thật (Veo...): gửi tác vụ, hỏi trạng thái.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Video AI thật (Veo...): gửi tác vụ rồi hỏi trạng thái mỗi 5 giây -----
  function showRealVideo(list) {
    const urls = Array.isArray(list) ? list : [list], url = urls[0];
    let v = $("rv");
    if (!v) {
      v = document.createElement("video"); v.id = "rv"; v.controls = true; v.loop = true; v.playsInline = true;
      v.style.cssText = "max-width:100%;max-height:62vh;border-radius:6px;position:relative";
      $("stage").appendChild(v);
    }
    let cur = 0;   // phát lần lượt các cảnh, hết thì quay lại cảnh đầu
    v.loop = urls.length === 1; v.onended = urls.length > 1 ? () => { cur = (cur + 1) % urls.length; v.src = urls[cur]; v.play().catch(() => {}); } : null;
    v.src = url; v.hidden = false; v.play().catch(() => {});
    cv.hidden = true; $("empty").hidden = true; $("timeline").hidden = $("toolbar").hidden = $("jsonBox").hidden = true;
    let bar = $("rvBar");
    if (!bar) { bar = document.createElement("div"); bar.id = "rvBar"; bar.className = "toolbar"; $("videoPane").appendChild(bar); }
    bar.hidden = false; bar.textContent = "";
    const dl = document.createElement("button"); dl.type = "button"; dl.className = "primary"; dl.textContent = "Tải video";
    if (urls.length > 1) dl.textContent = `Tải ${urls.length} cảnh`;
    dl.addEventListener("click", async () => { for (const [i, u] of urls.entries()) { try { saveBlob(await (await fetch(u)).blob(), `video-${Date.now()}-canh${i + 1}.mp4`); } catch { window.open(u, "_blank"); } await new Promise((r) => setTimeout(r, 400)); } });
    if (urls.length > 1 || ovHas(vOv)) {
      const mg = document.createElement("button"); mg.type = "button"; mg.className = "ghost"; mg.textContent = "Ghép / chèn chữ-ảnh và tải";
      mg.addEventListener("click", async () => {
        mg.disabled = true;
        try { const r = await composeFilm(urls.map((u) => ({ url: u, ov: vOv })), { record: true, say: setStatus }); saveBlob(r.blob, `video-${Date.now()}.${r.ext}`); setStatus("Đã ghép xong, file đã được tải về."); }
        catch (e) { setStatus(e.message, true); } finally { mg.disabled = false; }
      });
      bar.appendChild(mg);
    }
    bar.appendChild(dl);
    const inf = document.createElement("span"); inf.className = "time push"; inf.textContent = urls.length > 1 ? `${urls.length} cảnh` : "1 video"; bar.appendChild(inf);
  }

  async function runClip(prompt, aspect, svg, label, opts = {}) {
    const say = opts.say || setStatus;
    const t0 = Date.now();
    const d = await post({ mode: "video", prompt, aspect, svg, ...(opts.model ? { model: opts.model } : {}), ...(opts.res ? { res: opts.res } : {}), ...(opts.seconds ? { seconds: opts.seconds } : {}), ...(opts.image ? { image: opts.image } : {}) });
    const note = d.dropped && d.dropped.length ? ` (model không nhận: ${d.dropped.join(", ")})` : "";
    let url = d.url, bad = 0;
    while (!url) {
      if (Date.now() - t0 > 12 * 60000) throw new Error("Quá thời gian chờ (12 phút). Mã tác vụ: " + d.id);
      await new Promise((r) => setTimeout(r, 5000));
      try {
        const p = await post({ mode: "video-poll", id: d.id, svg });
        bad = 0; url = p.url;
        if (!url) say(`${label}: model đang dựng… ${Math.round((Date.now() - t0) / 1000)}s${p.progress ? " (" + p.progress + ")" : ""}${note}`);
      } catch (e) { if (/thất bại|đã xong nhưng/.test(e.message) || ++bad >= 3) throw e; }
    }
    return url;
  }

  const mergeClips = (urls, say) => composeFilm(urls.map((u) => ({ url: u })), { record: true, say });

  // ----- Liền mạch giữa các cảnh: lấy khung hình cuối của cảnh trước + "trí nhớ" các cảnh đã quay -----
  const lfCache = new Map();

  async function videoBlobUrl(url) {
    try { const r = await fetch(url); if (r.ok) return URL.createObjectURL(await r.blob()); } catch {}
    try { const r = await fetch("/api/generate", { method: "POST", headers: { "Content-Type": "application/json", }, body: JSON.stringify({ mode: "video-proxy", url }) }); if (r.ok) return URL.createObjectURL(await r.blob()); } catch {}
    return "";
  }

  async function lastFrame(url) {
    if (!url) return "";
    if (lfCache.has(url)) return lfCache.get(url);
    let out = "";
    const bu = await videoBlobUrl(url);
    if (bu) {
      const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto";
      try {
        await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(new Error("load")); v.src = bu; });
        const d = isFinite(v.duration) && v.duration > 0 ? v.duration : 8;
        await new Promise((ok, no) => { const t = setTimeout(() => no(new Error("seek")), 10000); v.onseeked = () => { clearTimeout(t); ok(); }; v.onerror = () => { clearTimeout(t); no(new Error("seek")); }; v.currentTime = Math.max(0, d - 0.08); });
        const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement("canvas");
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        out = c.toDataURL("image/jpeg", 0.9);
      } catch {}
      URL.revokeObjectURL(bu);
    }
    if (out) lfCache.set(url, out);
    return out;
  }

  const shotOf = (s) => (typeof s === "string" ? { start: "", action: s, end: "" } : { start: String(s.start || ""), action: String(s.action || s.video_prompt || ""), end: String(s.end || "") });

  // Prompt cho cảnh i: nhân vật/bối cảnh cố định + luật liền mạch + cảnh trước kết thúc thế nào + cảnh này bắt đầu và dừng ở đâu.
  // Mô tả nhân vật/bối cảnh đúng như model video đã dựng ở cảnh 1 (bible do AI viết có thể khác hình thật). Các cảnh sau bám theo mô tả này.
  async function describeLook(url) {
    try {
      const f = await lastFrame(url);
      if (!f) return "";
      const d = await post({ mode: "frame-note", files: [{ kind: "image", name: "frame.jpg", mime: "image/jpeg", data: f.split(",")[1] }] });
      return String(d.note || "");
    } catch { return ""; }
  }

  function continuityPrompt(bible, i, total, shots, hasFrame, look = "") {
    const cur = shotOf(shots[i]), prev = i ? shotOf(shots[i - 1]) : null, last = i === total - 1;
    // Chuyện đã qua: các cảnh cũ rút gọn, cảnh liền trước đầy đủ hơn. Khi quá dài thì cắt phần CŨ (giữ phần mới), không cắt đuôi như trước.
    const older = shots.slice(0, Math.max(0, i - 1)).map((s, k) => `${k + 1}) ${shotOf(s).action.slice(0, 120)}`).join(" ").slice(-600);
    const story = (older + (prev ? ` ${i}) ${prev.action.slice(0, 300)}` : "")).trim();
    const L = [bible ? `FIXED WORLD (never change): ${bible}` : "",
      look ? `ESTABLISHED LOOK (as actually rendered in shot 1, match it exactly): ${look}` : "",
      `This is shot ${i + 1} of ${total} of ONE continuous film. Strict continuity rules: same characters (face, hair, body, outfit, props), same location, same lighting, time of day, color grade and visual style in every shot. No new characters, no outfit change, no scene reset, no cut to a different place.`];
    if (i) {
      L.push(hasFrame ? "The attached first frame IS the final frame of the previous shot. Continue directly from exactly that image: same pose, position, camera angle and framing, then keep the motion going." : "The first frame of this shot must look identical to the final frame of the previous shot: same pose, position, camera angle and framing.");
      L.push(`STORY SO FAR: ${story}`);
      L.push(`PREVIOUS SHOT ENDED WITH: ${prev.end || prev.action}`);
    }
    L.push(`THIS SHOT STARTS WITH: ${cur.start || (prev && prev.end) || "the opening frame of the story"}`);
    L.push(`ACTION: ${cur.action}`);
    if (cur.end) L.push(`THIS SHOT ENDS WITH: ${cur.end}`);
    L.push(last ? "This is the final shot: bring the story to a clear ending." : "Do NOT conclude the story: stop mid-flow in the ending state above so the next shot can continue seamlessly.");
    if (i) L.push("REMINDER: every character keeps the exact face, hair and outfit from FIXED WORLD / ESTABLISHED LOOK, even if the first frame looks slightly different.");
    return L.filter(Boolean).join("\n");
  }

  // Gateway báo 402 (hết hạn mức phía nhà cung cấp của model đó, dù tài khoản của bạn còn tiền): tự thử model video khác trong danh sách, các cảnh sau dùng luôn model chạy được.
  async function runClipSafe(prompt, aspect, svg, label, opts, pool) {
    for (;;) {
      try { return await runClip(prompt, aspect, svg, label, { ...opts, model: pool.cur }); }
      catch (e) {
        if (!/\b402\b|quota|billing/i.test(e.message) || !pool.alts.length) throw e;
        const next = pool.alts.shift();
        (opts.say || setStatus)(`${label}: ${pool.cur} đang hết hạn mức phía nhà cung cấp, thử ${next}…`);
        pool.cur = next;
      }
    }
  }

  async function genRealVideo(prompt) {
    const aspect = normAspect($("aspect").value);
    if (!aspect) { setStatus("Tỉ lệ chưa hợp lệ. Model video thường chỉ nhận 16:9 hoặc 9:16.", true); return; }
    const D = Math.max(4, Math.round((Number($("duration").value) || 8) * Number($("dunit").value)));
    const secs = splitSecs(D).slice(0, 12), n = secs.length, sum = secs.reduce((a, b) => a + b, 0);   // mỗi lần model chỉ tạo 4/6/8 giây: 20 giây = 8 + 8 + 4
    if (n > 3 && !(await Dlg.confirm(`Video ${fmt(D)} sẽ tạo ${n} cảnh (mỗi cảnh một lần gọi model video, tốn phí và ~${n * 2}+ phút). Tiếp tục?`, { ok: "Tiếp tục" }))) return;
    // Ảnh đính kèm: ảnh k là khung hình đầu của cảnh k. Kịch bản .txt/.md/.pdf đính kèm được AI đọc khi chia cảnh.
    const imgs = attach.filter((a) => a.kind === "image").map((a) => `data:${a.mime || "image/jpeg"};base64,${a.data}`);
    if (!prompt) prompt = "Animate the attached image(s) with natural, cinematic motion.";
    stop(); setBusy(true);
    // Lần trước dừng giữa chừng (hết quota, mất mạng...) với cùng mô tả/thời lượng/model: giữ kế hoạch và các cảnh đã xong, chỉ tạo tiếp phần còn thiếu để không tốn phí tạo lại.
    const key = JSON.stringify([prompt, aspect, D, $("model").value, $("vres").value, imgs.length, $("vChain").checked]);
    const resume = vResume && vResume.key === key && vResume.urls.length ? vResume : null;
    const urls = resume ? [...resume.urls] : [];
    const pool = { cur: $("model").value, alts: [...$("model").options].filter((o) => o.dataset.kind === "video" && o.value !== $("model").value).map((o) => o.value) };
    try {
      const svg = $("vidChat").checked;
      let plan = resume ? resume.plan : null;
      if (!resume && n > 1) { setStatus(`AI đang chia ý tưởng thành ${n} cảnh quay (${secs.join(" + ")} giây)…`); plan = await post({ mode: "video-plan", prompt, n, secs, sec: Math.max(...secs), aspect, files: attach, svg }); }
      vResume = { key, plan, urls };
      if (resume) { showRealVideo(urls); }
      const total = plan ? plan.shots.length : 1, planNote = plan && plan.note ? " " + plan.note : "";
      let look = "";
      for (let i = urls.length; i < total; i++) {
        const label = `Cảnh ${i + 1}/${total}`;
        if (i && plan && !look && urls[0]) { setStatus(`${label}: đang ghi nhớ nhân vật và bối cảnh từ cảnh 1…`); look = await describeLook(urls[0]); }
        setStatus(`${label}: đang gửi yêu cầu tới model video…${planNote}`);
        let frame = "";
        if (i && $("vChain").checked) { setStatus(`${label}: đang lấy khung hình cuối của cảnh trước để nối liền…`); frame = await lastFrame(urls[i - 1]); }
        const image = frame || (!i || !$("vChain").checked ? imgs[i] || "" : "");
        const p = plan ? continuityPrompt(plan.bible, i, total, plan.shots, !!frame, look) : prompt;
        const noFrame = i && $("vChain").checked && !frame ? " (không lấy được khung cuối cảnh trước vì máy chủ video chặn tải, nối bằng mô tả chữ)" : "";
        setStatus(`${label}: đang gửi yêu cầu tới model video…${planNote}${noFrame}`);
        urls.push(await runClipSafe(p, aspect, svg, label, { res: Number($("vres").value) || 0, seconds: secs[i] || 8, image }, pool));
        showRealVideo(urls);   // cho xem ngay các cảnh đã xong
      }
      vResume = null;
      const got = secs.slice(0, total).reduce((a, b) => a + b, 0);
      setStatus(total > 1 ? `Đã hoàn tất. Xong ${total} cảnh, khoảng ${got} giây${got !== D ? ` (yêu cầu ${D}s, model chỉ nhận 4/6/8 giây mỗi cảnh)` : ""}. Bấm "Ghép / chèn chữ-ảnh và tải" để ra một file, hoặc Tải từng cảnh.${planNote}` : `Đã hoàn tất (~${sum} giây). Video do model AI tạo, bấm Tải video để lưu.`);
    } catch (e) {
      const hint402 = /\b402\b|quota|billing/i.test(e.message) ? " → Gateway báo hết hạn mức phía nhà cung cấp (không phải số dư của bạn) và các model video khác cũng không dùng được. Hỏi hỗ trợ api.xah.io hoặc thử lại sau, rồi bấm Tạo: hệ thống chỉ tạo tiếp các cảnh còn thiếu." : urls.length ? " → Bấm lại nút Tạo để tạo tiếp từ cảnh " + (urls.length + 1) + ", các cảnh đã xong được giữ lại." : "";
      setStatus((urls.length ? `Dừng sau ${urls.length}/${n} cảnh: ` : "") + e.message + hint402, true);
    } finally { setBusy(false); }
  }

  let vResume = null;