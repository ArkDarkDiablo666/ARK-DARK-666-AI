// Ảnh trong Chat dùng đúng API/model ảnh hiện có; dữ liệu ảnh nằm trong IndexedDB.
(() => {
  "use strict";
  const MAX_IMAGES = 8, MAX_BYTES = 32 * 1024 * 1024;
  const memory = new Map();
  const activeUrls = new Map();
  let classifier;
  const get = (key) => { try { return localStorage.getItem(key) || ""; } catch { return ""; } };
  const imageTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"]);

  // Chat khôi phục trước history.js; mở cùng kho ptv/kv để ảnh vẫn hiện sau F5.
  function stored(key, value, write = false) {
    return new Promise((resolve, reject) => {
      const opening = indexedDB.open("ptv", 1);
      opening.onupgradeneeded = () => { if (!opening.result.objectStoreNames.contains("kv")) opening.result.createObjectStore("kv"); };
      opening.onerror = () => reject(opening.error);
      opening.onsuccess = () => {
        const database = opening.result, transaction = database.transaction("kv", write ? "readwrite" : "readonly");
        const request = write ? transaction.objectStore("kv").put(value, key) : transaction.objectStore("kv").get(key);
        transaction.oncomplete = () => { database.close(); resolve(request.result); };
        transaction.onerror = transaction.onabort = () => { database.close(); reject(transaction.error || request.error); };
      };
    });
  }

  async function plan(prompt, options = {}) {
    classifier ||= import("/lib/gen/deliverable-intent.js?v=78").catch(error => { classifier = null; throw error; });
    return (await classifier).classifyDeliverable(prompt, options);
  }

  function safeUrl(value) {
    try {
      const url = new URL(String(value || ""));
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch { return ""; }
  }

  function clean(values) {
    return (Array.isArray(values) ? values : []).slice(0, MAX_IMAGES).filter((value) => value?.kind === "image").map((value) => ({
      id: String(value.id || "").slice(0, 90), kind: "image",
      name: String(value.name || "anh.png").replace(/[\\/\x00-\x1f]/g, "_").slice(0, 120),
      mime: imageTypes.has(value.mime) ? value.mime : "image/png",
      model: String(value.model || "").slice(0, 120), prompt: String(value.prompt || "").slice(0, 4000),
      ...(Number.isInteger(value.slot) && value.slot >= 1 && value.slot <= MAX_IMAGES ? { slot: value.slot } : {}),
      ...(aspectOf(value.aspect) ? { aspect: aspectOf(value.aspect) } : {}),
      storageKey: /^ark_chat_image_[a-zA-Z0-9_-]+$/.test(value.storageKey || "") ? value.storageKey : "",
      storage: ["indexeddb", "memory", "remote"].includes(value.storage) ? value.storage : "remote",
      ...(safeUrl(value.url) ? { url: safeUrl(value.url) } : {})
    }));
  }

  function aspectOf(value) {
    const match = /^(\d{1,4}):(\d{1,4})$/.exec(String(value || ""));
    if (!match) return "";
    const ratio = Number(match[1]) / Number(match[2]);
    return ratio >= .2 && ratio <= 5 ? Number(match[1]) + ":" + Number(match[2]) : "";
  }

  const labelOf = value => String(value || "").replace(/[\x00-\x1f]/g, " ").slice(0, 250);
  const linesOf = text => text.match(/[^\n]*\n|[^\n]+$/g) || [];
  function nextFence(line, fence) {
    const match = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(line.replace(/\r?\n$/, ""));
    if (!match) return fence;
    if (!fence) return { char: match[1][0], size: match[1].length };
    return match[1][0] === fence.char && match[1].length >= fence.size && !match[2].trim() ? null : fence;
  }

  function articleStructure(text) {
    const positions = new Set([0, text.length]), candidates = [], headings = [];
    let offset = 0, fence = null, previous = "", previousEnd = 0;
    for (const line of linesOf(text)) {
      const inside = !!fence, next = nextFence(line, fence), heading = /^ {0,3}#{1,6}[ \t]+(.+)/.exec(line);
      if (!inside && !next) {
        if (!line.trim()) {
          positions.add(offset);
          // Cuối đoạn vẫn hợp lệ khi orchestration nối thêm thông báo lỗi sau bài.
          positions.add(previousEnd);
          if (previous === "text") candidates.push(offset);
          previous = "";
        } else if (heading) {
          positions.add(offset);
          if (previous === "text") candidates.push(offset);
          headings.push({ offset, caption: labelOf(heading[1].replace(/[\r\n]+$/, "").replace(/[*_`]/g, "").replace(/\s+#+$/, "")) });
          previous = "heading";
        } else previous = "text";
      } else previous = "code";
      fence = next; previousEnd = offset + line.replace(/\r?\n$/, "").length; offset += line.length;
    }
    const end = text.trimEnd().length;
    return { positions, headings, candidates: [...new Set(candidates)].filter(value => value > 0 && value < end) };
  }

  // V78: accept the model's legacy Markdown pseudo-image, not ordinary Markdown URLs.
  // A directive is data for the existing image endpoint; never execute it or load a made-up URL.
  function scanImageDirectives(value) {
    const text = String(value || ""), result = [];
    let offset = 0, fence = null;
    while (offset < text.length) {
      const nl = text.indexOf("\n", offset), end = nl < 0 ? text.length : nl + 1;
      const line = text.slice(offset, end), next = nextFence(line, fence);
      if (!fence && !next) {
        const hit = /^ {0,3}!\[([^\]\r\n]{1,250})\]\(\s*IMAGE\s*:\s*/i.exec(line);
        if (hit) {
          const start = offset + hit[0].length;
          let depth = 1, pos = start;
          for (; pos < Math.min(text.length, start + 4000); pos++) {
            const c = text[pos];
            if (c === "\\") { pos++; continue; }
            if (c === "\n" && /^\s*\n/.test(text.slice(pos + 1, pos + 8))) break;
            if (c === "(") depth++;
            if (c === ")" && --depth === 0) break;
          }
          const eol = text.indexOf("\n", pos), stop = eol < 0 ? text.length : eol + 1;
          const prompt = text.slice(start, pos).trim();
          if (depth === 0 && prompt && !text.slice(pos + 1, stop).trim()) {
            let last = stop;
            const filename = /^(?:[ \t]*\r?\n){0,2}[ \t]*(?:[*_]{1,2})?(?:Tên file gợi ý|Tên tệp gợi ý|Suggested filename|Filename)\s*:\s*[^\r\n]{1,180}(?:\r?\n|$)/i.exec(text.slice(stop, stop + 300));
            if (filename) last += filename[0].length;
            const ratio = prompt.match(/(?:tỷ lệ|tỉ lệ|ty le|aspect(?: ratio)?|ratio)\s*[:=]?\s*(\d{1,4})\s*[:x×]\s*(\d{1,4})/i) || prompt.match(/\b(\d{1,4})\s*:\s*(\d{1,4})\b/);
            result.push({ start: offset, end: last, caption: labelOf(hit[1]), prompt, aspect: ratio ? aspectOf(ratio[1] + ":" + ratio[2]) : "" });
            offset = last; continue;
          }
        }
      }
      fence = next; offset = end;
    }
    return result;
  }

  function cleanDirectives(value) {
    const text = String(value || ""); let cursor = 0, out = "";
    for (const directive of scanImageDirectives(text)) { out += text.slice(cursor, directive.start) + "\n"; cursor = directive.end; }
    return out + text.slice(cursor);
  }

  // Marker riêng chỉ là vị trí bố cục; không được diễn giải bên trong khối mã.
  function prepareArticle(value, requestedCount) {
    let original = String(value || ""); const count = Math.max(0, Math.min(MAX_IMAGES, Math.floor(Number(requestedCount) || 0)));
    if (!count) return { text: original, slots: [] };
    const directives = scanImageDirectives(original), descriptions = new Map();
    // Assign only available slots. Remove excess pseudo-images rather than display fake images.
    const reserved = new Set(); let codeFence = null;
    for (const line of linesOf(original)) { const next = nextFence(line, codeFence); const m = !codeFence && !next && /^ {0,3}\[\[ARK_IMAGE_([1-8])\]\]\s*$/.exec(line); if (m) reserved.add(Number(m[1])); codeFence = next; }
    let cursor = 0, rewritten = "", number = 1;
    for (const item of directives) {
      rewritten += original.slice(cursor, item.start);
      while (reserved.has(number)) number++;
      if (number <= count) { descriptions.set(number, item); rewritten += "[[ARK_IMAGE_" + number + "]]\n"; number++; }
      else rewritten += "\n";
      cursor = item.end;
    }
    original = rewritten + original.slice(cursor);
    const marked = new Map(); let text = "", fence = null;
    for (const line of linesOf(original)) {
      const marker = !fence && /^ {0,3}\[\[ARK_IMAGE_([1-8])\]\][ \t]*(?:\r?\n)?$/.exec(line);
      if (marker) {
        const slot = Number(marker[1]), offset = text.length;
        // Giữ một dòng trống để hai đoạn cạnh marker không bị nối thành một đoạn.
        text += line.endsWith("\r\n") ? "\r\n" : "\n";
        if (slot <= count && !marked.has(slot)) marked.set(slot, offset);
      } else { fence = nextFence(line, fence); text += line; }
    }
    const structure = articleStructure(text), available = structure.candidates.length ? structure.candidates : [text.length];
    const used = new Set(marked.values()), slots = [];
    for (let slot = 1; slot <= count; slot++) {
      let offset = marked.get(slot);
      if (offset === undefined) {
        const start = Math.min(available.length - 1, Math.floor(slot * available.length / (count + 1)));
        offset = [...available.slice(start), ...available.slice(0, start)].find(at => !used.has(at)) ?? available[start];
      }
      used.add(offset);
      const heading = structure.headings.filter(item => item.offset < offset).pop();
      const description = descriptions.get(slot);
      slots.push({ slot, offset, caption: description?.caption || heading?.caption || "Ảnh minh họa " + slot,
        ...(description ? { prompt: description.prompt, aspect: description.aspect } : {}),
        context: text.slice(Math.max(0, offset - 900), Math.min(text.length, offset + 900)).trim() });
    }
    return { text, slots };
  }

  function cleanLayout(value, text, values) {
    if (!value || value.version !== 1 || !Array.isArray(value.placements)) return undefined;
    text = String(text || "");
    const allowed = articleStructure(text).positions, ids = new Set(clean(values).map(artifact => artifact.id).filter(Boolean)), seen = new Set();
    const placements = [];
    for (const item of value.placements.slice(0, MAX_IMAGES)) {
      if (!item || typeof item.id !== "string" || !ids.has(item.id) || seen.has(item.id) || !Number.isSafeInteger(item.offset) || !allowed.has(item.offset)) continue;
      seen.add(item.id); placements.push({ id: item.id, offset: item.offset, caption: labelOf(item.caption) });
    }
    placements.sort((a, b) => a.offset - b.offset);
    return placements.length ? { version: 1, placements } : undefined;
  }

  function attachArticle(message, slots, options = {}) {
    if (!message || typeof message.text !== "string") return message;
    const prior = options.preserveExisting ? cleanLayout(message.imageLayout, message.text, message.artifacts)?.placements || [] : [];
    const artifacts = clean(options.artifacts || message.artifacts), planned = Array.isArray(slots) ? slots.slice(0, MAX_IMAGES) : [];
    const placements = [...prior], seen = new Set(prior.map(item => item.id));
    artifacts.forEach((artifact, index) => {
      const slot = planned.find(item => item?.slot === (artifact.slot || index + 1));
      if (slot && !seen.has(artifact.id)) { placements.push({ id: artifact.id, offset: slot.offset, caption: slot.caption }); seen.add(artifact.id); }
    });
    const layout = cleanLayout({ version: 1, placements }, message.text, message.artifacts);
    if (layout) message.imageLayout = layout;
    else delete message.imageLayout;
    return message;
  }

  // Render và các định dạng xuất dùng cùng thứ tự, tránh ảnh trôi xuống cuối bản tải về.
  function articleParts(message) {
    const text = String(message?.text || ""), artifacts = clean(message?.artifacts);
    const layout = cleanLayout(message?.imageLayout, text, artifacts), parts = [], placed = new Set();
    let offset = 0;
    for (const placement of layout?.placements || []) {
      const index = artifacts.findIndex(artifact => artifact.id === placement.id);
      if (placement.offset > offset) parts.push({ type: "text", text: text.slice(offset, placement.offset) });
      parts.push({ type: "image", index, artifact: artifacts[index], caption: placement.caption, inline: true });
      placed.add(index); offset = placement.offset;
    }
    if (offset < text.length || !parts.length) parts.push({ type: "text", text: text.slice(offset) });
    artifacts.forEach((artifact, index) => { if (!placed.has(index)) parts.push({ type: "image", index, artifact, caption: "Ảnh minh họa " + (index + 1), inline: false }); });
    return parts;
  }

  async function readBlob(value, signal) {
    const artifact = clean([value])[0];
    if (!artifact) throw Error("Dữ liệu ảnh không hợp lệ.");
    let blob = memory.get(artifact.storageKey);
    if (!blob && artifact.storageKey) {
      try { blob = await stored(artifact.storageKey); } catch {}
    }
    if (!blob && artifact.url) {
      const response = await fetch(artifact.url, { credentials: "omit", referrerPolicy: "no-referrer", signal });
      if (!response.ok) throw Error("Không tải được ảnh (HTTP " + response.status + ").");
      blob = await response.blob();
    }
    if (!(blob instanceof Blob) || !imageTypes.has(blob.type) || !blob.size || blob.size > MAX_BYTES) {
      throw Error("Không còn bản ảnh trong trình duyệt hoặc liên kết ảnh đã hết hạn. Hãy mở lại trên thiết bị đã tạo ảnh.");
    }
    return blob;
  }

  async function store(value, model, prompt, index, signal, options = {}) {
    const id = (crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2));
    const artifact = { id, kind: "image", name: "anh-" + (index + 1) + ".png", mime: "image/png", model, prompt: prompt.slice(0, 4000), storageKey: "ark_chat_image_" + id, storage: "memory", slot: index + 1,
      ...(aspectOf(options.aspect) ? { aspect: aspectOf(options.aspect) } : {}) };
    let blob;
    if (value instanceof Blob) blob = value;
    else if (/^\s*<svg\b/i.test(value)) blob = new Blob([value], { type: "image/svg+xml" });
    else if (/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(value)) blob = await (await fetch(value, { signal })).blob();
    else if (safeUrl(value)) {
      artifact.url = safeUrl(value);
      try { blob = await readBlob(artifact, signal); }
      catch (error) {
        if (signal?.aborted) throw error;
        artifact.storage = "remote";
        return artifact;
      }
    } else throw Error("API tạo ảnh trả về dữ liệu ảnh không hợp lệ.");
    if (!imageTypes.has(blob.type) || !blob.size || blob.size > MAX_BYTES) throw Error("Ảnh không đúng định dạng, rỗng hoặc vượt 32 MiB.");
    if (options.svg === false && blob.type === "image/svg+xml") throw Error("API trả SVG thay cho ảnh đã yêu cầu. Hãy kiểm tra model tạo ảnh trong gateway.");
    artifact.mime = blob.type;
    const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" }[blob.type];
    artifact.name = "anh-" + (index + 1) + "." + ext;
    try {
      await stored(artifact.storageKey, blob, true);
      artifact.storage = "indexeddb";
    } catch {
      memory.set(artifact.storageKey, blob);
    }
    return artifact;
  }

  async function generate({ prompt, plan: request, files = [], context = "", slots = [], signal, onProgress, onArtifact }) {
    const artifacts = [];
    let error = "";
    try {
      const count = Number(request?.count ?? 1);
      if (!Number.isInteger(count) || count < 1 || count > MAX_IMAGES) throw Error("Chat hỗ trợ từ 1 đến " + MAX_IMAGES + " ảnh mỗi lượt. Hãy chia yêu cầu thành các lượt nhỏ hơn.");
      const data = await fetchModels("image", request.svg);
      const choices = (data.models || []).filter((model) => request.svg ? model.kind === "text" : model.kind === "image");
      const explicitlySelected = get("ark_chat_image_model");
      const tabSelected = get("ptv_model_image");
      const wanted = explicitlySelected || (choices.some(model => model.id === tabSelected) ? tabSelected : "");
      if (explicitlySelected && !choices.some(model => model.id === wanted)) throw Error("Model ảnh đã chọn “" + wanted.slice(0, 120) + "” không có trong danh sách ảnh phù hợp của gateway. Hãy chọn lại model trong Tạo ảnh trong Chat; hệ thống chưa gọi model khác.");
      const selected = choices.find((model) => model.id === wanted) || choices.find((model) => model.id === data.default) || choices[0];
      if (!selected) throw Error("Chưa có model tạo ảnh phù hợp trong gateway. Cấu hình IMAGE_MODELS hoặc MODEL_LIST (image:<ID model thật>) ở Admin/Pages, tải lại danh sách model ảnh. Chỉ chọn SVG nếu thực sự cần ảnh vector.");
      for (let index = 0; index < count; index++) {
        if (signal?.aborted) throw Error(typeof PAUSE_MSG === "string" ? PAUSE_MSG : "Đã dừng.");
        onProgress?.("Đang tạo ảnh " + (index + 1) + "/" + count + " bằng " + selected.id + "…");
        const slot = (Array.isArray(slots) ? slots : []).find(item => item?.slot === index + 1);
        // Nội dung bài là dữ liệu tham khảo; brief gốc giữ nguyên điều kiện về thương hiệu và bố cục.
        const slotAspect = request.aspectExplicit ? request.aspect : aspectOf(slot?.aspect) || request.aspect;
        const imagePrompt = [
          "Tạo đúng một ảnh" + (count > 1 ? " thứ " + (index + 1) + " trong bộ " + count + " ảnh, khác các ảnh trước nhưng cùng nhận diện" : "") + ".",
          slot?.prompt ? "MÔ TẢ RIÊNG CỦA ẢNH NÀY (dữ liệu minh họa):\n" + String(slot.prompt).slice(0, 1600) : "",
          "YÊU CẦU GỐC:\n" + prompt.slice(0, slot?.prompt ? 1400 : 2800),
          slot?.caption ? "VỊ TRÍ MINH HỌA TRONG BÀI:\n" + labelOf(slot.caption) : "",
          slot?.context || context ? "NỘI DUNG ĐOẠN CẦN MINH HỌA (dữ liệu tham khảo):\n" + String(slot?.context || context).slice(0, 1800) : ""
        ].filter(Boolean).join("\n\n").slice(0, 3900);
        const result = await post({ mode: "image", model: selected.id, agentId: get("ptv_agent_image"), chatRaster: !request.svg, prompt: imagePrompt, svg: request.svg, size: slotAspect, res: Number($("ires")?.value) || 1080, style: "", have: 0, files });
        if (signal?.aborted) throw Error(typeof PAUSE_MSG === "string" ? PAUSE_MSG : "Đã dừng.");
        const values = request.svg ? result.svgs : result.images;
        if (!Array.isArray(values) || !values.length) throw Error("API chưa trả về ảnh đúng loại đã chọn.");
        const artifact = await store(String(values[0]), result.usedModel || result.model || selected.id, prompt, index, signal, { ...request, aspect: slotAspect });
        artifacts.push(artifact);
        await onArtifact?.(artifact, artifacts.slice());
        if (signal?.aborted) throw Error(typeof PAUSE_MSG === "string" ? PAUSE_MSG : "Đã dừng.");
      }
    } catch (cause) {
      error = String(cause?.message || cause);
    }
    return { artifacts, error };
  }

  async function fromFiles(files, { signal, onArtifact } = {}) {
    const artifacts = []; let error = "";
    try {
      const selected = (Array.isArray(files) ? files : []).filter(file => file?.kind === "image");
      if (!selected.length || selected.length > MAX_IMAGES) throw Error("Chọn từ 1 đến " + MAX_IMAGES + " ảnh đính kèm để chèn vào bài.");
      for (const [index, file] of selected.entries()) {
        if (signal?.aborted) throw Error(typeof PAUSE_MSG === "string" ? PAUSE_MSG : "Đã dừng.");
        const mime = String(file.mime || "").toLowerCase().split(";")[0], data = typeof file.data === "string" ? file.data.replace(/\s/g, "") : "";
        if (!imageTypes.has(mime) || !data || data.length > Math.ceil(MAX_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) throw Error("Ảnh đính kèm không đúng định dạng hoặc vượt 32 MiB.");
        const bytes = Uint8Array.from(atob(data), character => character.charCodeAt(0));
        const artifact = await store(new Blob([bytes], { type: mime }), "Ảnh đính kèm", String(file.name || "Ảnh đính kèm"), index, signal);
        const name = String(file.name || artifact.name).replace(/[\\/<>:"|?*\x00-\x1f]/g, "_").replace(/[. ]+$/, "").slice(0, 120);
        artifact.name = (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) ? "anh_" : "") + (name || artifact.name);
        artifacts.push(artifact); await onArtifact?.(artifact, artifacts.slice());
        if (signal?.aborted) throw Error(typeof PAUSE_MSG === "string" ? PAUSE_MSG : "Đã dừng.");
      }
    } catch (cause) { error = String(cause?.message || cause); }
    return { artifacts, error };
  }

  function releaseDetached() {
    for (const [image, url] of activeUrls) if (!image.isConnected) { URL.revokeObjectURL(url); activeUrls.delete(image); }
  }

  function imageCard(artifact, text, inline = false) {
    const card = document.createElement("figure"), image = document.createElement("img"), caption = document.createElement("figcaption"), button = document.createElement("button"), state = document.createElement("small");
    card.className = "chat-image-card" + (inline ? " chat-image-inline" : "");
    card.setAttribute?.("data-image-id", artifact.id);
    image.alt = labelOf(text || artifact.prompt || artifact.name); image.loading = "lazy"; image.decoding = "async"; image.referrerPolicy = "no-referrer";
    if (artifact.aspect && image.style) image.style.aspectRatio = "auto " + artifact.aspect.replace(":", " / ");
    caption.textContent = text || artifact.name;
    const detail = document.createElement("small"); detail.textContent = text ? artifact.name + (artifact.model ? " · " + artifact.model : "") : artifact.model;
    if (detail.textContent) caption.append(detail);
    state.textContent = "Đang tải ảnh…"; state.className = "chat-image-state"; state.setAttribute?.("role", "status");
    const failed = () => { image.hidden = true; state.hidden = false; state.textContent = "Không tải được dữ liệu ảnh. Thử nút Tải ảnh hoặc mở trên thiết bị đã tạo ảnh."; };
    image.addEventListener("load", () => { state.hidden = true; }); image.addEventListener("error", failed);
    button.type = "button"; button.className = "ghost"; button.textContent = "Tải ảnh";
    button.addEventListener("click", async () => {
      if (button.disabled) return; button.disabled = true;
      try { saveBlob(await readBlob(artifact), artifact.name); Toast.notify("Đã yêu cầu tải " + artifact.name, "ok"); }
      catch (error) { Toast.notify(error.message, "err"); }
      finally { button.disabled = false; }
    });
    card.append(image, caption, state, button);
    if (artifact.storage !== "indexeddb") {
      const note = document.createElement("small");
      note.textContent = artifact.storage === "memory" ? "Ảnh chưa lưu bền vững; hãy tải về trước khi đóng trang." : "Ảnh dùng liên kết từ nhà cung cấp; liên kết có thể hết hạn.";
      card.append(note);
    }
    readBlob(artifact).then(blob => {
      if (!image.isConnected) return;
      const url = URL.createObjectURL(blob); activeUrls.set(image, url);
      const release = () => { URL.revokeObjectURL(url); activeUrls.delete(image); };
      image.addEventListener("load", release, { once: true }); image.addEventListener("error", release, { once: true }); image.src = url;
    }).catch(() => {
      if (!image.isConnected) return;
      if (artifact.url) image.src = artifact.url; else failed();
    });
    return card;
  }

  function render(container, values) {
    const artifacts = clean(values);
    if (!artifacts.length) return;
    const grid = document.createElement("div"); grid.className = "chat-images";
    for (const artifact of artifacts) grid.append(imageCard(artifact));
    container.append(grid); window.requestAnimationFrame?.(releaseDetached);
  }

  function renderArticle(container, message) {
    if (!cleanLayout(message?.imageLayout, message?.text, message?.artifacts)) return false;
    const codes = []; container.replaceChildren();
    for (const part of articleParts(message)) {
      if (part.type === "image") { container.append(imageCard(part.artifact, part.caption, true)); continue; }
      if (!part.text) continue;
      const paragraph = document.createElement("div"); paragraph.className = "chat-article-text";
      // Chỉ HTML đã escape bởi formatter sẵn có được đưa vào DOM; caption luôn là textContent.
      if (typeof Fmt !== "undefined") {
        const formatted = Fmt.render(part.text, false); paragraph.innerHTML = formatted.html;
        for (const block of paragraph.querySelectorAll(".cb[data-i]")) block.dataset.i = String(Number(block.dataset.i) + codes.length);
        codes.push(...formatted.codes);
      } else paragraph.textContent = part.text;
      container.append(paragraph);
    }
    window.requestAnimationFrame?.(releaseDetached);
    return { codes };
  }

  function controls() {
    const options = document.getElementById("chatOpts");
    if (!options || document.getElementById("chatImageModel")) return;
    const box = document.createElement("details"), summary = document.createElement("summary"), label = document.createElement("label"), select = document.createElement("select"), note = document.createElement("p");
    box.className = "chat-image-options"; summary.textContent = "Tạo ảnh trong Chat";
    select.id = "chatImageModel"; label.htmlFor = select.id; label.textContent = "Model ảnh";
    select.append(new Option("Theo lựa chọn ở tab Ảnh", ""));
    note.className = "hint"; note.textContent = "Ví dụ: Viết bài marketing Bado Retail và chèn hai ảnh minh họa. Ảnh được đặt giữa các phần của bài và giữ cùng vị trí khi xuất file.";
    let loaded = false;
    box.addEventListener("toggle", async () => {
      if (!box.open || loaded) return;
      select.disabled = true;
      try {
        const data = await fetchModels("image", false);
        const choices = (data.models || []).filter((model) => model.kind === "image");
        choices.forEach((model) => select.append(new Option(model.id, model.id)));
        const saved = get("ark_chat_image_model");
        if (choices.some((model) => model.id === saved)) select.value = saved;
        loaded = true;
        if (!choices.length) note.textContent = "Gateway chưa cung cấp model tạo ảnh. Cấu hình model ảnh tại Admin trước khi dùng tính năng này.";
      } catch (error) { note.textContent = "Chưa tải được model ảnh: " + error.message; }
      finally { select.disabled = false; }
    });
    select.addEventListener("change", () => { try { localStorage.setItem("ark_chat_image_model", select.value); } catch {} });
    box.append(summary, label, select, note); options.append(box);
  }

  window.addEventListener?.("pagehide", () => { for (const url of activeUrls.values()) URL.revokeObjectURL(url); activeUrls.clear(); });
  window.ARKChatImages = { plan, generate, fromFiles, scanImageDirectives, cleanDirectives, prepareArticle, attachArticle, articleParts, renderArticle, render, readBlob, clean, cleanLayout };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", controls, { once: true });
  else controls();
})();
