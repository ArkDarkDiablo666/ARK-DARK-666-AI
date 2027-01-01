// Khung xem demo và trả lời dạng streaming của Chat.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Khung xem demo (popup góc dưới phải) + trả lời dạng streaming -----
  const Demo = (() => {
    let pop, frame, title, msg, cur = "";
    const build = () => {
      pop = document.createElement("div"); pop.id = "demoPop"; pop.hidden = true;
      pop.innerHTML = '<div class="dp-h"><span class="dp-t"></span><button type="button" data-d="reload" title="Chạy lại">↻</button><button type="button" data-d="big" title="Phóng to / thu nhỏ">⤢</button><button type="button" data-d="close" title="Đóng (Esc)">✕</button></div>' +
        '<div class="dp-msg" hidden></div><iframe sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock" referrerpolicy="no-referrer" title="Demo"></iframe>';
      document.body.appendChild(pop);
      frame = pop.querySelector("iframe"); title = pop.querySelector(".dp-t"); msg = pop.querySelector(".dp-msg");
      pop.addEventListener("click", (e) => {
        const b = e.target.closest("[data-d]"); if (!b) return;
        if (b.dataset.d === "close") close();
        else if (b.dataset.d === "big") pop.classList.toggle("big");
        else if (cur) { frame.srcdoc = ""; setTimeout(() => { frame.srcdoc = cur; }, 30); }
      });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pop.hidden) close(); });
    };
    // iframe không có allow-same-origin: code demo không đọc được localStorage/cookie của trang này
    const open = (codes, i) => {
      if (!pop) build();
      const b = codes[i], why = Fmt.demoIssue(codes, i);
      title.textContent = "Demo · " + (b.path || b.lang || "html");
      msg.hidden = !why; frame.hidden = !!why;
      if (why) { cur = ""; frame.srcdoc = ""; msg.innerHTML = "<div><b>Không xem được demo</b>" + esc(why) + "</div>"; }
      else { cur = Fmt.buildDoc(codes, i); frame.srcdoc = cur; }
      pop.hidden = false;
    };
    const close = () => { if (!pop) return; pop.hidden = true; frame.srcdoc = ""; };
    return { open, close };
  })();

  const md = (t) => Fmt.render(t, false).html;

  const copyText = async (t) => {
    try { await navigator.clipboard.writeText(t); return true; } catch {}
    const a = document.createElement("textarea"); a.value = t; a.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(a); a.select(); let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    a.remove(); return ok;
  };

  $("chatLog").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const cb = b.closest(".cb"), msg = b.closest(".msg"); if (!cb || !msg || !msg._codes) return;
    const i = +cb.dataset.i, blk = msg._codes[i]; if (!blk) return;
    if (b.dataset.act === "demo") { Demo.open(msg._codes, i); return; }
    if (b.dataset.act === "save") {
      const name = blk.path || ((blk.lang || "file") + ".txt");
      saveBlob(new Blob([blk.code], { type: Fmt.mimeFor(name) }), name);
      Toast.notify("Đã tải " + name, "ok");
      return;
    }
    const ok = await copyText(blk.code), old = b.textContent;
    Toast.notify(ok ? "Đã sao chép code" : "Không sao chép được", ok ? "ok" : "err");
    b.textContent = ok ? "Đã chép ✓" : "Không chép được"; setTimeout(() => { b.textContent = old; }, 1500);
  });

  function autoDemo(text) {
    const r = Fmt.render(text, false), k = r.codes.findIndex((c) => Fmt.canPreview(c.lang, c.code) && !/^(sol|solidity)$/i.test(c.lang || ""));
    if (k >= 0 && !Fmt.demoIssue(r.codes, k)) Demo.open(r.codes, k);   // tự mở chỉ khi chắc chạy được; còn lại chờ bấm Xem demo
  }

  // Bong bóng trả lời đang streaming. Có thêm khối "Suy nghĩ" (thu gọn/mở rộng) hiện nội dung model đang suy luận ngầm
  // (chỉ các model có cờ think=true ở máy chủ mới gửi phần này; Claude mặc định không gửi gì vào đây).
  function liveBubble(model) {
    const d = document.createElement("div"); d.className = "msg assistant live";
    if (model) { const t = document.createElement("div"); t.className = "mtag"; t.textContent = model; d.appendChild(t); }
    const think = document.createElement("details"); think.className = "think"; think.hidden = true;
    think.innerHTML = '<summary>Đang suy nghĩ…</summary><div class="think-body"></div>';
    const c = document.createElement("div"); c.className = "md"; c.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
    d.append(think, c);
    let text = "", thinkText = "", timer = 0, last = 0, cost = 0, stopped = false;
    const paint = () => {
      if (stopped || !d.isConnected) return;
      timer = 0; const t0 = performance.now();
      const log = $("chatLog"), viewport = window.ARKChatScroll?.capture(conv.id);
      const stick = log.scrollHeight - log.scrollTop - log.clientHeight <= 4;
      if (thinkText) { think.hidden = false; think.querySelector(".think-body").textContent = thinkText; think.querySelector("summary").textContent = text.trim() ? "Đã suy nghĩ (bấm để xem)" : "Đang suy nghĩ…"; }
      c.innerHTML = Fmt.render(text, true).html;
      if (viewport) window.ARKChatScroll.restore(viewport);
      else if (stick) log.scrollTop = log.scrollHeight;
      last = performance.now(); cost = last - t0;
    };
    const sched = () => { if (!timer) timer = setTimeout(() => requestAnimationFrame(paint), Math.max(0, Math.min(400, Math.max(70, cost * 3)) - (performance.now() - last))); };
    return {
      el: d,
      set(t) { text = t; sched(); },
      setThink(t) { if (t) thinkText = t; sched(); },
      setArticle(message) {
        clearTimeout(timer); timer = 0;
        if (!d.isConnected) return;
        const viewport = window.ARKChatScroll?.capture(conv.id);
        const rendered = window.ARKChatImages?.renderArticle?.(c, message);
        if (rendered) d._codes = rendered.codes;
        else {
          const content = Fmt.render(message.text || "", false); c.innerHTML = content.html; d._codes = content.codes;
          window.ARKChatImages?.render(c, message.artifacts);
        }
        if (viewport) window.ARKChatScroll.restore(viewport);
      },
      stop() { stopped = true; clearTimeout(timer); timer = 0; if (think.hidden === false) think.open = !text.trim(); },
    };
  }

  // Gọi /api/generate với stream: true, đọc NDJSON từng đoạn. Nếu máy chủ/gateway trả JSON thường thì vẫn dùng được.
  // onText(text, think): text là toàn bộ câu trả lời đã nhận tới nay; think là toàn bộ phần suy nghĩ ngầm đã nhận tới nay (nếu có).
  // Trả về { text, model, truncated, err, json }: err là lỗi giữa luồng (nếu có), json là phản hồi thường khi không stream được.
  async function streamRaw(body, onText) {
    try { return await streamRaw0(body, onText); } catch (e) { throw abortMsg(e); }
  }


  // ARK_STREAM_RECOVERY_V2
  async function streamRaw0(body, onText) {
    const original = { ...body };
    // ARK_FIGMA_LOCK_BROWSER_V4
    const arkFigmaKeepBrowserModel = /figma(?:\.com|_(?:find|read|edit))|\bfigma\b/i.test(String(original.prompt || ""));
    const failed = new Set();
    const choices = () => original.ark91Profile ? [] : [...$("model").options]
      .filter(o => o.value &&
        (!o.dataset.kind || o.dataset.kind === "text"))
      .map(o => o.value);

    let current = { ...original };
    let text = "", think = "";
    let model = body.model || $("model").value || "";
    let truncated = false, err = "";
    let fallbackUsed = false, fatalResponse = false, fatalCode = "", fatalStatus = 0;

    function overlap(a, b) {
      const tail = a.slice(-1400);
      for (
        let n = Math.min(tail.length, b.length);
        n >= 12;
        n--
      ) {
        if (tail.endsWith(b.slice(0, n))) return n;
      }
      return 0;
    }

    for (;;) {
      if (runCtl?.signal.aborted) {
        throw new Error(PAUSE_MSG);
      }

      let pending = "", first = !!text;
      let buffer = "";
      let ended = false, failure = "";
      let roundModel = current.model || model;

      function append(delta) {
        if (!delta) return;

        if (first) {
          buffer += delta;
          if (
            buffer.length < 120 &&
            !buffer.includes("\n")
          ) return;

          delta = buffer.slice(overlap(text, buffer));
          buffer = "";
          first = false;
        }

        text += delta;
        onText(text, think);
      }

      function handle(line) {
        let j;
        try { j = JSON.parse(line.trim()); }
        catch { return; }

        if (j.t === "meta") {
          model = j.model || model;
          roundModel = model;
        } else if (j.t === "d") {
          append(j.d);
        } else if (j.t === "think") {
          think += j.d || "";
          onText(text, think);
        } else if (j.t === "err") {
          failure = j.e || "Stream error";
        } else if (j.t === "end") {
          ended = true;
          truncated = !!j.truncated;
        } else if (j.t === "switch") {
          model = j.model || model;
          setStatus(
            `Model lỗi, đã chuyển sang ${model}…`
          );
        } else if (j.t === "harness") {
          window.__harness = j;
        } else if (j.t === "tool") {
          if (j.s === "run") {
            setStatus(
              `Agent đang chạy: ${j.label || j.name}…`
            );
          }
        }
      }

      try {
        const res = await fetchGen("/api/generate", {
          method: "POST",
          signal: runCtl?.signal,
          headers: {
            "Content-Type": "application/json",
            "x-google-id":
              localStorage.getItem("ptv_gid") || ""
          },
          body: JSON.stringify({
            model: $("model").value,
            agentId: $("agentSel")?.value || "",
            ...current,
            stream: true
          })
        });

        const ct = res.headers.get("content-type") || "";

        if (!res.ok || !ct.includes("ndjson")) {
          const data = await res.json().catch(() => ({}));

          if (!res.ok) {
            if ([400, 401, 403, 404, 409, 422].includes(res.status) || data.code === "CHAT_IMAGE_PIPELINE_REQUIRED") {
              fatalResponse = true; fatalCode = String(data.code || ""); fatalStatus = res.status;
            }
            if (res.status === 401) {
              throw new Error("401: Phiên đăng nhập hết hạn.");
            }
            failure = (data.code ? data.code + ": " : `HTTP ${res.status}: `) + (data.error || "Yêu cầu không thành công") +
              ": " + (data.detail || "");
          } else {
            model = data.usedModel || data.model || model;
            append(String(data.text || ""));
            ended = true;
            truncated = !!data.truncated;

            if (data.files) {
              return {
                text, model, truncated, err: "",
                json: data
              };
            }
          }
        } else {
          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let lineBuf = "";

          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;

            lineBuf += dec.decode(value, {
              stream: true
            });

            let n;
            while ((n = lineBuf.indexOf("\n")) >= 0) {
              handle(lineBuf.slice(0, n));
              lineBuf = lineBuf.slice(n + 1);
            }

            if (runCtl?.signal.aborted) {
              throw new Error(PAUSE_MSG);
            }
          }

          lineBuf += dec.decode();
          if (lineBuf.trim()) handle(lineBuf);
        }
      } catch (e) {
        if (
          runCtl?.signal.aborted ||
          e.name === "AbortError"
        ) throw e;

        failure = e.message || String(e);
      }

      // Flush nhung chu model moi viet it hon 120 ky tu
      if (first && buffer) {
        const rest = buffer.slice(overlap(text, buffer));
        if (rest) {
          text += rest;
          onText(text, think);
        }
      }

      if (ended && !failure) {
        err = "";
        break;
      }

      err = failure ||
        "Stream dong truoc khi nhan su kien end";

      if (fatalResponse || /401|403|đã thử hết|tried all models/i.test(err)) {
        break;
      }

      failed.add(roundModel);

      const next = choices().find(id => !failed.has(id));
      if (!next && fallbackUsed) break;
      if (!next) fallbackUsed = true;

      if (arkFigmaKeepBrowserModel) break;
      current = {
        ...original,
        model: next || "",
        agentId: original.ark91Profile ? original.agentId || "" : original.agentId || $("agentSel")?.value || "",
        resume: true,
        avoid: [...failed],
        files: original.files || [],
        prompt:
          `${String(original.prompt || "").slice(0, 3500)}` +
          `\n\n[TIẾP NỐI STREAM BỊ NGẮT]` +
          `\nPhần AI đã viết:` +
          `\n${text.slice(-14000)}` +
          `\nViết tiếp chính xác từ cuối phần trên.` +
          ` Không lặp, không bắt đầu lại, giữ nguyên định dạng.`
      };

      setStatus(
        `Đang đổi sang ${next || "model dự phòng"} để viết tiếp…`
      );
    }

    return {
      text,
      model,
      truncated: truncated || !!err,
      err,
      fatal: fatalResponse, code: fatalCode, status: fatalStatus,
      json: null
    };
  }

  async function streamChat(body, onText) {
    const r = await streamRaw(body, onText);
    if (/figma(?:\.com|_(?:find|read|edit))|\bfigma\b/i.test(String(body.prompt || "")) && r.err) throw new Error(r.err);
    if (r.err && !r.text) throw Object.assign(new Error(r.err), { arkFatal: r.fatal === true, status: r.status, code: r.code });
    return { text: r.text, model: r.model, truncated: r.truncated || !!r.err, err: r.err, fatal: r.fatal === true };
  }

  async function genChat(options = {}) {
    if ($("workspace").classList.contains("busy")) return;
    const prompt = $("prompt").value.trim();
    // ARK_FIGMA_LOCK_BROWSER_V4
    const arkFigmaChat = /figma(?:\.com|_(?:find|read|edit))|\bfigma\b/i.test(prompt);
    if (!prompt && !attach.length) { setStatus("Hãy nhập tin nhắn.", true); return; }
    const media = window.ARKChatImages, sourceTools = window.ARKChatMediaSource;
    if (typeof media?.plan !== "function") { setStatus("Chat chưa tải đủ bộ xử lý yêu cầu. Hãy tải lại trang rồi gửi lại; chưa gọi model.", true); return; }
    const requestFiles = attach.slice();
    const draft91=window.ARK91Draft?.take();
    const m1 = draft91 ? draft91.model : $("model").value;
    let m2 = !draft91 && cmpOn() ? $("model2").value : "";
    setBusy(true); setStatus(m2 ? "Đang hỏi 2 model cùng lúc…" : "AI đang trả lời…");
    let lives = [], mediaPlan = null, generated = [], imageError = "";
    const articleSources = [], articleDrafts = [], partialTexts = [];
    let reusable = [], useUploadedImages = false;
    const reusedExports = new Set();
    try {
      await Promise.race([pendingSum, new Promise(resolve => setTimeout(resolve, 250))]); // raw recent context remains available
      mediaPlan = await media.plan(prompt, { history: conv.sides[0].h });
      mediaPlan = { ...mediaPlan, aspectExplicit: /\b\d+(?:\.\d+)?\s*[:x×]\s*\d+(?:\.\d+)?\b/.test(prompt) };
      if (options.imageRequested && !mediaPlan?.ui && !mediaPlan?.image) mediaPlan = { ...mediaPlan, image: true, imageOnly: true };
      if (mediaPlan?.image && (typeof media.prepareArticle !== "function" || typeof media.attachArticle !== "function" || !sourceTools)) throw Error("Bộ xử lý chèn ảnh chưa cập nhật đầy đủ. Hãy tải lại trang sau khi deploy bản mới; chưa gọi model.");
      if (mediaPlan?.imageOnly) m2 = "";   // Một yêu cầu ảnh chỉ gọi model ảnh một lần, không nhân đôi theo so sánh văn bản.
      // Bật so sánh giữa chừng: model 2 bắt đầu từ cùng ngữ cảnh với model 1
      if (m2 && conv.sides[1].h.length !== conv.sides[0].h.length) conv.sides[1] = JSON.parse(JSON.stringify(conv.sides[0]));
      const S = conv.sides;
      if (mediaPlan?.contextualImage) {
        const chosen = Number.isInteger(options.articleIndex) && S[0].h[options.articleIndex]?.role === "assistant" ? S[0].h.slice(0, options.articleIndex + 1) : S[0].h;
        articleSources[0] = sourceTools.findArticle(chosen);
        if (Number.isInteger(options.articleIndex) && articleSources[0]?.text !== chosen.at(-1)?.text) throw Error("Bài đã chọn không phải nội dung có thể chèn ảnh. Hãy gửi yêu cầu trong đúng phiên.");
        if (!articleSources[0]) throw Error("Chưa tìm thấy bài viết cần chèn ảnh trong cuộc trò chuyện này. Hãy dán bài viết hoặc yêu cầu viết bài kèm ảnh.");
        const explicitRatio = /\b\d+(?:\.\d+)?\s*[:x×]\s*\d+(?:\.\d+)?\b/.test(prompt);
        const oldDirectives = media.scanImageDirectives?.(articleSources[0].text) || [];
        if (!mediaPlan.countSpecified && !mediaPlan.reuseExistingImage && oldDirectives.length) mediaPlan = { ...mediaPlan, count: Math.min(8, oldDirectives.length) };
        if (!explicitRatio) {
          const prior = articleSources[0];
          if (prior.imageAspect) mediaPlan = { ...mediaPlan, aspect: prior.imageAspect };
          else if (!oldDirectives.length) {
            const brief = [prior.sourcePrompt, ...(prior.artifacts || []).map(image => image.prompt)].find(value => /\b\d+(?:\.\d+)?\s*[:x×]\s*\d+(?:\.\d+)?\b/.test(value || ""));
            if (brief) mediaPlan = { ...mediaPlan, aspect: (await media.plan(brief)).aspect };
          }
        }
      }
      if (mediaPlan?.reuseExistingImage) {
        useUploadedImages = requestFiles.some(file => file?.kind === "image");
        reusable = useUploadedImages ? [] : sourceTools.findExistingImages(S[0].h);
        if (!useUploadedImages && !reusable.length) throw Error("Chưa có dữ liệu ảnh đã tạo hoặc ảnh đính kèm để chèn. Hãy đính kèm ảnh cần dùng; hệ thống chưa gọi tạo ảnh mới.");
        const available = useUploadedImages ? requestFiles.filter(file => file?.kind === "image").length : reusable.length;
        if (mediaPlan.countSpecified && mediaPlan.count > available) throw Error("Bạn yêu cầu chèn " + mediaPlan.count + " ảnh đã có nhưng chỉ tìm thấy " + available + ". Hãy đính kèm thêm ảnh hoặc chọn số lượng nhỏ hơn; chưa gọi tạo ảnh mới.");
        mediaPlan = { ...mediaPlan, count: mediaPlan.countSpecified ? Math.min(mediaPlan.count, available) : available };
        if (!useUploadedImages) reusable = reusable.slice(0, mediaPlan.count);
      }
      if (mediaPlan?.image) {
        if (!Number.isInteger(mediaPlan.count) || mediaPlan.count < 1 || mediaPlan.count > 8) throw Error("Chat hỗ trợ tối đa 8 ảnh trong một bài trả lời. Hãy chia yêu cầu thành các bài nhỏ hơn.");
        const prior = articleSources[0]?.artifacts || [];
        const added = mediaPlan.reuseExistingImage && !useUploadedImages ? reusable.filter(image => !prior.some(old => old.id === image.id)).length : mediaPlan.count;
        if (prior.length + added > 8) throw Error("Bài hiện có " + prior.length + " ảnh; thêm " + added + " ảnh sẽ vượt giới hạn 8 ảnh mỗi bài. Hãy chọn ít ảnh hơn hoặc tạo bài riêng.");
      }
      const base = { mode: "chat", ...(draft91?{ark91Profile:draft91.profile,agentId:draft91.agentId}:{}), prompt, persona: $("persona").value.trim(), files: requestFiles, keep: keepN(), web: undefined /* ARK_WEB_ALWAYS_ON_V12 */, chatImage: !!mediaPlan?.image, chatImageCount: mediaPlan?.image ? mediaPlan.count : 0 };
      const userMsg = { role: "user", text: prompt + (requestFiles.length ? `\n[đính kèm: ${requestFiles.map(file => file.name).join(", ")}]` : "") };
      // Hiện ngay tin của bạn và khung trả lời đang gõ (streaming)
      const log = $("chatLog"); $("chatEmpty").hidden = true;
      const ud = document.createElement("div"); ud.className = "msg user"; ud.innerHTML = esc(userMsg.text).replace(/\n/g, "<br>");
      ud.appendChild(macts(msgBtn("✎ Sửa", "Dừng câu trả lời này và sửa lại câu hỏi", () => { editReq = true; if (runCtl) runCtl.abort(); })));
      log.appendChild(ud);
      // Khi chưa chọn model (danh sách chưa tải) vẫn tạo khung trả lời; để trống thì server dùng model mặc định
      lives = (m2 ? [m1, m2] : [m1]).map((m) => liveBubble(m || "Model mặc định"));
      if (m2) { const row = document.createElement("div"); row.className = "cmprow"; lives.forEach((l) => row.appendChild(l.el)); log.appendChild(row); }
      else log.appendChild(lives[0].el);   // luôn có ít nhất một khung ở đây
      if (window.ARKChatScroll) window.ARKChatScroll.toEnd(conv.id);
      else log.scrollTop = log.scrollHeight;
      // onText 2 tham số (text, think) nối xuống liveBubble.set/.setThink; prefix dùng khi tự viết tiếp để nối đúng chỗ dừng
      const mkOnText = (k, prefix) => (t, think) => {
        partialTexts[k] = prefix + t;
        lives[k].set(mediaPlan?.insertIntoArticle ? media.prepareArticle(partialTexts[k], mediaPlan.count).text : partialTexts[k]);
        lives[k].setThink(think);
      };
      // Bị cắt do quá dài thì tự gọi tiếp (tối đa 12 lần), nối vào cùng một bong bóng; lỗi hoặc không thêm được chữ nào thì dừng.
      const CONT = "[Tự động viết tiếp] Câu trả lời trước bị ngắt do quá dài. Viết TIẾP ngay từ đúng chỗ dừng: không chào, không nhắc lại phần đã viết. Nếu đang dở một khối code thì viết tiếp bên trong khối đó, không mở khối mới.";
      const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const withCont = async (k, model) => {
        if (mediaPlan?.imageOnly) return { text: articleSources[k]?.text || "", model: articleSources[k]?.model || model, truncated: false };
        if (!requestFiles.length && !mediaPlan?.image && window.ARKChatArtifacts?.sourceForRequest(prompt, S[k].h)) {
          reusedExports.add(k);
          return { text: "Đã chuẩn bị nội dung để xuất file. Dùng nút tải bên dưới.", model, truncated: false };
        }
        let r;
        try { r = await streamChat({ ...base, ...ctxOf(S[k]), model }, mkOnText(k, "")); }
        catch (error) { if (runCtl?.signal.aborted && partialTexts[k]) return { text: partialTexts[k], model, truncated: false }; throw error; }
        let text = r.text, trunc = r.truncated, lastErr = r.err || "", fatal = r.fatal === true;
        for (let n = 1; trunc && !fatal && !arkFigmaChat && n <= 12; n++) {
          if (editReq || (runCtl && runCtl.signal.aborted)) break;   // đã dừng/sửa: không tự viết tiếp
          if (lastErr) { setStatus(`Máy chủ quá tải hoặc đứt luồng, thử lại sau ${Math.min(8, n * 2)} giây… (lần ${n})`, true); await sleep(Math.min(8000, n * 2000)); }
          if (editReq || runCtl?.signal.aborted) break;
          setStatus(`Câu trả lời dài, đang tự viết tiếp (lần ${n})…`);
          const side = { ...S[k], h: [...S[k].h, userMsg, { role: "assistant", text, model: r.model || model }] };
          let c; try { c = await streamChat({ ...base, prompt: CONT, files: [], ...ctxOf(side), model }, mkOnText(k, text)); }
          catch (e) {
            if (runCtl?.signal.aborted) { text = partialTexts[k] || text; trunc = false; break; }
            if (e.arkFatal) { lastErr = e.message; fatal = true; break; }
            lastErr = e.message; continue;
          }
          lastErr = c.err || ""; fatal = c.fatal === true;
          if (!c.text) { if (lastErr) continue; trunc = false; break; }
          text += c.text; trunc = c.truncated;
        }
        if (mediaPlan?.insertIntoArticle && sourceTools.isOffTaskArticle(text) && !fatal && !runCtl?.signal.aborted) {
          setStatus("Đang hoàn thiện nội dung bài trước khi chèn ảnh…");
          const repairPrompt = "Viết TOÀN BỘ bài viết hoàn chỉnh theo yêu cầu bên dưới. Hệ thống tự tạo và chèn ảnh thật; phần trả lời này chỉ cần nội dung bài. Không thay bài bằng danh sách prompt, lời từ chối tạo ảnh hoặc phương án HTML/SVG. Đặt [[ARK_IMAGE_1]] tại chỗ cần ảnh, tăng số thứ tự nếu cần nhiều ảnh. Không bịa URL hay tuyên bố ảnh đã tạo.\n\nYÊU CẦU:\n" + prompt.slice(0, 3000);
          partialTexts[k] = "";
          try { r = await streamChat({ ...base, prompt: repairPrompt, ...ctxOf(S[k]), model }, mkOnText(k, "")); }
          catch (error) { if (runCtl?.signal.aborted && partialTexts[k]) return { text: partialTexts[k], model, truncated: false }; throw error; }
          text = r.text; trunc = r.truncated; fatal = r.fatal === true; lastErr = r.err || "";
          if (sourceTools.isOffTaskArticle(text)) throw Error("Model văn bản vẫn chưa trả về bài viết hoàn chỉnh. Phần ảnh được xử lý riêng; có thể gửi lại yêu cầu viết bài.");
        }
        if (trunc && !runCtl?.signal.aborted) text += "\n\n> ⚠ Câu trả lời bị ngắt giữa chừng" + (lastErr ? ": " + lastErr : "") + ". Gõ \"tiếp tục\" để nhận phần còn lại.";
        return { text, model: r.model, truncated: !!trunc && !runCtl?.signal.aborted, fatal, err: lastErr };
      };
      const res = await Promise.allSettled(lives.map((l, k) => withCont(k, k ? m2 : m1)));
      lives.forEach((l) => l.stop());
      if (editReq) throw new Error("__edit__");
      if (res.every(result => result.status === "rejected") && res.some(result => result.reason?.arkFatal)) throw res.find(result => result.reason?.arkFatal).reason;
      if (res.every(result => result.status === "rejected") && !mediaPlan?.image) throw res[0].reason;
      // V78: model outputs may use legacy IMAGE directives instead of ARK markers.
      // Only execute them when this user turn requested images; never auto-charge a plain article.
      const legacyCounts = res.map(result => result.status === "fulfilled" ? (media.scanImageDirectives?.(result.value.text) || []).length : 0);
      const legacyCount = Math.max(0, ...legacyCounts);
      if (legacyCount && mediaPlan?.insertIntoArticle && !mediaPlan.countSpecified && !mediaPlan.reuseExistingImage && !mediaPlan.contextualImage) {
        mediaPlan = { ...mediaPlan, count: Math.min(8, legacyCount) };
      }
      if (legacyCount && !mediaPlan?.image && mediaPlan?.articleRequested && !mediaPlan.imageSuppressed && !reusedExports.size) {
        // Leave the original draft intact so the next explicit image request can recover each brief.
        // A text-only request is not consent to paid image generation.
        imageError = "Bài có mô tả vị trí ảnh nhưng lượt này chưa yêu cầu tạo ảnh. Gửi ‘Tạo ảnh theo các mô tả trong bài trên’ để chèn ảnh thật.";
      }
      if (mediaPlan?.insertIntoArticle) res.forEach((result, k) => {
        if (result.status !== "fulfilled" || !result.value.text) return;
        const total = Math.min(8, (articleSources[k]?.artifacts?.length || 0) + mediaPlan.count);
        const prepared = media.prepareArticle(result.value.text, total);
        articleDrafts[k] = { ...prepared, slots: prepared.slots.slice(-mediaPlan.count).map((slot, index) => ({ ...slot, slot: index + 1 })) };
        result.value.text = prepared.text;
      });
      const complete = (k, final = false) => {
        const result = res[k], prior = articleSources[k], draft = articleDrafts[k], model = k ? m2 : m1;
        const message = result.status === "fulfilled"
          ? { role: "assistant", text: result.value.text || "(Model không trả về nội dung)", model: result.value.model || model }
          : { role: "assistant", text: "Phần bài viết chưa hoàn tất: " + String(result.reason?.message || result.reason), model: model || "lỗi" };
        if (mediaPlan?.imageOnly && !prior) {
          message.text = generated.length ? (mediaPlan.reuseExistingImage ? "Đã lấy " : "Đã tạo ") + generated.length + " ảnh theo yêu cầu." : "Chưa tạo được ảnh.";
          message.model = generated[0]?.model || "Tạo ảnh";
        }
        const images = [...(prior?.artifacts || []), ...generated];
        if (images.length) message.artifacts = media.clean(images.filter((image, index) => images.findIndex(other => other.id === image.id) === index));
        if (prior?.imageLayout) message.imageLayout = prior.imageLayout;
        if (draft && message.artifacts?.length) media.attachArticle(message, draft.slots, { artifacts: generated, preserveExisting: true });
        if (mediaPlan?.insertIntoArticle) { message.sourcePrompt = String(prior?.sourcePrompt || prompt).slice(0, 4000); message.imageAspect = mediaPlan.aspect; }
        if (final && imageError) { message.imageError = imageError; message.text += "\n\n> Phần ảnh chưa hoàn tất: " + imageError; }
        if (final) window.ARKChatArtifacts?.decorate(message, prompt, mediaPlan?.image || requestFiles.length ? [] : S[k].h);
        return message;
      };
      const onArtifact = async (artifact, all) => {
        generated = all;
        lives.forEach((live, k) => live.setArticle?.(complete(k)));
      };
      if (mediaPlan?.insertIntoArticle) lives.forEach((live, k) => live.setArticle?.(complete(k)));
      if (mediaPlan?.image) {
        const failedRequest = res.find(result => result.status === "fulfilled" && result.value.fatal);
        if (failedRequest) imageError = failedRequest.value.err || "Yêu cầu đã dừng do lỗi cấu hình hoặc xác thực; chưa gọi tạo ảnh.";
        else if (runCtl?.signal.aborted) imageError = typeof PAUSE_MSG === "string" ? PAUSE_MSG : "Đã tạm dừng.";
        else if (mediaPlan.reuseExistingImage) {
          if (useUploadedImages) {
            const selectedFiles = requestFiles.filter(file => file?.kind === "image").slice(0, mediaPlan.count);
            const result = await media.fromFiles(selectedFiles, { signal: runCtl?.signal, onArtifact });
            generated = result.artifacts; imageError = result.error;
          } else {
            setStatus("Đang chèn ảnh đã có vào bài…");
            for (let index = 0; index < reusable.length; index++) {
              if (runCtl?.signal.aborted) { imageError = typeof PAUSE_MSG === "string" ? PAUSE_MSG : "Đã tạm dừng."; break; }
              try {
                await media.readBlob(reusable[index], runCtl?.signal);
                generated.push({ ...reusable[index], slot: index + 1 });
                await onArtifact(generated[generated.length - 1], generated.slice());
              } catch (error) { imageError = String(error?.message || error); break; }
            }
          }
        } else {
          const draft = articleDrafts.find(Boolean), content = draft?.text || res.find(result => result.status === "fulfilled")?.value.text || "";
          const sourcePrompt = articleSources[0]?.sourcePrompt;
          const brief = sourcePrompt ? "YÊU CẦU CHÈN ẢNH HIỆN TẠI (ưu tiên hơn tỷ lệ trong brief cũ): tỷ lệ " + mediaPlan.aspect + ".\n" + prompt + "\n\nBRIEF CỦA BÀI ĐÃ VIẾT:\n" + sourcePrompt.slice(0, 1800) : prompt;
          const result = await media.generate({ prompt: brief, plan: mediaPlan, files: requestFiles, context: content, slots: draft?.slots || [], signal: runCtl?.signal, onProgress: setStatus, onArtifact });
          generated = result.artifacts; imageError = result.error;
        }
        if (editReq) throw new Error("__edit__");
      }
      if (res[0].status === "fulfilled" && !arkFigmaChat && !mediaPlan?.imageOnly) autoSwitch("model", res[0].value.model);
      if (m2 && res[1].status === "fulfilled") autoSwitch("model2", res[1].value.model, $("model").value);
      const messages = lives.map((live, k) => complete(k, true));
      S[0].h.push(userMsg, messages[0]);
      if (m2) S[1].h.push(userMsg, messages[1]);
      if (conv.title === DEF_TITLE) conv.title = (prompt || attach[0]?.name || DEF_TITLE).replace(/\s+/g, " ").slice(0, 40);
      $("prompt").value = ""; attach = []; renderAttach(); persist(); renderChat();
      if (!m2 && !mediaPlan?.image && res[0].status === "fulfilled") autoDemo(res[0].value.text || "");   // có giao diện HTML thì mở demo ở góc dưới phải
      // Tự tóm tắt nền sau mỗi câu trả lời không phải code (code thì chỉ giữ bản file mới nhất, không tóm tắt)
      // Mỗi bên chỉ tóm tắt phần đủ dài chưa xử lý; không chép kết luận giữa hai model.
      if (!summaryRunning86 && $("autoSum").checked && !mediaPlan?.imageOnly && !runCtl?.signal.aborted && !res.some(result => result.status === "fulfilled" && result.value.fatal) && reusedExports.size < res.length) {
        const ok = (r) => r.status === "fulfilled" && !hasCode(r.value.text);
        // Each side has its own facts and conclusions; never copy model A's summary to model B.
        summaryRunning86 = true;
        pendingSum = Promise.allSettled(res.map((r,k) => !reusedExports.has(k) && ok(r) ? summarize(S[k], k ? m2 : m1) : Promise.resolve(false))).finally(() => { summaryRunning86 = false; });
      }
      const cut = res.some((r) => r.status === "fulfilled" && r.value.truncated);
      const bad = res.filter((r) => r.status === "rejected").length;
      const paused = !!runCtl?.signal.aborted;
      const done = mediaPlan?.insertIntoArticle && generated.length && articleDrafts.some(Boolean) ? "Đã chèn " + generated.length + " ảnh trực tiếp vào bài viết." : "Đã hoàn tất.";
      setStatus(paused ? "Đã tạm dừng. Nội dung và ảnh đã hoàn thành được giữ lại." : imageError ? "Đã giữ nội dung hoàn thành. Phần ảnh chưa xong: " + imageError : bad ? "Một model bị lỗi, xem chi tiết trong khung trả lời." : cut ? "Có câu trả lời bị cắt do quá dài. Gõ \"tiếp tục\" để nhận phần còn lại." : done, !paused && !!(imageError || bad || cut));
    } catch (e) {
      lives.forEach((l) => l.stop()); renderChat();
      if (editReq) { $("prompt").value = prompt; $("prompt").focus(); setStatus("Đã dừng. Sửa câu hỏi rồi bấm Gửi."); } else setStatus(e.message, !runCtl?.signal.aborted);
    } finally { editReq = false; setBusy(false); }
  }

  $("pauseBtn").addEventListener("click", () => { if (!runCtl) return; $("pauseBtn").disabled = true; $("pauseBtn").textContent = "Đang dừng…"; runCtl.abort(); });

  $("model2").addEventListener("change", renderChat);

  $("convNew").addEventListener("click", () => { if ($("workspace").classList.contains("busy")) return Toast.notify("Đang trả lời, hãy đợi xong rồi mới tạo cuộc mới.", "warn"); conv = newConv(); convs.unshift(conv); persist(); renderChat(); Toast.notify("Đã tạo cuộc trò chuyện mới", "ok"); });

  $("chatClear").addEventListener("click", () => delConv(conv));

  $("convRen").addEventListener("click", async () => { const t = await Dlg.text("Tên cuộc trò chuyện:", conv.title); if (t && t.trim()) { conv.title = t.trim().slice(0, 80); persist(); Toast.notify("Đã đổi tên cuộc trò chuyện", "ok"); } });

  $("convExpJson").addEventListener("click", () => saveBlob(new Blob([JSON.stringify(conv, null, 2)], { type: "application/json" }), `chat-${conv.id}.json`));

  $("convExpMd").addEventListener("click", () => {
    const [A, B] = conv.sides, both = B.h.length === A.h.length && A.h.length > 0 && A.h.some((m, i) => m.role === "assistant" && B.h[i].model !== m.model);
    const dump = (side) => side.h.map((m) => `### ${m.role === "user" ? "Bạn" : m.model || "Trợ lý"}\n\n${m.text}`).join("\n\n");
    const out = `# ${conv.title}\n\n` + (A.s ? `> Tóm tắt: ${A.s}\n\n` : "") + dump(A) + (both ? `\n\n---\n\n## Model thứ 2\n\n${dump(B)}` : "") + "\n";
    saveBlob(new Blob([out], { type: "text/markdown;charset=utf-8" }), `chat-${conv.id}.md`);
  });

  $("convImp").addEventListener("click", () => $("convFile").click());

  $("convFile").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try {
      const data = JSON.parse(await f.text()), list = (Array.isArray(data) ? data : [data]).filter((c) => c && Array.isArray(c.sides));
      if (!list.length) throw new Error("File không có cuộc trò chuyện nào");
      const fixSide = (x) => { const h = (x && Array.isArray(x.h) ? x.h : []).filter((m) => m && (m.role === "user" || m.role === "assistant")).map((m) => ({ role: m.role, text: String(m.text || ""), model: m.model ? String(m.model) : undefined, artifacts: window.ARKChatImages?.clean(m.artifacts), ...window.ARKChatArtifacts?.cleanMetadata?.(m) })); return { h, s: String((x && x.s) || ""), up: Math.min(Number(x && x.up) || 0, h.length) }; };
      list.forEach((c) => { const n = newConv(); n.title = String(c.title || "Đã nhập").slice(0, 80); n.projectId = cleanProject86(c.projectId); n.conversationRules = cleanRules86(c.conversationRules); n.sides = [fixSide(c.sides[0]), fixSide(c.sides[1])]; convs.unshift(n); conv = n; });
      persist(); renderChat(); setStatus(`Đã nhập ${list.length} cuộc trò chuyện.`);
    } catch (err) { setStatus("Không đọc được file: " + err.message, true); }
  });

  renderChat();

 renderConvList();
