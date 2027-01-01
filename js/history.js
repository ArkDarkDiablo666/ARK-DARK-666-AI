// Lưu kết quả vào IndexedDB và lịch sử các tab.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Lưu kết quả các tab Ảnh / Video / Code / Phim vào IndexedDB (Chat đã tự lưu riêng), F5 vẫn còn -----
  let lastRv = null;   // danh sách video thật đang hiện ở tab Video (bỏ link blob: vì mất sau F5)

  { const _lo = loadScript; loadScript = function (sc, asp) { lastRv = null; return _lo(sc, asp); };
    const _sr = showRealVideo; showRealVideo = function (l) { lastRv = (Array.isArray(l) ? l : [l]).filter((u) => typeof u === "string" && !u.startsWith("blob:")); return _sr(l); }; }

  // V87: never infer ownership of unscoped legacy entries. They remain in IndexedDB for manual recovery.
  const browserIdentity=()=>window.ARKSuiteSession?(window.ARKSuiteSession.user?.email?'admin:'+String(window.ARKSuiteSession.user.email).toLowerCase():null):(window.ARKMemoryIdentity?.current?.()||'guest');
  const idbOwner=(async()=>{if(window.ARKSuiteSession&&!await window.ARKSuiteSession.refresh())return null;return browserIdentity();})();
  const idbScope=async k=>{const owner=await idbOwner;if(!owner||owner!==browserIdentity())throw Error('Phiên trình duyệt đã thay đổi.');return 'ark87:'+encodeURIComponent(owner)+':'+k;};
  let idbPromise;
  const idbOpen = () => idbPromise||(idbPromise=new Promise((ok,no)=>{const r=indexedDB.open('ptv',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('kv'))r.result.createObjectStore('kv');};r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();idbPromise=null;};ok(r.result);};r.onerror=()=>no(r.error);}).catch(e=>{idbPromise=null;throw e;}));
  const idbGet=async k=>{const key=await idbScope(k),db=await idbOpen();await idbScope(k);return new Promise((ok,no)=>{const q=db.transaction('kv').objectStore('kv').get(key);q.onsuccess=async()=>{try{await idbScope(k);ok(q.result);}catch(e){no(e);}};q.onerror=()=>no(q.error);});};
  const idbSet=async(k,v)=>{const key=await idbScope(k),db=await idbOpen();await idbScope(k);return new Promise((ok,no)=>{const tx=db.transaction('kv','readwrite');tx.objectStore('kv').put(v,key);tx.oncomplete=()=>ok();tx.onerror=()=>no(tx.error);});};
  async function verifyBrowserIdentity(){if(await idbOwner!==browserIdentity())location.reload();}
  for(const event of ['ark:login','ark:logout','ark:admin-suite-identity'])window.addEventListener(event,verifyBrowserIdentity);
  window.addEventListener('storage',event=>{if(!window.ARKSuiteSession&&['ptv_gid','ptv_gexp','ptv_guser'].includes(event.key))void verifyBrowserIdentity();});

  const noBlob = (k, v) => (typeof v === "string" && v.startsWith("blob:") ? "" : v);

  // ----- Lịch sử cho Ảnh / Code / Video / Phim giống Chat: nhiều mục, bấm để mở lại, đổi tên, xoá -----
  const HT = ["image", "code", "video", "film"], TAB_LABEL = { image: "Ảnh", code: "Code", video: "Video", film: "Phim" };

  const H = { image: [], code: [], video: [], film: [] }, cur = { image: null, code: null, video: null, film: null };

  const lastPrompt = { image: "", code: "", video: "", film: "" }, hs = new Map(), detachedS = {};

  let stateReady = false, histDirty = false;

  const histBusy = () => $("workspace").classList.contains("busy") || $("filmPane").classList.contains("fbusy");

  const busyNote = () => Toast.notify("Đang tạo, hãy đợi xong rồi mới mở hoặc xoá mục khác.", "warn");

  const hid = () => "h" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

  const tryDo = (fn) => { try { fn(); } catch (e) { console.warn("Lịch sử:", e); } };

  const tabPrompt = (t) => t === "film" ? ($("fIdea").value || $("fPicIdea").value || lastPrompt.film) : ((mode === t ? $("prompt").value : "") || lastPrompt[t]);

  const isEmptyTab = (t) => t === "image" ? !imgs.length : t === "code" ? !(files.length || projects.some((p) => p.files.length)) : t === "video" ? !script && !(lastRv && lastRv.length) : !(film.pics.length || film.shots.length || film.cards?.length || film.title);

  const tabData = (t) => {
    const prompt = tabPrompt(t);
    if (t === "image") return { imgs, prompt };
    if (t === "code") { saveCur(); return { projects: projects.map((p) => ({ id: p.id, name: p.name, files: p.files, notes: p.notes, active: p.active, msgs: p.msgs })), cur: curProj, prompt }; }
    if (t === "video") return { script, aspect: $("aspect").value, rv: lastRv, prompt };
    return { title: film.title, bible: film.bible, look: film.look, pics: film.pics, shots: film.shots, cards: film.cards || [], idea: $("fIdea").value, picIdea: $("fPicIdea").value, prompt };
  };

  function clearTab(t) {
    tryDo(() => {
      if (t === "image") { imgs = []; renderImgs(); }
      else if (t === "code") { projects = [emptyProj()]; curProj = 0; files = []; codeNotes = ""; activeFile = 0; codeMsgs = []; renderCodeLog(); $("codeView").hidden = true; $("codeEmpty").hidden = false; $("fileTabs").textContent = ""; renderProjBar(true); }
      else if (t === "video") {
        stop(); script = null; total = 0; lastRv = null;
        if ($("rv")) { $("rv").pause(); $("rv").hidden = true; }
        if ($("rvBar")) $("rvBar").hidden = true;
        cv.hidden = true; $("empty").hidden = false; $("timeline").hidden = $("toolbar").hidden = $("jsonBox").hidden = true;
      } else { Object.assign(film, { title: "", bible: "", look: "", pics: [], shots: [], cards: [] }); $("fIdea").value = ""; if($("fPicIdea"))$("fPicIdea").value=""; renderPics(); renderScript(); renderClips(); }
    });
    lastPrompt[t] = "";
    if (mode === t && t !== "film") $("prompt").value = "";
  }

  function applyTab(t, d) {
    clearTab(t);
    if (!d) return;
    tryDo(() => {
      if (t === "image") { if (d.imgs && d.imgs.length) { imgs = d.imgs; renderImgs(); } }
      else if (t === "code") {
        if (Array.isArray(d.projects) && d.projects.length) {
          projects = d.projects.map((p) => ({ id: p.id || emptyProj().id, name: p.name || "", files: Array.isArray(p.files) ? p.files : [], notes: p.notes || "", active: p.active || 0, msgs: Array.isArray(p.msgs) ? p.msgs : [] }));
          curProj = Math.min(Math.max(0, d.cur || 0), projects.length - 1);
        } else {
          // Mục lịch sử cũ (một khung duy nhất, có thể chưa có hội thoại): dựng lại một lượt hỏi-đáp từ prompt và ghi chú đã lưu
          const msgs = Array.isArray(d.msgs) ? d.msgs : ((d.prompt || d.codeNotes) ? [{ role: "user", text: d.prompt || "(yêu cầu trước đó)" }, { role: "assistant", text: d.codeNotes || "", files: (d.files || []).map((f) => f.path) }] : []);
          projects = [{ id: emptyProj().id, name: projName(msgs[0] && msgs[0].text), files: d.files || [], notes: d.codeNotes || "", active: d.activeFile || 0, msgs }];
          curProj = 0;
        }
        loadCur(); renderCodeLog(); showCode();
      }
      else if (t === "video") { if (d.script && d.script.scenes) { if (d.aspect) $("aspect").value = d.aspect; loadScript(d.script, $("aspect").value); } else if (d.rv && d.rv.length) showRealVideo(d.rv); }
      else {
        Object.assign(film, { title: d.title || "", bible: d.bible || "", look: d.look || "", pics: d.pics || [], shots: d.shots || [], cards: d.cards || [] });
        if (film.pics.length) $("fNPic").value = film.pics.length;
        $("fIdea").value = d.idea || ""; if (d.picIdea != null) $("fPicIdea").value = d.picIdea;
        renderPics(); renderScript(); renderClips();
      }
    });
    lastPrompt[t] = d.prompt || "";
  }

  const autoTitle = (t, d) => String((t === "film" && d.title) || (t === "code" && ((d.projects && d.projects[0] && d.projects[0].msgs && d.projects[0].msgs[0] && d.projects[0].msgs[0].text) || (d.msgs && d.msgs[0] && d.msgs[0].text))) || d.prompt || "").trim().replace(/\s+/g, " ").slice(0, 48) || `${TAB_LABEL[t]} ${new Date().toLocaleString("vi-VN")}`;

  let histWrite=Promise.resolve(),histAgain=false,histWriting=false,histWarned=false;
  const persistHist=()=>{histAgain=true;if(histWriting)return histWrite;histWriting=true;histWrite=(async()=>{try{while(histAgain){histAgain=false;await idbSet('hist',{H,cur});}histWarned=false;}catch(e){histAgain=true;if(!histWarned){histWarned=true;Toast.notify('Không lưu được lịch sử. Dữ liệu vẫn ở phiên hiện tại.','warn');}}finally{histWriting=false;}})();return histWrite;};

  // Khung lịch sử: nằm ở cột trái (tab Phim thì ở đầu trang), ẩn ở tab Chat vì Chat có danh sách riêng
  const histBox = document.createElement("div");

  histBox.id = "histBox";

  histBox.innerHTML = '<label>Lịch sử</label><div id="hList" class="convlist"></div><div class="chips convacts" style="margin:0"><button id="hNew" class="chip" type="button">＋ Mục mới</button><button id="hRen" class="chip" type="button">Đổi tên</button><button id="hDel" class="chip" type="button">Xoá mục này</button></div><p class="hint" id="hHint" style="margin:0"></p>';

  function renderHist() {
    const t = mode; if (!HT.includes(t)) return;
    const box = $("hList"); box.textContent = "";
    H[t].forEach((it) => {
      const row = document.createElement("div"); row.className = "crow";
      const b = document.createElement("button"); b.type = "button"; b.className = "cbtn" + (it.id === cur[t] ? " on" : ""); b.textContent = it.title; b.title = it.title;
      b.addEventListener("click", () => { if (histBusy()) return busyNote(); cur[t] = it.id; applyTab(t, it.data); hs.set(it.id, JSON.stringify(it.data)); persistHist(); renderHist(); });
      const x = document.createElement("button"); x.type = "button"; x.className = "cx"; x.textContent = "✕"; x.title = "Xoá mục này";
      x.addEventListener("click", () => delHist(t, it));
      row.append(b, x); box.appendChild(row);
    });
    $("hHint").textContent = H[t].length ? "" : "Chưa có mục nào. Kết quả tạo ra sẽ tự được lưu ở đây.";
  }

  async function delHist(t, it) {
    if (histBusy()) return busyNote();
    if (!(await Dlg.confirm(`Xoá mục "${it.title}" khỏi lịch sử?`, { ok: "Xoá", danger: true }))) return;
    H[t] = H[t].filter((v) => v !== it); hs.delete(it.id);
    if (cur[t] === it.id) { cur[t] = null; detachedS[t] = ""; clearTab(t); }
    persistHist(); renderHist();
    Toast.notify(`Đã xoá mục "${it.title}"`, "ok");
  }

  histBox.querySelector("#hNew").addEventListener("click", () => {
    const t = mode; if (!HT.includes(t)) return;
    if (histBusy()) return busyNote();
    cur[t] = null; detachedS[t] = ""; clearTab(t); persistHist(); renderHist();
    Toast.notify("Đã mở mục mới", "ok");
  });

  histBox.querySelector("#hRen").addEventListener("click", async () => {
    const t = mode, it = H[t] && H[t].find((v) => v.id === cur[t]);
    if (!it) { Toast.notify("Chưa có mục nào đang mở để đổi tên", "info"); return; }
    const n = await Dlg.text("Tên mục:", it.title);
    if (n && n.trim()) { it.title = n.trim().slice(0, 80); it.auto = false; persistHist(); renderHist(); Toast.notify("Đã đổi tên mục", "ok"); }
  });

  histBox.querySelector("#hDel").addEventListener("click", () => { const t = mode, it = H[t] && H[t].find((v) => v.id === cur[t]); if (it) delHist(t, it); else Toast.notify("Chưa có mục nào đang mở để xoá", "info"); });

  function placeHist(m) {
    histBox.hidden = !HT.includes(m);
    if (m === "film") $("filmPane").prepend(histBox); else $("chatOpts").before(histBox);
    renderHist();
    if (m === "code") updateCodeBtn();
  }

  let prevTab = startTab;

  { const _sm = setMode; setMode = function (m) { prevTab = mode; if(stateReady&&HT.includes(mode)) flushHistory97([mode]); _sm(m); placeHist(m); if (m === "image" && window.__applyKind) window.__applyKind(true); }; }

  // Mỗi tab nhớ riêng nội dung ô mô tả: bấm sang tab khác không còn mang chữ của tab trước theo
  lastPrompt.chat = "";

  ["Chat", "Image", "Video", "Code"].forEach((n) => $("m" + n).addEventListener("click", () => {
    if (prevTab === mode || !(mode in lastPrompt) || mode === "film") return;
    if (prevTab in lastPrompt && prevTab !== "film" && $("prompt").value) lastPrompt[prevTab] = $("prompt").value;
    $("prompt").value = lastPrompt[mode] || "";
  }));

  placeHist(startTab);

  // Mỗi lần bấm tạo ở Ảnh / Code / Video thì kết quả mới thành một mục mới, mục cũ giữ nguyên
  window.__histDetach = (t) => { if (!HT.includes(t) || t === "film" || t === "code") return;   // Code: nhiều lượt chung một mục lịch sử; muốn mục mới thì bấm "＋ Mới"
   const it = H[t].find((v) => v.id === cur[t]); detachedS[t] = it ? hs.get(it.id) || "" : ""; cur[t] = null; };

  (async () => {
    try {
      const saved = await idbGet("hist");
      if (saved && saved.H) {
        HT.forEach((t) => { H[t] = Array.isArray(saved.H[t]) ? saved.H[t] : []; cur[t] = (saved.cur && saved.cur[t]) || null; H[t].forEach((it) => hs.set(it.id, JSON.stringify(it.data))); });
        HT.forEach((t) => { const it = H[t].find((v) => v.id === cur[t]); if (it) applyTab(t, it.data); else cur[t] = null; });
      } else {
        const raw = await idbGet("state");   // bản lưu cũ (mỗi tab một kết quả): chuyển thành mục lịch sử đầu tiên
        if (raw) { const st = JSON.parse(raw); HT.forEach((t) => { if (st[t]) applyTab(t, st[t]); }); }
      }
    } catch (e) { console.warn("Không đọc được bộ nhớ:", e); }
    stateReady = true; renderHist(); markHistory97(...HT);
  })();

  // V97: coalesce real edits/renderer changes; retain a slow safety sweep for
  // legacy writers that mutate model objects without calling a render hook.
  // The safety sweep also detects browser storage failures for a later retry.
  const pendingHistory97=new Set();let historyTimer97=0,historyScans97=0;
  function markHistory97(...tabs){tabs.filter(t=>HT.includes(t)).forEach(t=>pendingHistory97.add(t));if(!stateReady||document.hidden||historyTimer97||!pendingHistory97.size)return;historyTimer97=setTimeout(()=>{historyTimer97=0;flushHistory97([...pendingHistory97]);},1000);}
  function flushHistory97(tabs){
    if (!stateReady) return;
    if(!tabs.length){if(histAgain)persistHist();return;}
    for(const t of tabs)pendingHistory97.delete(t);
    historyScans97+=tabs.length;
    if (HT.includes(mode) && mode !== "film" && $("prompt").value) lastPrompt[mode] = $("prompt").value;
    let dirty = false;
    for (const t of tabs) {
      try {
        if (isEmptyTab(t)) continue;   // đang trống (vừa bấm tạo mới): giữ nguyên mục cũ
        const s = JSON.stringify(tabData(t), noBlob);
        let it = H[t].find((v) => v.id === cur[t]);
        if (!it) {
          if (s === detachedS[t]) continue;   // kết quả cũ còn nguyên (lần tạo mới bị lỗi): không nhân đôi
          detachedS[t] = "";
          const data = JSON.parse(s);
          it = { id: hid(), title: autoTitle(t, data), auto: true, at: Date.now(), data };
          H[t].unshift(it); for(const evicted of H[t].slice(30))hs.delete(evicted.id); H[t] = H[t].slice(0, 30); cur[t] = it.id; hs.set(it.id, s); dirty = true;
        } else if (hs.get(it.id) !== s) {
          it.data = JSON.parse(s); it.at = Date.now(); hs.set(it.id, s);
          if (it.auto) it.title = autoTitle(t, it.data);
          dirty = true;
        }
      } catch (e) { console.warn("Lưu lịch sử:", e); }
    }
    if(dirty){persistHist();renderHist();}else if(histAgain)persistHist();
  }
  const markAfter97=(fn,t)=>function(...args){try{return fn.apply(this,args)}finally{markHistory97(t)}};
  renderImgs=markAfter97(renderImgs,'image');renderFiles=markAfter97(renderFiles,'code');renderProjBar=markAfter97(renderProjBar,'code');renderCodeLog=markAfter97(renderCodeLog,'code');
  renderPics=markAfter97(renderPics,'film');renderScript=markAfter97(renderScript,'film');renderClips=markAfter97(renderClips,'film');
  loadScript=markAfter97(loadScript,'video');showRealVideo=markAfter97(showRealVideo,'video');
  {const old=setBusy;setBusy=function(b){const value=old(b);if(!b)markHistory97(mode);return value;};}
  document.addEventListener('input',e=>{if(e.target?.closest('#filmPane'))markHistory97('film');else if(e.target?.id==='prompt'||e.target?.id==='aspect')markHistory97(mode);},true);
  document.addEventListener('change',e=>{if(e.target?.closest('#filmPane'))markHistory97('film');else if(e.target?.id==='aspect')markHistory97('video');},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(historyTimer97);historyTimer97=0;flushHistory97(HT);}else markHistory97(...HT);});
  window.addEventListener('pagehide',()=>flushHistory97(HT));
  setInterval(()=>{if(!document.hidden)flushHistory97(HT);},30000);
  window.ARKHistoryV97=Object.freeze({inspect:()=>({scans:historyScans97,pending:pendingHistory97.size})});
