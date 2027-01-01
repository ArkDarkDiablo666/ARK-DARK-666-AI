// Tệp đính kèm, đọc PDF ở trình duyệt, thư viện file bền vững (lưu trong trình duyệt qua nhiều lần upload).
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ================= Mở rộng: Chat, Ảnh, 3D, tệp đính kèm =================
  let attach = [], chatHist = [], lastSvg = "";

  const TEXT_EXT = /\.(txt|md|json|csv|tsv|xml|html?|css|jsx?|tsx?|py|java|c|h|cpp|cs|go|rs|php|rb|sql|sh|ps1|ya?ml|toml|ini|log|svg|kt|swift|vue|env|conf|sol)$/i;

  const ALL = ["Chat", "Image", "Video", "Code"];

  const limits88 = () => window.ARK88Policy?.current() || {batchFiles:20,pendingFiles:60,fileMiB:8,requestMiB:64};
  let ark88Uploading=false;
  const validate88 = entries => {if(entries.length>limits88().pendingFiles)throw Error("Danh sách file vượt giới hạn.");return window.ARK88Policy?.validate(entries);};
  function stageEntries88(entries){const next=attach.slice();for(const f of entries){const i=next.findIndex(a=>libKey(a.name)===libKey(f.name));if(i<0)next.push(f);else next[i]=f;}validate88(next);attach.splice(0,attach.length,...next);}

  // Máy chủ báo đã dùng model khác (model được chọn bị lỗi): đổi luôn ô chọn model cho khớp, người dùng không cần làm gì.
  function autoSwitch(sel, id, avoid) {
    const s = $(sel);
    if (!id || s.value === id || id === avoid || ![...s.options].some((o) => o.value === id)) return;
    const old = s.value;
    s.value = id; s.dispatchEvent(new Event("change")); syncCombo();
    Toast.notify(`Model ${old || "đã chọn"} đang lỗi, đã tự chuyển sang ${id}.`, "warn");
  }

  const abortMsg = (e) => (e && e.name === "AbortError" ? new Error(PAUSE_MSG) : e);

  const post = async (body) => { try { return await post0(body); } catch (e) { throw abortMsg(e); } };

  const post0 = async (body) => {
    const go = body.mode === "models" ? fetch : fetchGen;   // danh sách model không cần đăng nhập: tải sẵn từ lúc mở trang
    const res = await go("/api/generate", { method: "POST", signal: runCtl && runCtl.signal, headers: { "Content-Type": "application/json", "x-google-id": localStorage.getItem("ptv_gid") || "" }, body: JSON.stringify({ model: $("model").value, agentId: ($("agentSel") && $("agentSel").value) || "", ...body }) });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && data.error === "Chưa đăng nhập") openLogin("Vui lòng đăng nhập Google để tiếp tục.");
    if (!res.ok) throw new Error((data.error || "Có lỗi xảy ra") + (data.detail ? ": " + String(data.detail).slice(0, 700) : ""));
    if (data.usedModel && (!body.model || body.model === $("model").value)) autoSwitch("model", data.usedModel);
    return data;
  };

  const readAs = (f, how) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r[how](f); });

  async function shrink(f) {
    const img = await createImageBitmap(f);
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.88).split(",")[1];
  }

  // ----- Thư viện file: lưu bền vững trong trình duyệt (IndexedDB, dùng chung DB "ptv" với history.js), -----
  // ----- khác với `attach` (chỉ là danh sách file đang chờ gửi kèm tin nhắn TIẾP THEO). -----
  // Mỗi file được khoá theo TÊN: upload lại đúng tên cũ sẽ CẬP NHẬT nội dung tại chỗ, không tạo bản trùng.
  let fileLib = {};   // { [tên file]: { kind, name, mime, data, text, size, updatedAt } }

  const libKey = (name) => String(name || "").trim().replace(/\s+/g, " ");

  const LIB_MAX = 300;   // trần tổng số file trong thư viện (khác với BATCH_LIMIT là trần MỖI LẦN upload); vượt trần thì bỏ bản cũ nhất

  async function loadLib() {
    try {
      if (typeof idbGet !== "function") return;   // history.js chưa nạp (không nên xảy ra, nhưng không để vỡ trang)
      const saved = await idbGet("fileLib");
      if (saved && typeof saved === "object") fileLib = {...saved,...fileLib};
    } catch (e) { console.warn("Không đọc được thư viện file:", e); }
    renderLib();
  }

  function saveLib() {
    if (typeof idbSet !== "function") return;
    idbSet("fileLib", fileLib).catch((e) => console.warn("Không lưu được thư viện file:", e));
  }

  // true nếu đây là bản CẬP NHẬT (tên đã có trong thư viện), false nếu là file mới.
  function upsertLib(entry) {
    const k = libKey(entry.name);
    const existed = Object.hasOwn(fileLib, k);
    fileLib[k] = { kind: entry.kind, name: entry.name, mime: entry.mime || "", data: entry.data || "", text: entry.text || "", size: (entry.data || "").length, updatedAt: Date.now() };
    const keys = Object.keys(fileLib);
    if (keys.length > LIB_MAX) {
      keys.sort((a, b) => fileLib[a].updatedAt - fileLib[b].updatedAt);
      for (const old of keys.slice(0, keys.length - LIB_MAX)) delete fileLib[old];
    }
    return existed;
  }

  function removeFromLib(name) {
    delete fileLib[libKey(name)];
    saveLib(); renderLib();
    window.ARKUserAudit?.('ui.library_file_deleted',{files:1}); // ARK_ACTIVITY_V4_FILES
  }

  const libDataUrl = (e) => `data:${e.mime || "image/jpeg"};base64,${e.data}`;

  // Hộp xem nội dung, dùng chung cho mọi loại file. Ảnh: dùng lại zoomImg() đã có (image-mode.js).
  // Text/PDF: hộp riêng, có nút Sửa cho file text (sửa xong lưu đè lên chính file đó, không tạo file mới).
  function openLibViewer(name) {
    const e = fileLib[libKey(name)];
    if (!e) return;
    if (e.kind === "image") { zoomImg(libDataUrl(e)); return; }

    document.getElementById("libViewBox")?.remove();
    const box = document.createElement("div"); box.id = "libViewBox";
    box.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px";
    const panel = document.createElement("div");
    panel.style.cssText = "background:var(--bg,#1c1c1e);color:inherit;max-width:720px;width:100%;max-height:80vh;display:flex;flex-direction:column;border-radius:10px;overflow:hidden";
    const head = document.createElement("div");
    head.style.cssText = "display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid rgba(128,128,128,.3)";
    const title = document.createElement("b"); title.textContent = e.name; title.style.cssText = "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    head.appendChild(title);
    const close = () => box.remove();
    const body = document.createElement("div");
    body.style.cssText = "overflow:auto;padding:16px;flex:1";

    const content = e.kind === "pdf" ? (e.text || "(PDF không tách được chữ, chỉ lưu bản gốc để model đọc trực tiếp)") : e.data;

    if (e.kind === "text") {
      const editBtn = document.createElement("button"); editBtn.type = "button"; editBtn.className = "ghost"; editBtn.textContent = "✎ Sửa";
      head.appendChild(editBtn);
      const pre = document.createElement("pre"); pre.textContent = content; pre.style.cssText = "white-space:pre-wrap;word-break:break-word;margin:0;font-size:13px";
      body.appendChild(pre);
      editBtn.addEventListener("click", () => {
        body.textContent = "";
        const ta = document.createElement("textarea"); ta.value = content;
        ta.style.cssText = "width:100%;min-height:50vh;font-family:monospace;font-size:13px;box-sizing:border-box";
        const saveBtn = document.createElement("button"); saveBtn.type = "button"; saveBtn.className = "primary"; saveBtn.textContent = "Lưu";
        saveBtn.style.cssText = "margin-top:8px";
        saveBtn.addEventListener("click", () => {
          // Sửa nội dung TẠI CHỖ: cùng tên file, chỉ thay data, không tạo bản mới, không nhân đôi trong thư viện.
          upsertLib({ kind: "text", name: e.name, data: ta.value });
          saveLib(); renderLib();
          // Nếu file này đang được đính kèm cho tin nhắn sắp gửi, cập nhật luôn bản đang chờ gửi.
          const staged = attach.find((a) => a.kind === "text" && libKey(a.name) === libKey(e.name));
          if (staged) staged.data = ta.value;
          Toast.notify(`Đã cập nhật nội dung "${e.name}"`, "ok");
          close();
        });
        body.append(ta, document.createElement("br"), saveBtn);
      });
    } else {
      const pre = document.createElement("pre"); pre.textContent = content; pre.style.cssText = "white-space:pre-wrap;word-break:break-word;margin:0;font-size:13px";
      body.appendChild(pre);
    }

    const x = document.createElement("button"); x.type = "button"; x.className = "ghost"; x.textContent = "✕"; x.addEventListener("click", close);
    head.appendChild(x);
    box.addEventListener("click", (ev) => { if (ev.target === box) close(); });
    document.addEventListener("keydown", function esc(ev) { if (ev.key === "Escape") { close(); document.removeEventListener("keydown", esc); } });
    panel.append(head, body); box.appendChild(panel); document.body.appendChild(box);
  }

  // Đính kèm một file đã có sẵn trong thư viện vào tin nhắn SẮP gửi, không cần tải lại từ máy.
  function attachFromLib(name) {
    const e = fileLib[libKey(name)];
    if (!e) return;
    if (attach.some((a) => libKey(a.name) === libKey(name))) { Toast.notify(`"${name}" đã có trong danh sách đính kèm.`, "info"); return; }
    try{stageEntries88([{ kind: e.kind, name: e.name, mime: e.mime, data: e.data, text: e.text }]);}catch(err){Toast.notify(err.message,"err");return;}
    renderAttach();
    Toast.notify(`Đã thêm "${name}" vào tin nhắn sắp gửi.`, "ok");
  }

  function renderLib() {
    const box = $("libList");
    if (!box) return;   // index.html chưa có khung thư viện: bỏ qua, không làm vỡ trang
    box.textContent = "";
    const names = Object.keys(fileLib).filter(k => !fileLib[k]?.generated).sort((a, b) => fileLib[b].updatedAt - fileLib[a].updatedAt);
    names.forEach((k) => {
      const e = fileLib[k];
      const chip = document.createElement("span"); chip.className = "chip"; chip.style.cssText = "display:inline-flex;align-items:center;gap:4px;cursor:default";
      const view = document.createElement("button"); view.type = "button"; view.style.cssText = "all:unset;cursor:pointer";
      view.textContent = `${e.kind === "image" ? "🖼" : e.kind === "pdf" ? "📄" : "📝"} ${e.name}`;
      view.title = "Bấm để xem nội dung";
      view.addEventListener("click", () => openLibViewer(e.name));
      const add = document.createElement("button"); add.type = "button"; add.textContent = "＋"; add.title = "Đính kèm vào tin nhắn sắp gửi";
      add.style.cssText = "all:unset;cursor:pointer;opacity:.7";
      add.addEventListener("click", () => attachFromLib(e.name));
      const del = document.createElement("button"); del.type = "button"; del.textContent = "✕"; del.title = "Xoá khỏi thư viện";
      del.style.cssText = "all:unset;cursor:pointer;opacity:.7";
      del.addEventListener("click", () => removeFromLib(e.name));
      chip.append(view, add, del);
      box.appendChild(chip);
    });
    if ($("libEmpty")) $("libEmpty").hidden = names.length > 0;
    if ($("libBox")) $("libBox").hidden = false;
    renderGeneratedCodeFiles();   // luôn hiện khung (kể cả rỗng) một khi script đã chạy, nếu khung có mặt trong trang
  }

  // ARK_GENERATED_FILE_LIBRARY_V1
  // Generated files are stored separately from user uploads (AI/<project>/<path>),
  // but use the existing persisted fileLib and its view/attach/delete behavior.
  function renderGeneratedCodeFiles() {
    const parent = $("libBox") || document.querySelector(".side");
    if (!parent) return;
    let box = $("arkGeneratedCodeFilesV1");
    if (!box) {
      box = document.createElement("section");
      box.id = "arkGeneratedCodeFilesV1";
      box.style.cssText = "margin:12px 0;display:grid;gap:8px;min-width:0";
      // Reuse an existing 'File AI đã tạo' heading if a newer UI provided one.
      const existingHeading = [...document.querySelectorAll(".side label,.side strong,.side h3,.side h4")]
        .find(el => el.textContent.trim() === "File AI đã tạo");
      if (!existingHeading) {
        const heading = document.createElement("strong");
        heading.textContent = "File AI đã tạo";
        heading.style.cssText = "font-size:13px;color:var(--ink,#f4f1f1)";
        box.appendChild(heading);
      }
      const items = document.createElement("div");
      items.className = "ark-generated-items";
      items.style.cssText = "display:grid;gap:7px;max-height:250px;overflow:auto;scrollbar-width:thin";
      box.appendChild(items);
      if (existingHeading) existingHeading.insertAdjacentElement("afterend", box);
      else parent.appendChild(box);
    }
    const keys = Object.keys(fileLib).filter(k => fileLib[k]?.generated);
    keys.sort((a, b) => (fileLib[b].updatedAt || 0) - (fileLib[a].updatedAt || 0));
    box.hidden = !keys.length;
    box.style.display = keys.length ? "grid" : "none";
    const items = box.querySelector(".ark-generated-items");
    items.replaceChildren();
    for (const key of keys) {
      const f = fileLib[key];
      const row = document.createElement("div");
      row.style.cssText = "display:flex;gap:5px;align-items:center;min-width:0;padding:5px 7px;border:1px solid var(--line,#333);border-radius:9px;background:var(--raise,#1b1b20)";
      const label = document.createElement("button");
      label.type = "button"; label.title = "Xem nội dung";
      label.textContent = "📄 " + (f.sourcePath || f.name);
      label.style.cssText = "min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:none;border:0;color:inherit;text-align:left;cursor:pointer;font:inherit;font-size:11px";
      label.addEventListener("click", () => openLibViewer(key));
      const down = document.createElement("button");
      down.type = "button"; down.textContent = "↓";
      down.title = "Tải file AI"; down.setAttribute("aria-label", "Tải file " + f.sourcePath);
      const del = document.createElement("button");
      del.type = "button"; del.textContent = "×";
      del.title = "Xóa file AI khỏi thư viện"; del.setAttribute("aria-label", "Xóa file " + f.sourcePath);
      for (const btn of [down, del]) {
        btn.style.cssText = "border:0;border-radius:6px;cursor:pointer;background:transparent;color:var(--ink,#f4f1f1);padding:4px 6px;font:600 15px system-ui";
      }
      down.addEventListener("click", () => {
        const blob = new Blob([f.data || ""], {type: /\.ipynb$/i.test(f.sourcePath) ? "application/x-ipynb+json" : "text/plain;charset=utf-8"});
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = String(f.sourcePath || "file.txt").split("/").pop();
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      });
      del.addEventListener("click", () => removeFromLib(key));
      row.append(label, down, del); items.appendChild(row);
    }
  }
  window.ARKGeneratedCodeLibrary = {
    register(list, opts = {}) {
      if (!Array.isArray(list)) return 0;
      const projectId = String(opts.projectId || "code").replace(/[^\w-]/g, "_").slice(0, 64);
      const projectName = String(opts.projectName || "Dự án Code").slice(0, 80);
      let count = 0;
      for (const f of list.slice(0, 150)) {
        const path = String(f?.path || "").replace(/\\/g, "/").replace(/^\/+/, "");
        if (!path || path.split("/").includes("..") || typeof f.content !== "string") continue;
        const key = `AI/${projectId}/${path}`;
        // Different namespace => never overwrite a file the user uploaded.
        upsertLib({kind: "text", name: key, data: f.content});
        fileLib[libKey(key)].generated = true;
        fileLib[libKey(key)].sourcePath = path;
        fileLib[libKey(key)].projectName = projectName;
        count++;
      }
      if (count) { saveLib(); renderLib(); }
      return count;
    }
  };

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',loadLib,{once:true});else queueMicrotask(loadLib);

  // ----- Đọc PDF ở trình duyệt: tách chữ (mọi model dùng được qua bản chữ), -----
  // ----- và nếu PDF gần như không có chữ (đề dạng ảnh/scan), chụp từng trang thành ảnh để model có vision cũng "nhìn" được. -----
  let pdfjsReady = null;

  function loadPdfjs() {
    if (pdfjsReady) return pdfjsReady;
    pdfjsReady = new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      s.onload = () => { try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; ok(window.pdfjsLib); } catch (e) { no(e); } };
      s.onerror = () => no(new Error("Không tải được thư viện đọc PDF"));
      document.head.appendChild(s);
    });
    return pdfjsReady;
  }

  async function readPdf(f, base64) {
    const out = { text: "", images: [] };
    try {
      const pdfjsLib = await loadPdfjs();
      const doc = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
      const n = doc.numPages;   // không giới hạn số trang
      let text = "";
      for (let i = 1; i <= n; i++) { const tc = await (await doc.getPage(i)).getTextContent(); text += tc.items.map((it) => it.str).join(" ") + "\n"; }
      out.text = text.trim().slice(0, 500000);   // không giới hạn số trang: chỉ chặn ở mức rất cao để khỏi treo trình duyệt với file cực lớn
      // Chữ tách được quá ít so với số trang: nhiều khả năng đề là ảnh chụp/scan, không có lớp chữ -> chụp từng trang thành ảnh
      if (out.text.replace(/\s/g, "").length < n * 40) {
        const m = n;   // không giới hạn số trang
        for (let i = 1; i <= m; i++) {
          // scale/chất lượng vừa đủ đọc chữ, không để nhiều trang làm payload phình quá lớn rồi bị gateway từ chối (502)
          const page = await doc.getPage(i), vp = page.getViewport({ scale: 1.15 });
          const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
          await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
          out.images.push(c.toDataURL("image/jpeg", 0.68).split(",")[1]);
        }
      }
    } catch (e) { /* pdf.js lỗi: vẫn giữ bản PDF gốc để model có hỗ trợ đọc PDF trực tiếp (như Claude) còn dùng được */ }
    return out;
  }

  async function addFiles(list) {
    if(!list.length)return;
    if(ark88Uploading){Toast.notify("Đang đọc lượt file trước.","warn");return;}
    ark88Uploading=true;let t;const owner=typeof browserIdentity==="function"?browserIdentity():null;const sameOwner=()=>typeof browserIdentity!=="function"||owner===browserIdentity();
    try{
      await window.ARK88Policy?.refresh();if(!sameOwner())throw Error("Tài khoản đã thay đổi, hãy chọn lại file.");const lim=limits88();
      if(list.length>lim.batchFiles)throw Error(`Chỉ được chọn tối đa ${lim.batchFiles} file mỗi lần.`);
      t=window.ARKUIV71?.notify(`Đang đọc ${list.length} file…`,"run",0);
      const result=await addFiles0(list,sameOwner);
      const msg=`Đã đọc ${result.ok}/${list.length} file`+(result.errors.length?`. ${result.errors.join("; ").slice(0,600)}`:".");
      if(t)t.finish(msg,result.errors.length?(result.ok?"warn":"err"):"ok");else Toast.notify(msg,result.errors.length?"warn":"ok");
      if(result.ok)window.ARKUserAudit?.('ui.file_attached',{files:result.ok});
    }catch(e){if(t)t.finish(e.message,"err");else Toast.notify(e.message,"err");}finally{ark88Uploading=false;}
  }
  async function addFiles0(list,sameOwner=()=>true) {
    let ok=0;const errors=[];
    for (const f of list) {
      try {
        if(!sameOwner())throw Error("Tài khoản đã thay đổi");const lim=limits88();if(f.size>lim.fileMiB*1048576)throw Error(`vượt ${lim.fileMiB} MiB`);
        let entry=null,extra=[];
        if(f.type.startsWith("image/"))entry={kind:"image",name:f.name||"anh-chup.png",mime:"image/jpeg",data:await shrink(f)};
        else if(f.type==="application/pdf"){
          const b64=(await readAs(f,"readAsDataURL")).split(",")[1],r=await readPdf(f,b64);
          entry={kind:"pdf",name:f.name,data:b64,text:r.text};
          extra=r.images.map((img,i)=>({kind:"image",name:`${f.name} - trang ${i+1}.jpg`,mime:"image/jpeg",data:img}));
        }else if(f.type.startsWith("text/")||TEXT_EXT.test(f.name))entry={kind:"text",name:f.name,data:await readAs(f,"readAsText")};
        else throw Error("định dạng chưa được hỗ trợ ở Chat");
        if(!sameOwner())throw Error("Tài khoản đã thay đổi");stageEntries88([entry,...extra]);for(const e of [entry,...extra])upsertLib(e);ok++;
      }catch(e){errors.push(`${f.name}: ${e.message||"không đọc được"}`);if(!sameOwner())break;}
    }
    if(!sameOwner())throw Error("Tài khoản đã thay đổi; đã dừng lượt đọc file.");saveLib();renderLib();renderAttach();return {ok,errors};
  }

  // ARK_ATTACH_BRIDGE_V6: same source of truth, accessible remove buttons.
  function renderAttach() {
    const box = $("attList");
    if (!box) return;
    box.replaceChildren();
    attach.forEach((a,i)=>{
      const row=document.createElement('div');row.className='ark-att-file';
      const text=document.createElement('span');
      text.textContent=(a.kind==='image'?'Ảnh · ':'Tệp · ')+a.name;
      text.title=a.name;
      const del=document.createElement('button');del.type='button';del.textContent='×';
      del.title='Bỏ file đang chờ (không xóa trong thư viện)';
      del.setAttribute('aria-label','Bỏ file '+a.name);
      del.addEventListener('click',()=>{attach.splice(i,1);renderAttach();window.ARKUserAudit?.('ui.file_removed',{files:1});Toast.notify('Đã bỏ file '+a.name,'info');});
      row.append(text,del);box.append(row);
    });
    window.dispatchEvent(new CustomEvent('ark:attachments-changed',{detail:{count:attach.length}}));
  }
  window.ARKAttachmentAPI={
    stageText:(name,content)=>{
      if(typeof content!=='string'||!content.trim()||content.length>300000||new TextEncoder().encode(content).length>8e6)throw Error('Tệp văn bản cần 1–300.000 ký tự, tối đa 8 MB.');
      if(typeof name!=='string'||!/^ARK-[a-z0-9-]+\.txt$/i.test(name))throw Error('Tên tệp đính kèm không hợp lệ.');
      if(attach.length>=limits88().pendingFiles)throw Error('Danh sách đính kèm đã đủ giới hạn.');
      if(attach.some(a=>libKey(a.name)===libKey(name)))throw Error('Tên tệp đã tồn tại trong lượt Chat.');
      stageEntries88([{kind:'text',name,data:content}]);renderAttach();return name;
    },
    addFiles:async files=>{await addFiles(files);return files.every(f=>attach.some(a=>libKey(a.name)===libKey(f.name)));},
    list:()=>attach.map(a=>({name:a.name,kind:a.kind})),
    remove:(i)=>{
      if(!Number.isInteger(i)||i<0||i>=attach.length)return false;
      attach.splice(i,1);renderAttach();window.ARKUserAudit?.('ui.file_removed',{files:1});return true;
    },
    clear:()=>{attach.splice(0);renderAttach();}
  };

  $("attBtn").addEventListener("click", () => $("attFile").click());

  $("attFile").addEventListener("change", (e) => { addFiles([...e.target.files]); e.target.value = ""; });

  document.addEventListener("paste", (e) => {
    const cb=window.ARKClipboardV90, shell=$("shell");
    if(!cb||!cb.inScope(e,shell,true))return;
    const fs=cb.files(e.clipboardData);if(!fs.length)return;
    e.preventDefault();addFiles(fs.map((f,i)=>cb.named(f,i)));
  });

  ["dragover", "drop"].forEach((ev) => document.querySelector(".side").addEventListener(ev, (e) => { e.preventDefault(); if (ev === "drop") addFiles([...e.dataTransfer.files]); }));