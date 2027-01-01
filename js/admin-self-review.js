/* ARK_UI_REPAIR_V71 */
// ARK AI - tab "Kiểm tra hệ thống" trong admin.html
// Không dùng GitHub; không thay đổi file trên máy hoặc Cloudflare.
// Sử dụng /api/admin/self-review thông qua apiSend() của admin.html.

(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  // ARK_REVIEW_DASH_HOOK_V1
  const srDash = () => window.ARKReviewDashboardV1;

  const MAX_FILE = 300_000;
  const MAX_TOTAL = 12 * 1024 * 1024;
  const CHUNK = 14_000;

  const VALID_EXT =
    /\.(?:js|mjs|cjs|jsx|ts|tsx|html|css|json|sql|py|md|ya?ml)$/i;

  const OMIT =
    /(^|\/)(?:node_modules|\.git|\.wrangler|\.next|dist|build|coverage|venv|__pycache__|\.ark74-dist|\.ark74-build|\.ark74-tools|vendor|ark_backup_v\d+|__backup__|\.env(?:\..*)?|\.dev\.vars|secrets?|credentials?|id_rsa|\.npmrc|\.pypirc)(?:\/|$)/i;

  const PRIVATE =
    /-----BEGIN (?:RSA |EC |DSA |ENCRYPTED |OPENSSH )?PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-proj-|sk_live_)[A-Za-z0-9_-]{12,}/;

  const state = {
    files: [],
    reviews: new Map(),
    patches: new Map(),
    busy: false,
    stop: false,
    started: false,
    call: null,
    testReport: null
  };

  function el(tag, text, cls) {
    const node = document.createElement(tag);

    if (text !== undefined) {
      node.textContent = text;
    }

    if (cls) {
      node.className = cls;
    }

    return node;
  }

  // ARK_SR_TOAST_PATCH_V1: reuse native Admin toast, no second toast container.
  const SR_JOB = "ark-self-review-analysis";
  const toastBridge = () => window.ARKToastSyncV33;
  function notice(message, kind = "info") {
    const bridge = toastBridge();
    if (bridge?.notify) return bridge.notify(message, kind);
    if (typeof window.ARKAdminToast === "function") {
      window.ARKAdminToast(message, kind === "progress" ? "run" : kind);
      return true;
    }
    console.warn("ARK Self-Review:", message);
    return false;
  }
  function startJob(id, message) {
    if (toastBridge()?.begin) return toastBridge().begin(id, message);
    return notice(message, "run");
  }
  function endJob(id, message, kind = "ok") {
    if (toastBridge()?.settle) return toastBridge().settle(id, message, kind);
    return notice(message, kind);
  }
  async function askAction(message, opts = {}) {
    if (window.ARKUIV71) return !!(await window.ARKUIV71.ask(message, opts));
    if (typeof window.ARKAdminAsk === "function")
      return !!(await window.ARKAdminAsk(message, opts));
    // Fail closed instead of showing an unstyled browser confirm.
    notice("Chưa tải được hộp xác nhận Admin. Hãy tải lại trang.", "err");
    return false;
  }

  function status(message, error = false) {
    const node = $("srStatus");
    if (!node) return;

    node.textContent = message;
    node.classList.toggle("sr-error", !!error);
  }

  function key() {
    return "files:" +
      (
        sessionStorage.getItem("adm_email") ||
        "admin"
      ).toLowerCase();
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(
        "ark-admin-self-review",
        1
      );

      req.onupgradeneeded = () => {
        if (
          !req.result.objectStoreNames.contains(
            "snapshots"
          )
        ) {
          req.result.createObjectStore(
            "snapshots"
          );
        }
      };

      req.onsuccess = () => resolve(
        req.result
      );

      req.onerror = () => reject(
        req.error ||
        new Error("Không mở được IndexedDB")
      );
    });
  }

  async function snapshot(value, remove = false) {
    const db = await openDB();

    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(
          "snapshots",
          value === undefined && !remove
            ? "readonly"
            : "readwrite"
        );

        const store = tx.objectStore(
          "snapshots"
        );

        const op = remove
          ? store.delete(key())
          : value === undefined
            ? store.get(key())
            : store.put(value, key());

        op.onsuccess = () => resolve(
          op.result
        );

        op.onerror = () => reject(
          op.error ||
          new Error("Lỗi IndexedDB")
        );
      });

    } finally {
      db.close();
    }
  }

  // ARK_SR_TOAST_FIX_V2_20261113
  function hasFixableFindings() {
    for (const issues of state.reviews.values()) {
      if (Array.isArray(issues) && issues.some(x => x && !x.blocked && x.evidence)) return true;
    }
    return false;
  }

  function busy(value) {
    state.busy = value;

    for (const id of [
      "srFolder",
      "srChoose",
      "srClear",
      "srAll",
      "srNone",
      "srReview",
      "srFixAll", "ark86EvolutionRun", "ark86EvolutionReset"
    ]) {
      const node = $(id);

      if (node) {
        node.disabled = value || (id === "srFixAll" && !hasFixableFindings());
        if (id === "srFixAll") {
          node.title = !hasFixableFindings()
            ? "Chạy AI review và cần có lỗi được xác minh trước khi đề xuất sửa."
            : "Đề xuất bản vá cho các file có lỗi đã xác minh.";
        }
      }
    }

    $("srStop").disabled = !value;

    $("srResults")
      .querySelectorAll("button")
      .forEach(node => {
        node.disabled = value;
      });
  }

  function validPath(path) {
    return !!path &&
      path.length <= 180 &&
      !path.includes("\\") &&
      !path.startsWith("/") &&
      !path.split("/").some(
        x => !x || x === "." || x === ".."
      ) &&
      VALID_EXT.test(path) &&
      !OMIT.test("/" + path);
  }

  function selected() {
    return new Set(
      [
        ...$("srFileList")
          .querySelectorAll(
            'input[type="checkbox"]:checked'
          )
      ].map(box => box.value)
    );
  }

  function drawFiles() {
    const host = $("srFileList");
    host.replaceChildren();

    let bytes = 0;

    for (const f of state.files) {
      bytes += f.content.length;

      const row = el(
        "label",
        undefined,
        "sr-file-row"
      );

      const box = el("input");
      box.type = "checkbox";
      box.checked = true;
      box.value = f.path;

      row.append(
        box,
        el("span", f.path),
        el(
          "small",
          `${(f.content.length / 1024).toFixed(1)} KB`
        )
      );

      host.append(row);
    }

    $("srStats").textContent =
      `${state.files.length} file · ` +
      `${(bytes / 1048576).toFixed(2)} MB ` +
      (
        state.files.length
          ? "· Sẵn sàng kiểm tra"
          : "· Hãy chọn thư mục mã nguồn"
      );

    srDash()?.files(state.files.map(f => ({path: f.path, chunks: chunks(f).length})));
    $("srFixAll").disabled = true;
  }

  async function importFiles(fileList) {
    if (state.busy) return;

    busy(true);
    status("Đang đọc file trên máy…");

    try {
      const picked = [...fileList];

      const rel = picked.find(
        f => f.webkitRelativePath
      )?.webkitRelativePath || "";

      const root = rel.includes("/")
        ? rel.split("/")[0] + "/"
        : "";

      const files = [];
      const seen = new Set();

      let total = 0;
      let skipped = 0;

      for (const file of picked) {
        let path = (
          file.webkitRelativePath ||
          file.name
        ).replace(/\\/g, "/");

        if (
          root &&
          path.startsWith(root)
        ) {
          path = path.slice(root.length);
        }

        if (
          !validPath(path) ||
          file.size > MAX_FILE ||
          seen.has(path)
        ) {
          skipped++;
          continue;
        }

        const content = await file.text();

        if (PRIVATE.test(content)) {
          skipped++;
          continue;
        }

        total += file.size;

        if (total > MAX_TOTAL) {
          throw new Error(
            "Tổng file vượt 12 MB. Hãy chọn ít file hơn."
          );
        }

        seen.add(path);

        files.push({
          path,
          content
        });
      }

      if (!files.length) {
        throw new Error(
          "Không có file mã nguồn hợp lệ."
        );
      }

      files.sort(
        (a, b) => a.path.localeCompare(b.path)
      );

      state.files = files;
      evolution86 = null; evolutionScan86 = null; renderEvolution86();
      state.reviews.clear();
      state.patches.clear();

      $("srResults").replaceChildren();

      drawFiles();
      testCases();

      let snapshotWarning = false;
      try {
        await snapshot(files);
      } catch (e) {
        snapshotWarning = true;
        console.warn("ARK: Không lưu được bản chụp", e);
        notice("Đã nạp file nhưng không lưu được bản chụp trong trình duyệt.", "warn");
      }

      status(
        `Đã nạp ${files.length} file. ` +
        `Bỏ qua ${skipped} file không phù hợp. ` +
        "Bạn có thể kiểm tra hệ thống."
      );
      notice(`Đã nạp ${files.length} file; bỏ qua ${skipped} file.${snapshotWarning ? " Bản chụp chưa được lưu." : ""}`,
        snapshotWarning || skipped ? "warn" : "ok");

    } catch (e) {
      status(e.message || String(e), true);
      notice("Không thể nạp mã nguồn: " + (e.message || String(e)), "err");

    } finally {
      busy(false);
      $("srFolder").value = "";
      $("srChoose").value = "";
    }
  }

  function chunks(f) {
    const result = [];

    let offset = 0;
    let line = 1;

    while (offset < f.content.length) {
      let end = Math.min(
        offset + CHUNK,
        f.content.length
      );

      if (end < f.content.length) {
        const i = f.content.lastIndexOf(
          "\n",
          end
        );

        if (i > offset + CHUNK / 2) {
          end = i + 1;
        }
      }

      const content = f.content.slice(
        offset,
        end
      );

      result.push({
        path: f.path,
        content,
        startLine: line
      });

      line += (
        content.match(/\n/g) || []
      ).length;

      offset = end;
    }

    return result;
  }

  async function request(body) {
    if (typeof state.call !== "function") {
      throw new Error(
        "Chưa có phiên Admin hợp lệ."
      );
    }

    return state.call(body);
  }

  // TEST LAB: không thực thi source được người dùng chọn.

  function activeSources() {
    return state.files.map(f => ({
      path: f.path,

      content: state.patches.has(f.path)
        ? state.patches.get(f.path).content
        : f.content
    }));
  }

  function testCases(announce = false) {
    if (!window.ARKTestCases) {
      status("Thiếu js/admin-test-cases.js. Không thể chạy test case.", true);
      if (announce) notice("Không thể chạy test: thiếu js/admin-test-cases.js", "err");
      return null;
    }

    const report = window.ARKTestCases.run(
      activeSources()
    );

    state.testReport = report;
    renderTests(report);
    srDash()?.tests(report.summary);
    if (announce) {
      const s = report.summary;
      notice(`Test Lab: ${s.pass} PASS, ${s.fail} FAIL, ${s.skip} SKIP. Đây là kiểm tra tĩnh, không phải E2E.`,
        s.fail ? "err" : s.skip ? "warn" : "ok");
    }
    return report;
  }

  function renderTests(report) {
    const host = $("srTestResults");
    if (!host) return;

    host.replaceChildren();

    const {
      pass,
      fail,
      skip
    } = report.summary;

    $("srTestSummary").textContent =
      `${pass} PASS · ${fail} FAIL · ` +
      `${skip} SKIP · ${report.elapsedMs}ms. ` +
      "Test hợp đồng/logic thuần, không phải API E2E. " +
      "SKIP = thiếu source được chọn.";

    $("srTestSummary").classList.toggle(
      "sr-error",
      fail > 0
    );

    for (const suite of report.suites) {
      const details = el(
        "details",
        undefined,
        "sr-testsuite"
      );

      if (suite.fail) {
        details.open = true;
      }

      const head = el(
        "summary",
        `${suite.name}: ${suite.pass} đạt, ` +
        `${suite.fail} lỗi, ${suite.skip} bỏ qua`
      );

      details.append(head);

      for (
        const item of report.results.filter(
          r => r.suite === suite.id
        )
      ) {
        const box = el(
          "div",
          undefined,
          "sr-case sr-case-" + item.status
        );

        const mark = {
          pass: "PASS",
          fail: "FAIL",
          skip: "SKIP"
        }[item.status];

        box.append(
          el(
            "strong",
            `${mark} · ${item.title}`
          )
        );

        if (item.status !== "pass") {
          box.append(
            el("small", item.detail)
          );
        }

        details.append(box);
      }

      host.append(details);
    }
  }

  function focusFor(file, part) {
    const failures = (
      state.testReport?.results.filter(
        t =>
          t.status === "fail" &&
          (
            t.paths.includes(file.path) ||
            t.paths.includes(part.path)
          )
      ) || []
    );

    const detail = failures
      .slice(0, 2)
      .map(t => t.title)
      .join("; ");

    return (
      $("srFocus").value +
      (
        detail
          ? "\nLỗi từ test: " + detail
          : ""
      )
    ).slice(0, 500);
  }


  // ARK_SR_RESUME_FALLBACK_V1_20261113: checkpoint by account and source fingerprint.
  const srCheckpointKey = () => 'review-v4:' + key();
  function srFingerprint(files) {
    // Integrity marker for accidental source changes; not an authentication token.
    let n = 2166136261;
    for (const f of files) {
      const s = f.path + '\u0000' + f.content;
      for (let i = 0; i < s.length; i++) {
        n ^= s.charCodeAt(i);
        n = Math.imul(n, 16777619) >>> 0;
      }
    }
    return files.length + ':' + n.toString(16);
  }
  async function srCheckpoint(value, clear = false) {
    const db = await openDB();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('snapshots', clear || value !== undefined ? 'readwrite' : 'readonly');
        const store = tx.objectStore('snapshots');
        const op = clear ? store.delete(srCheckpointKey()) :
          value === undefined ? store.get(srCheckpointKey()) : store.put(value, srCheckpointKey());
        op.onsuccess = () => resolve(op.result);
        op.onerror = () => reject(op.error || new Error('Không lưu được tiến độ Review'));
      });
    } finally { db.close(); }
  }
  function srMessage(text, kind = 'info') {
    if (window.ARKToastSyncV33?.notify) return window.ARKToastSyncV33.notify(text,kind);
    if (typeof window.ARKAdminToast === 'function') return window.ARKAdminToast(text,kind);
    console.info('[Self-Review]',text);
  }
  // ARK_SR_FILE_PROGRESS_V2: count files FINISHED (all chunks OK), not only files touched.
  // ARK_SR_LIVE_TOAST_V1_20261114: one persistent native Admin toast per AI review.
  // Reuse ARKAdminToast; do not create another toast container or flood updates.
  let srLiveToast = null;
  function srLiveBegin(message) {
    if (srLiveToast) srLiveFinish('Đã thay thế lượt kiểm tra trước.', 'warn');
    const native = window.ARKAdminToast;
    if (typeof native === 'function') {
      const host = document.getElementById('toasts');
      const existing = new Set(host ? Array.from(host.children) : []);
      const close = native(message, 'run', 0); // 0: do not auto-dismiss
      const node = Array.from(document.getElementById('toasts')?.children || [])
        .find(el => !existing.has(el) && el.classList.contains('run')) || null;
      srLiveToast = { mode: 'native', close, node, dismissed: false };
      node?.querySelector('.tx')?.addEventListener('click', () => {
        if (srLiveToast?.node === node) srLiveToast.dismissed = true;
      }, { once: true });
      return;
    }
    const bridge = window.ARKToastSyncV33;
    if (bridge?.begin?.('ark-sr-live-review', message)) {
      srLiveToast = { mode: 'bridge' };
      return;
    }
    srLiveToast = { mode: 'none' };
    console.warn('[ARK Self-Review] Không tìm thấy toast gốc để hiển thị tiến trình.');
  }
  function srLiveUpdate(message) {
    const t = srLiveToast;
    if (!t || t.dismissed) return;
    if (t.mode === 'native' && t.node?.isConnected && !t.node.classList.contains('out')) {
      const text = t.node.querySelector('.tm');
      if (text) text.textContent = String(message || '').slice(0, 260);
    }
    // For the bridge-only fallback, avoid making short toasts per chunk.
  }
  function srLiveFinish(message, kind = 'ok') {
    const t = srLiveToast;
    srLiveToast = null;
    if (!t) return;
    if (t.mode === 'native' && !t.dismissed && t.node?.isConnected &&
        !t.node.classList.contains('out') && typeof t.close?.finish === 'function') {
      t.close.finish(message, kind, kind === 'err' ? 9000 : 6500);
      return;
    }
    if (t.mode === 'bridge' && window.ARKToastSyncV33?.settle) {
      window.ARKToastSyncV33.settle('ark-sr-live-review', message, kind);
      return;
    }
    // If a user manually dismissed progress, only announce the final result.
    srMessage(message, kind);
  }

  function srFileProgressV2(tasks, journal, path = '') {
    const files = new Map();
    let ok = 0, errors = 0, touched = 0;
    for (const t of tasks) {
      const f=files.get(t.f.path)||{total:0,done:0,attempted:0};
      f.total++;
      const s=journal[srCheckKey(t.part)]?.status;
      if (s==='ok') {f.done++;ok++;f.attempted++;}
      if (s==='failed') {errors++;f.attempted++;}
      files.set(t.f.path,f);
    }
    let finished=0;
    for (const f of files.values()) {
      if (f.done===f.total && f.total) finished++;
      if (f.attempted) touched++;
    }
    const shown=String(path||'').split('/').slice(-2).join('/').slice(-80);
    return `Đã xong ${finished}/${files.size} file · đã chạy ${touched}/${files.size} file · `+
      `${ok}/${tasks.length} đoạn thành công · ${errors} đoạn API lỗi`+(shown?' · '+shown:'');
  }

  function srProgressLabel(done, total, failed = 0) {
    const btn = $('srReview');
    if (btn) btn.textContent = done ? (failed ? `Tiếp tục · ${failed} đoạn lỗi` :
      done < total ? `Tiếp tục kiểm tra (${done}/${total})` : 'Kiểm tra lại hệ thống') : 'Kiểm tra hệ thống';
  }
  function srCheckKey(part) { return part.path + '\u0001' + part.startLine; }
  function srSetResults(all, journal) {
    state.reviews.clear();
    for (const f of all) state.reviews.set(f.path, []);
    for (const entry of Object.values(journal)) {
      if (!entry || entry.status !== 'ok' || !Array.isArray(entry.issues)) continue;
      const group = state.reviews.get(entry.path);
      if (!group) continue;
      const found = new Set(group.map(x => `${x.line}|${x.evidence}`));
      for (const item of entry.issues) {
        if (!item || item.blocked || !item.evidence) continue;
        const sign = `${item.line}|${item.evidence}`;
        if (!found.has(sign)) { group.push(item); found.add(sign); }
      }
    }
    for (const f of all) {
      if (state.reviews.get(f.path)?.length) render(f);
    }
  }
  function srRetryable(e) {
    if (e?.auth) return false;
    // Invalid source / permissions won't be fixed by retrying an AI model.
    const msg = String(e?.message || e || '');
    return !/file hoặc đường dẫn không hợp lệ|phát hiện chuỗi có dấu hiệu bí mật|không xác định được vị trí lỗi/i.test(msg);
  }
  async function srTryReview(f, part) {
    let last;
    for (let turn = 0; turn < 2 && !state.stop; turn++) {
      try {
        const data = await request({action:'review', file:part, focus:focusFor(f,part),
          fallback:true, fallbackStrategy:'all-models'});
        if (!data || !Array.isArray(data.issues)) throw new Error('API review không trả mảng issues.');
        const valid = [];
        for (const issue of data.issues) {
          if (issue && typeof issue.evidence==='string' && part.content.includes(issue.evidence)) valid.push(issue);
        }
        return {issues:valid, model:String(data.usedModel || '')};
      } catch (e) {
        last = e;
        if (e?.auth || !srRetryable(e) || state.stop) break;
        if (!turn) await new Promise(resolve=>setTimeout(resolve,850));
      }
    }
    throw last || new Error('API review chưa thể hoàn tất.');
  }
  async function srRestoreNotice() {
    if (!state.files.length) return;
    try {
      const saved = await srCheckpoint();
      if (!saved || !Array.isArray(saved.selection) || !saved.journal) return;
      const picked = state.files.filter(f=>saved.selection.includes(f.path));
      if (srFingerprint(picked)!==saved.signature) {
        srMessage('Mã nguồn thay đổi so với checkpoint cũ; sẽ kiểm tra lại từ đầu.', 'warn');
        return;
      }
      const boxes = [...$('srFileList').querySelectorAll('input[type=checkbox]')];
      boxes.forEach(b=> { b.checked = saved.selection.includes(b.value); });
      const all = picked.flatMap(f=>chunks(f));
      const ok=all.filter(p=>saved.journal[srCheckKey(p)]?.status==='ok').length;
      const failed=all.filter(p=>saved.journal[srCheckKey(p)]?.status==='failed').length;
      srProgressLabel(ok, all.length, failed);
      status(`Đã tìm thấy checkpoint: ${ok}/${all.length} đoạn đã review thành công; ${failed} đoạn chưa kiểm tra được. Bấm Tiếp tục để làm phần còn lại.`);
    } catch(e) { console.warn('[ARK SR] restore checkpoint:',e); }
  }

  let srLaunchLock = false;
  async function review() {
    if (state.busy || srLaunchLock) return;
    srLaunchLock = true;
    try {
    const wants = selected();
    const files = state.files.filter(f=>wants.has(f.path));
    if (!files.length) { status('Vui lòng chọn ít nhất một file.',true); srMessage('Hãy chọn file trước khi review.','warn'); return; }

    const tasks = files.flatMap(f=>chunks(f).map(part=>({f,part})));
    if (!tasks.length) {status('Không có đoạn mã hợp lệ để review.',true);return;}
    const signature = srFingerprint(files);
    const selection = files.map(f=>f.path);
    let journal = Object.create(null);
    try {
      const old = await srCheckpoint();
      if (old && old.signature===signature &&
        JSON.stringify(old.selection)===JSON.stringify(selection) && old.journal && typeof old.journal==='object') {
        journal=Object.assign(Object.create(null),old.journal);
      }
    } catch(e) { console.warn('[ARK SR] cannot read checkpoint:',e); }
    const already=tasks.filter(({part})=>journal[srCheckKey(part)]?.status==='ok').length;
    if ($('srForceFull')?.checked) journal = Object.create(null);
    else if (already === tasks.length) {
      status(`Đã review đủ ${tasks.length} đoạn; không gọi AI lại. Bật 'Review lại tất cả' để chạy mới.`);
      srMessage('Mã nguồn không đổi; sử dụng kết quả đã lưu.','ok');
      srSetResults(files, journal);
      return;
    }

    if(tasks.length>75 && already===0) {
      const text=`Có ${tasks.length} đoạn code cần AI review; fallback có thể phát sinh nhiều lượt API và token. Tiếp tục?`;
      if (!await askAction(text,{})) return;
    }
    state.stop=false;
    busy(true);
    state.patches.clear();
    const srHostV2=$('srResults');
    if(!srHostV2) throw new Error('Thiếu bảng kết quả Self-Review.');
    srHostV2.replaceChildren();
    srLiveBegin(srFileProgressV2(tasks, journal));
    srSetResults(files,journal);
    if ($('srAutoTest')?.checked) try { testCases(); } catch(e) {console.warn(e);}

    const dash=window.ARKReviewDashboardV1;
    dash?.start(files.map(f=>({path:f.path,chunks:chunks(f).length})));
    for (const {part} of tasks) {
      const x=journal[srCheckKey(part)];
      if(x?.status==='ok') dash?.chunkDone(part.path,x.issues||[],false);
    }
    // ARK_SR_PARALLEL_V44: ghi checkpoint theo lô.
    let pendingSave = Promise.resolve(), dirty = 0;
    const store = async (force = false) => {
      dirty++;
      if (!force && dirty % 5 !== 0) return;
      const journalCopy = Object.assign(Object.create(null), journal);
      pendingSave = pendingSave.catch(() => {}).then(() =>
        srCheckpoint({
          version:4,
          signature,
          selection,
          journal:journalCopy,
          updatedAt:Date.now()
        })
      ).catch(e => {
        if (!store.warned) {
          store.warned=true;
          srMessage(
            'Không lưu được checkpoint: '+
            String(e.message||e).slice(0,100),
            'warn'
          );
        }
      });
      await pendingSave;
    };
    await store(true);
    let apiFailed=0, stoppedForAuth=false;
    const failed = [];
    const process = async (task, lastPass=false) => {
      const {f,part} = task, id=srCheckKey(part);
      if(state.stop) return;
      status(`Đang ${lastPass?'thử lại':'review'}: ${f.path}, dòng ${part.startLine} · `+
        `${tasks.filter(t=>journal[srCheckKey(t.part)]?.status==='ok').length}/${tasks.length} đoạn thành công`);
      dash?.chunkBegin(f.path,part.startLine);
      srLiveUpdate(srFileProgressV2(tasks, journal, f.path));
      try {
        const answer=await srTryReview(f,part);
        journal[id]={path:part.path,line:part.startLine,status:'ok',issues:answer.issues,model:answer.model};
        // Build the deduplicated per-file issue list from the checkpoint.
        const current=state.reviews.get(f.path)||[];
        const distinct=new Set(current.map(i=>`${i.line}|${i.evidence}`));
        for(const issue of answer.issues){const k=`${issue.line}|${issue.evidence}`;if(!distinct.has(k)){current.push(issue);distinct.add(k);}}
        state.reviews.set(f.path,current);
        render(f);
        dash?.chunkDone(f.path,answer.issues,false);
        srLiveUpdate(srFileProgressV2(tasks, journal, f.path));
        await store();
      } catch(e) {
        if(e?.auth) {
          stoppedForAuth=true;state.stop=true;
          srLiveUpdate('Đã tạm dừng vì phiên Admin hết hạn · ' + srFileProgressV2(tasks, journal, f.path));
          srMessage('Phiên Admin không hợp lệ hoặc hết hạn. Đăng nhập lại rồi bấm Tiếp tục; không thể đổi model để vượt xác thực.','warn');
          return;
        }
        journal[id]={path:part.path,line:part.startLine,status:'failed',error:String(e?.message||e).slice(0,250)};
        apiFailed++;
        srLiveUpdate(srFileProgressV2(tasks, journal, f.path));
        if(!lastPass) failed.push(task);
        else dash?.chunkDone(f.path,[],true);
        await store();
      }
    };
    let startedToast=false;
    try {
      srLiveUpdate(srFileProgressV2(tasks, journal));
      startedToast=true;
      const limit = Math.max(
        1, Math.min(6, Number($('srParallelV44')?.value)||3)
      );

      const runQueue = async (queue, retry) => {
        let next = 0;
        await Promise.all(
          Array.from({
            length: Math.min(limit,queue.length)
          }, async () => {
            while (!state.stop) {
              const pos = next++;
              if (pos >= queue.length) break;
              await process(queue[pos], retry);
            }
          })
        );
      };

      await runQueue(
        tasks.filter(
          t=>journal[srCheckKey(t.part)]?.status!=='ok'
        ),
        false
      );

      if (!state.stop && failed.length) {
        srLiveUpdate(
          `Thử lại ${failed.length} đoạn lỗi · `+
          srFileProgressV2(tasks,journal)
        );
        await runQueue(failed,true);
      }
    } finally {
      if(stoppedForAuth) state.stop=true;
      const ok=tasks.filter(({part})=>journal[srCheckKey(part)]?.status==='ok').length;
      const pending=tasks.filter(({part})=>journal[srCheckKey(part)]?.status!=='ok').length;
      const findings=[...state.reviews.values()].flat().filter(x=>x&&!x.blocked).length;
      const errors=tasks.filter(({part})=>journal[srCheckKey(part)]?.status==='failed').length;
      dash?.finish({stopped:state.stop});
      busy(false);
      const fix=$('srFixAll');if(fix)fix.disabled=!findings;
      srProgressLabel(ok,tasks.length,errors);
      const text=`${ok}/${tasks.length} đoạn review thành công, ${findings} phát hiện AI, ${errors} đoạn API lỗi, `+
        `${pending} đoạn chưa thành công.${state.stop?' Đã tạm dừng.':''}`;
      status(text,errors>0||state.stop);
      if(startedToast) srLiveFinish(text,errors||state.stop?'warn':'ok');
      await store(true);
    }
    } finally { if(state.busy)busy(false); srLaunchLock=false; }
  }

  async function copyText(text, label = "mã nguồn") {
    try {
      await navigator.clipboard.writeText(text);

      status(`Đã sao chép ${label}. Hãy kiểm tra nội dung trước khi sử dụng.`);
      notice(`Đã sao chép ${label} vào clipboard.`, "ok");

    } catch {
      status("Không sao chép được. Hãy chọn nội dung và dùng Ctrl+A, Ctrl+C.", true);
      notice(`Không sao chép được ${label}.`, "err");
    }
  }

  function render(f) {
    const host = $("srResults");

    const id =
      `sr-result-${state.files.indexOf(f)}`;

    $(id)?.remove();

    const section = el(
      "article",
      undefined,
      "sr-result"
    );

    section.id = id;
    section.dataset.arkSrPath=f.path;

    const issues =
      state.reviews.get(f.path) || [];

    const valid = issues.filter(
      x => !x.blocked
    );

    section.append(
      el(
        "h4",
        `${f.path} — ${valid.length} phát hiện AI (cần xác minh)`
      )
    );

    if (!issues.length) {
      section.append(
        el(
          "p",
          "Chưa phát hiện lỗi rõ ràng trong đoạn đã kiểm tra."
        )
      );
    }

    for (const issue of issues) {
      const item = el(
        "div",
        undefined,
        "sr-issue " + (issue.severity || "low")
      );
      item.dataset.arkSrKind=issue.blocked?'pending':'candidate';

      item.append(
        el(
          "strong",
          `Dòng ${issue.line || "?"} · ` +
          `${issue.title || "Vấn đề"}`
        ),
        el(
          "p",
          issue.detail || ""
        )
      );

      if (issue.evidence) {
        item.append(
          el(
            "pre",
            issue.evidence
          )
        );
      }

      if (issue.fix) {
        item.append(
          el(
            "p",
            "Đề xuất: " + issue.fix
          )
        );
      }

      section.append(item);
    }

    if (valid.length) {
      const btn = el(
        "button",
        "Đề xuất sửa file này",
        "ghost"
      );

      btn.type = "button";
      btn.disabled = state.busy;

      btn.addEventListener(
        "click",
        () => patchFile(f)
      );

      section.append(btn);
    }

    const patch = state.patches.get(f.path);
    srDash()?.patch(f.path, patch ? {count:patch.count,failed:patch.failed,remaining:patch.remaining?.length||0} : null);

    if (patch) {
      section.append(
        el(
          "p",
          `Đã ghép ${patch.count} đoạn sửa, ` +
          `${patch.failed} vấn đề chưa sửa được. ` +
          "Kiểm tra lại trước khi dùng."
        )
      );

      if (patch.remaining?.length) {
        section.append(
          el(
            "p",
            `AI re-review còn ${patch.remaining.length} ` +
            "nhận xét cần kiểm tra trước khi copy.",
            "sr-error"
          )
        );
      }

      const copy = el(
        "button",
        `Sao chép toàn bộ ${f.path}`
      );

      copy.type = "button";

      copy.addEventListener(
        "click",
        () => copyText(patch.content, `mã nguồn ${f.path}`)
      );

      const details = el("details");

      details.append(
        el(
          "summary",
          "Xem full code đã sửa"
        )
      );

      const area = el("textarea");
      area.value = patch.content;
      area.readOnly = true;

      details.append(area);

      section.append(
        copy,
        details
      );
    }

    host.append(section);
  }

  function contextOf(code, evidence, path) {
    const pos = code.indexOf(evidence);

    if (pos < 0) {
      return null;
    }

    const left = Math.max(
      0,
      pos - 6500
    );

    const right = Math.min(
      code.length,
      pos + evidence.length + 6500
    );

    return {
      path,

      content: code.slice(
        left,
        right
      ),

      startLine:
        1 +
        (
          code
            .slice(0, left)
            .match(/\n/g) || []
        ).length
    };
  }

  async function patchFile(f, batch = false) {
    if (state.busy && !batch) return;

    if (!batch) {
      busy(true);
      state.stop = false;
      startJob(`ark-sr-patch:${f.path}`, `Đang đề xuất sửa ${f.path}…`);
    }

    let code = f.content;
    let count = 0;
    let failed = 0;

    const issues = (
      state.reviews.get(f.path) || []
    )
      .filter(
        x => !x.blocked && x.evidence
      )
      .slice(0, 10);

    try {
      for (const [i, issue] of issues.entries()) {
        if (state.stop) break;

        status(
          `Đang sửa ${f.path}: ` +
          `lỗi ${i + 1}/${issues.length}…`
        );

        const part = contextOf(
          code,
          issue.evidence,
          f.path
        );

        if (!part) {
          failed++;
          continue;
        }

        try {
          const data = await request({
            action: "patch",
            file: part,
            issue
          });

          if (!window.ARKTestCases) {
            throw new Error(
              "Thiếu bộ kiểm thử bản vá."
            );
          }

          const edits = Array.isArray(data.edits)
            ? data.edits
            : [];

          const draft =
            window.ARKSRGuardV4.applyEdits(
              code,
              edits,
              issue,
              f.path
            );

          code = draft;
          count += edits.length;

        } catch (e) {
          failed++;

          console.warn(
            "ARK self-review patch:",
            f.path,
            e
          );

          if (e.auth) {
            state.stop = true;
            break;
          }
        }
      }

      let remaining = [];

      if (
        count &&
        $("srRereview")?.checked
      ) {
        // Tối đa hai lượt AI review lại sau sửa.

        for (
          const issue of issues.slice(0, 2)
        ) {
          if (state.stop) break;

          const ev =
            issue.evidence || "";

          const basePos = ev
            ? code.indexOf(ev)
            : -1;

          const start = Math.max(
            0,
            basePos >= 0
              ? basePos - 3000
              : 0
          );

          const part = {
            path: f.path,

            content:
              code.slice(
                start,
                start + 9000
              ),

            startLine:
              1 +
              (
                code.slice(0, start)
                  .match(/\n/g) || []
              ).length
          };

          try {
            const rereview = await request({
              action: "review",
              file: part,

              focus:
                "Kiểm tra lại bản sửa, ưu tiên lỗi runtime, " +
                "bảo mật và hồi quy; không giả định code chạy đúng."
            });

            remaining.push(
              ...(rereview.issues || [])
            );

          } catch (e) {
            remaining.push({
              title: "Không xác minh được",
              detail:
                String(e.message || e)
            });
          }
        }
      }

      if (count) {
        state.patches.set(
          f.path,
          {
            content: code,
            count,
            failed,
            remaining
          }
        );
      }

      if (
        count &&
        $("srAfterPatch")?.checked
      ) {
        testCases();
      }

      render(f);

      status(
        count
          ? (
              `Đã có full code ${f.path}: ` +
              `${count} đoạn sửa, ` +
              `${failed} vấn đề chưa sửa được. ` +
              (
                remaining.length
                  ? `AI kiểm tra lại: ${remaining.length} cảnh báo. `
                  : ""
              ) +
              "Hãy chạy Node test và xem lại bản sửa trước khi deploy."
            )
          : (
              `Không tạo được bản vá cho ${f.path}.`
            ),
        !count
      );

    } finally {
      if (!batch) {
        busy(false);
        const message = count
          ? `Đã tạo ${count} đoạn sửa cho ${f.path}; ${failed} lỗi chưa xử lý; ${state.patches.get(f.path)?.remaining?.length || 0} nhận xét cần xem lại.`
          : `Chưa tạo được bản vá cho ${f.path}.`;
        endJob(`ark-sr-patch:${f.path}`, message,
          count && !failed && !(state.patches.get(f.path)?.remaining?.length) ? "ok" : "warn");
      }
    }
  }

  async function patchAll() {
    if (state.busy) return;

    const files = state.files.filter(
      f =>
        (
          state.reviews.get(f.path) ||
          []
        ).some(
          x => !x.blocked && typeof x.evidence === "string" && !!x.evidence.trim()
        )
    );

    if (!files.length) {
      status("Chưa có file lỗi để sửa.", true);
      notice("Chưa có lỗi đã xác minh để đề xuất sửa. Hãy chạy AI review trước.", "warn");
      return;
    }

    if (!(await askAction(
      `Đề xuất sửa ${files.length} file? AI sẽ được gọi thêm nhiều lần; không có thay đổi nào tự deploy.`,
      { ok: "Đề xuất sửa", label: "Xác nhận bản vá" }
    ))) {
      notice("Đã hủy đề xuất sửa hàng loạt.", "info");
      return;
    }

    busy(true);
    state.stop = false;
    const oldPatches = state.patches.size;
    startJob("ark-sr-patch-all", `Đang đề xuất sửa cho ${files.length} file…`);

    try {
      for (const f of files) {
        if (state.stop) break;

        await patchFile(f, true);
      }

    } finally {
      busy(false);

      const patched = files.filter(f => state.patches.has(f.path)).length;
      const message = `Đã tạo bản sửa cho ${patched}/${files.length} file. ` +
        "Mở từng file để kiểm tra trước khi sử dụng.";
      status(message, patched === 0);
      endJob("ark-sr-patch-all", message,
        state.stop || patched < files.length ? "warn" : "ok");
    }
  }

  // ARK Evolution V86: bounded review and proposed changes, never writes local
  // source or deploys from a browser. Keep the existing Self-Review API and UI.
  let evolution86 = null, evolutionScan86 = null, evolutionLock86 = false;
  const cleanText86 = text => String(text).replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
  const candidatePath86 = path => /^(?:index\.html|admin\.html|css\/[\w.-]+\.css|js\/(?:chat-[\w.-]+|ark-user-suite-v80|ark-user-tabs-v83|ark-admin-user-suite-v1)\.js|lib\/gen\/(?:chat|code|image|video|common|agent-v80|agent-v86)\.js)$/.test(path) && validPath(path);
  async function digest86(text){const bytes=new TextEncoder().encode(cleanText86(text));return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
  function showEvolution86(text, kind){const out=$('ark86EvolutionStatus');if(out)out.textContent=text;if(kind)notice(text,kind);}
  function renderEvolution86(){
    const out=$('ark86EvolutionResults'), saveButton=$('ark86EvolutionExport');
    if(!out||!saveButton)return;
    out.replaceChildren();saveButton.disabled=!evolution86?.files?.length||state.busy;
    if(!evolution86)return;
    const result=evolution86;
    out.append(el('p',`Đã kiểm tra ${result.reviewed} đoạn lượt này; tiến độ ${result.covered}/${result.total} đoạn đã chọn; ${result.attempts} lượt API, ${result.files.length} file có đề xuất. ${result.stopped?'Đã dừng. ':''}Mọi phát hiện và bản vá vẫn cần kiểm thử thực thi.`, 'msg'));
    for(const row of result.findings){
      const entry=el('details');entry.append(el('summary',`${row.path} · ${row.status} · ${row.title}`));
      entry.append(el('p',row.reason||'', 'msg'));
      if(row.evidence){const pre=el('pre',row.evidence);pre.style.whiteSpace='pre-wrap';entry.append(pre);}
      if(row.edits)for(const change of row.edits){const pre=el('pre',`--- CŨ ---\n${change.old}\n+++ MỚI +++\n${change.new}`);pre.style.whiteSpace='pre-wrap';pre.style.maxHeight='260px';pre.style.overflow='auto';entry.append(pre);}
      out.append(entry);
    }
  }
  async function loadEvolutionMetrics86(){
    const button=$('ark86EvolutionMetrics');if(!button||button.disabled)return;button.disabled=true;
    startJob('ark86-quality','Đang đọc số liệu chất lượng từ D1…');
    try{
      const response=await fetch('/api/admin/evolution-v86',{credentials:'same-origin',cache:'no-store'});
      const data=await response.json();if(!response.ok)throw Error(data.error||`HTTP ${response.status}`);
      const box=$('ark86EvolutionMetricRows');box.replaceChildren();box.append(el('p',data.scope,'msg'));
      if(!data.items?.length)box.append(el('p','Chưa có số liệu usage trong hai giai đoạn.','msg'));
      for(const item of (data.items||[]).slice(0,12)){
        const current=item.recent,previous=item.previous;
        const describe=p=>p?`${p.requests} lượt · ${p.failed} lỗi (${p.failure_rate??'—'}%) · ${p.mean_ms} ms · ${p.tokens} token`:'Chưa có dữ liệu';
        box.append(el('p',`${item.task} | 7 ngày gần đây: ${describe(current)} | 7 ngày trước: ${describe(previous)}`,'msg'));
      }
      endJob('ark86-quality','Đã đọc số liệu đã ghi; không gọi model.','ok');
    }catch(e){$('ark86EvolutionMetricRows').textContent='Không đọc được số liệu.';endJob('ark86-quality',String(e.message||e),'err');}
    finally{button.disabled=false;}
  }
  async function runEvolution86(){
    if(state.busy||srLaunchLock||evolutionLock86)return;
    if(!window.ARKSRGuardV4?.applyEdits)return notice('Thiếu bộ xác minh bản vá hiện có.','err');
    evolutionLock86=true;
    try{
      const wanted=selected(), files=state.files.filter(f=>wanted.has(f.path));
      if(!files.length)return notice('Hãy nạp mã nguồn và chọn file cần cải tiến.','warn');
      const focus=String($('srFocus').value||'').trim().slice(0,400);
      const priority=String($('ark86EvolutionPriority').value||'all');
      const filters={chat:/chat|memory|deliverable-intent|index\.html/i,agent:/agent|context|models|verify/i,ui:/\.css$|\.html$|ark-user|ark-admin/i,files:/artifact|data|export|image|library/i};
      const relevant=files.filter(f=>priority==='all'||filters[priority]?.test(f.path));
      if(!relevant.length)return notice('Không có file được chọn phù hợp nhóm ưu tiên.','warn');
      const all=relevant.flatMap(f=>chunks(f).map(part=>({f,part})));
      // Prioritize deterministic Test Lab failure paths, then paths/lines in stable order.
      const failPaths=new Set((state.testReport?.results||[]).filter(x=>x.status==='fail').flatMap(x=>x.paths||[]));
      all.sort((a,b)=>Number(failPaths.has(b.f.path))-Number(failPaths.has(a.f.path))||a.f.path.localeCompare(b.f.path)||a.part.startLine-b.part.startLine);
      const sameScan=evolutionScan86&&evolutionScan86.focus===focus&&evolutionScan86.priority===priority&&evolutionScan86.files.length===relevant.length&&relevant.every((f,i)=>f===evolutionScan86.files[i]);
      const scan=sameScan?evolutionScan86:{focus,priority,files:relevant,done:new Set()};
      const tasks=all.filter(x=>!scan.done.has(srCheckKey(x.part))).slice(0,6);
      if(!tasks.length)return notice(all.length?'Đã review hết source đã chọn trong vòng này. Xuất đề xuất nếu có, rồi chọn Vòng mới khi cần.':'Không có đoạn hợp lệ.','info');
      if(!await askAction(`Cho phép gửi tối đa ${tasks.length} đoạn source đã chọn và tối đa 4 đề xuất sửa đến gateway AI hiện tại? Có thể phát sinh phí và fallback nội bộ. Chỉ tạo bản đề xuất, không sửa hoặc deploy tự động. Kết quả lượt trước sẽ được thay thế; hãy tải xuống trước nếu cần.`,{ok:'Bắt đầu',label:'Xác nhận tự cải tiến'}))return notice('Đã hủy tự cải tiến.','info');
      if(state.busy||srLaunchLock||files.some(f=>!state.files.includes(f)))return notice('Nguồn hoặc tác vụ đã thay đổi. Hãy bắt đầu lại.','warn');
      busy(true);state.stop=false;evolutionScan86=scan;const result={reviewed:0,covered:scan.done.size,total:all.length,attempts:0,files:[],findings:[],stopped:false};evolution86=result;
      startJob('ark86-evolution','Đang phân tích các đoạn mã được chọn…');
      const seen=new Set(), findings=[];
      try{
        for(const {f,part} of tasks){
          if(state.stop)break;
          showEvolution86(`Review ${f.path}:${part.startLine} · ${result.reviewed}/${tasks.length}`);
          try{
            result.attempts++;
            const data=await request({action:'review',file:part,focus:(focus+'\nChỉ nhận lỗi có bằng chứng nguyên văn; giữ cấu trúc, giao diện, phân quyền, không tạo backup.').slice(0,500)});
            if(!Array.isArray(data?.issues))throw Error('API không trả danh sách phát hiện.');
            result.reviewed++;scan.done.add(srCheckKey(part));result.covered=scan.done.size;
            for(const x of data.issues.slice(0,5)){
              if(!x||typeof x.evidence!=='string'||!x.evidence.trim()||!part.content.includes(x.evidence))continue;
              const key=f.path+'\0'+x.evidence;if(seen.has(key))continue;seen.add(key);
              findings.push({f,issue:x});
            }
          }catch(e){result.findings.push({path:f.path,status:'API lỗi',title:'Review chưa hoàn tất',reason:String(e.message||e).slice(0,250)});if(e.auth){state.stop=true;break;}}
        }
        const severity={critical:4,high:3,medium:2,low:1};findings.sort((a,b)=>(severity[b.issue.severity]||0)-(severity[a.issue.severity]||0));
        const candidates=new Map();let budget=4;
        for(const {f,issue} of findings){
          const row={path:f.path,title:String(issue.title||'Phát hiện AI').slice(0,180),severity:String(issue.severity||''),status:'Cần duyệt',reason:'Chưa có kiểm thử thực thi.',evidence:String(issue.evidence).slice(0,240)};
          result.findings.push(row);
          if(state.stop||budget<=0){row.reason='Đã hết ngân sách lượt này hoặc đã dừng.';continue;}
          if(!candidatePath86(f.path)||window.ARKSRGuardV4.needsManual?.(f.path,issue)){row.reason='File hoặc phát hiện ngoài phạm vi tự tạo bản vá; dùng Self-Review thủ công.';continue;}
          const previous=candidates.get(f.path), code=previous?.content||f.content;
          if(code.indexOf(issue.evidence)<0||code.indexOf(issue.evidence)!==code.lastIndexOf(issue.evidence)){row.reason='Bằng chứng không còn khớp duy nhất.';continue;}
          const part=contextOf(code,issue.evidence,f.path);if(!part){row.reason='Thiếu ngữ cảnh sửa.';continue;}
          budget--;result.attempts++;
          showEvolution86(`Đề xuất sửa ${f.path} · còn ${budget} lượt patch`);
          try{
            const answer=await request({action:'patch',file:part,issue});
            if(!Array.isArray(answer?.edits)||answer.edits.length<1||answer.edits.length>3)throw Error('Bản vá không đúng hợp đồng.');
            const draft=window.ARKSRGuardV4.applyEdits(code,answer.edits,issue,f.path);
            if(draft===code||draft.length>MAX_FILE||PRIVATE.test(draft))throw Error('Bản sửa không hợp lệ hoặc có dấu hiệu bí mật.');
            candidates.set(f.path,{path:f.path,original:f.content,content:draft});
            row.status='Có bản vá';row.reason='Đã đối chiếu đoạn gốc; chưa chạy code. '+String(answer.explanation||'').slice(0,200);row.edits=answer.edits.map(e=>({old:e.old,new:e.new}));
          }catch(e){row.reason=String(e.message||e).slice(0,250);if(e.auth)state.stop=true;}
        }
        result.files=[...candidates.values()];result.stopped=state.stop;
        showEvolution86(`Lượt này đã xem ${result.reviewed} đoạn, tiến độ ${result.covered}/${all.length}; ${result.files.length} file có đề xuất, ${result.findings.filter(x=>x.status!=='Có bản vá').length} mục còn cần kiểm tra. Chưa áp dụng.`);
        endJob('ark86-evolution',$('ark86EvolutionStatus').textContent,result.stopped||result.covered<all.length||!result.files.length?'warn':'ok');
      }catch(e){endJob('ark86-evolution',String(e.message||e),'err');}
      finally{busy(false);renderEvolution86();}
    }finally{evolutionLock86=false;}
  }
  async function exportEvolution86(){
    const result=evolution86;if(!result?.files?.length||state.busy||evolutionLock86)return;
    evolutionLock86=true;const button=$('ark86EvolutionExport');button.disabled=true;
    try{
      const files=[];
      for(const item of result.files){
        if(!candidatePath86(item.path)||!state.files.some(f=>f.path===item.path&&f.content===item.original))throw Error('Nguồn đã thay đổi; cần review lại.');
        files.push({path:item.path,original_sha256:await digest86(item.original),patched_sha256:await digest86(item.content),content:cleanText86(item.content)});
      }
      const plan={schema:'ark-evolution-v86',createdAt:new Date().toISOString(),reviewed:result.reviewed,total:result.total,verification:'proposed_not_executed',files};
      const bytes=new Blob([JSON.stringify(plan,null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(bytes);
      const a=document.createElement('a');a.href=url;a.download='ARK_EVOLUTION_PLAN_V86.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
      notice('Đã xuất đề xuất. Dùng scripts/ark-evolution-v86.py --check để xem diff và mã phê duyệt.','ok');
    }catch(e){notice(String(e.message||e),'err');}finally{button.disabled=false;evolutionLock86=false;}
  }

  async function activate(call) {
    state.call = call;

    if (state.started) return;
    state.started = true;
    $("ark86EvolutionMetrics")?.addEventListener("click",loadEvolutionMetrics86);
    $("ark86EvolutionRun")?.addEventListener("click",runEvolution86);
    $("ark86EvolutionExport")?.addEventListener("click",exportEvolution86);
    $("ark86EvolutionReset")?.addEventListener("click",async()=>{
      if(state.busy||evolutionLock86)return;
      if(!await askAction("Bắt đầu vòng review mới? Tiến độ và đề xuất chưa xuất của vòng này sẽ được xóa.",{ok:"Vòng mới",label:"Xác nhận"}))return;
      if(state.busy||evolutionLock86)return;
      evolutionScan86=null;evolution86=null;renderEvolution86();showEvolution86("Đã đặt lại vòng review.","info");
    });

    $("srFolder").addEventListener(
      "change",
      e => importFiles(e.target.files)
    );

    $("srChoose").addEventListener(
      "change",
      e => importFiles(e.target.files)
    );

    $("srAll").addEventListener(
      "click",
      () => {
        const boxes = [...$("srFileList").querySelectorAll("input[type=checkbox]")];
        boxes.forEach(x => { x.checked = true; });
        notice(boxes.length ? `Đã chọn ${boxes.length} file mã nguồn.` : "Chưa có file để chọn.",
          boxes.length ? "info" : "warn");
      }
    );

    $("srNone").addEventListener(
      "click",
      () => {
        const boxes = [...$("srFileList").querySelectorAll("input[type=checkbox]")];
        boxes.forEach(x => { x.checked = false; });
        notice(boxes.length ? `Đã bỏ chọn ${boxes.length} file.` : "Chưa có file để bỏ chọn.",
          boxes.length ? "info" : "warn");
      }
    );

    $("srRunTests").addEventListener(
      "click",
      () => testCases(true)
    );

    $("srCopyTests").addEventListener(
      "click",
      () => {
        if (!state.testReport) testCases(true);
        if (state.testReport)
          copyText(JSON.stringify(state.testReport, null, 2), "báo cáo Test Lab");
      }
    );

    $("srReview").addEventListener(
      "click",
      review
    );

    $("srFixAll").addEventListener(
      "click",
      patchAll
    );

    $("srStop").addEventListener(
      "click",
      () => {
        state.stop = true;
        srDash()?.stopping();

        status("Đang dừng sau lượt API hiện tại…");
        notice("Đã yêu cầu dừng; đợi lượt API hiện tại kết thúc.", "warn");
      }
    );

    $("srClear").addEventListener(
      "click",
      async () => {
        if (!(await askAction("Xóa bản chụp mã nguồn đã lưu trong trình duyệt?",
          { ok: "Xóa bản chụp", danger: true, label: "Xác nhận xóa" }))) {
          return;
        }

        try {
          await snapshot(
            undefined,
            true
          );
        } catch (e) {
          console.warn(e);
          status("Không thể xóa bản chụp khỏi IndexedDB.", true);
          notice("Không thể xóa bản chụp: " + (e.message || String(e)), "err");
          return;
        }

        try { await srCheckpoint(undefined,true); } catch(e) { console.warn(e); }
        state.files = [];
        evolution86=null;evolutionScan86=null;renderEvolution86();
        state.reviews.clear();
        state.patches.clear();
        state.testReport = null;

        $("srResults").replaceChildren();
        $("srTestResults").replaceChildren();

        $("srTestSummary").textContent =
          "Đã xóa bản chụp mã nguồn.";

        drawFiles();

        status("Đã xóa bản chụp của tài khoản này.");
        notice("Đã xóa bản chụp mã nguồn của tài khoản này.", "ok");
      }
    );

    try {
      const files = await snapshot();

      if (Array.isArray(files)) {
        state.files = files;

        drawFiles();
        testCases();

        status(
          `Đã khôi phục ${files.length} file từ lần chọn trước. ` +
          "Nếu code đã thay đổi, hãy chọn lại thư mục."
        );
        await srRestoreNotice();

      } else {
        drawFiles();
      }

    } catch {
      drawFiles();

      status("Không dùng được IndexedDB. Vẫn có thể chọn file trong phiên này.", true);
      notice("Không truy cập được IndexedDB; bản chụp sẽ không được khôi phục.", "warn");
    }
  }

  // ARK_SR_FIX_PACKAGES_V2_20261114
  // ARK_SR_FIX_BRIDGE_V2 — scoped exporter; share ONLY reviewed findings and selected source.
  function srFixSummaryV2() {
    const active = $('srFileList');
    const wanted = active ? selected() : new Set(state.files.map(f=>f.path));
    const picked = state.files.filter(f=>wanted.has(f.path));
    const counts={critical:0,high:0,medium:0,low:0,other:0};
    let found=0;
    for(const f of picked){
      for(const issue of state.reviews.get(f.path)||[]){
        if(!issue||issue.blocked||!issue.evidence)continue;
        const s=srFixSeverityV2(issue.severity);counts[s]++;found++;
      }
    }
    const dash=window.ARKReviewDashboardV1?.snapshot?.();
    const total=picked.reduce((n,f)=>n+chunks(f).length,0);
    return {counts,found,busy:state.busy,reviewed:dash?.reviewedChunks||0,total,
      completedFiles:dash?.completedFiles||0,totalFiles:picked.length};
  }
  function srFixSeverityV2(s) {
    const v=String(s||'').toLowerCase().trim();
    if(/^(critical|blocker|fatal|nghiêm trọng)$/.test(v))return 'critical';
    if(/^(high|cao|serious|major)$/.test(v))return 'high';
    if(/^(medium|moderate|trung bình|trungbinh)$/.test(v))return 'medium';
    if(/^(low|minor|thấp|thap|info|informational)$/.test(v))return 'low';
    return 'other';
  }
  async function srFixGenerateV2(level, notify=()=>{}) {
    if(state.busy)throw new Error('Đang có tác vụ khác. Hãy kết thúc Review trước khi tạo gói.');
    if(!window.ARKTestCases?.exactPatch || !window.ARKSRGuardV4?.applyEdits)throw new Error('Thiếu bộ xác minh bản vá Self-Review V4.');
    const wants=selected();
    const plans=state.files.filter(f=>wants.has(f.path)).map(f=>({f,issues:(state.reviews.get(f.path)||[])
      .filter(x=>x&&!x.blocked&&typeof x.evidence==='string'&&x.evidence.length&&
        (level==='all'||srFixSeverityV2(x.severity)===level))})).filter(x=>x.issues.length);
    const total=plans.reduce((n,x)=>n+x.issues.length,0);
    if(!total)throw new Error('Không có phát hiện phù hợp để tạo gói.');
    if(total>1500)throw new Error('Quá 1500 lỗi trong một gói. Hãy tạo gói từng mức độ để tránh quá tải API.');
    const results=[];const outputs=[];let done=0,filesDone=0;
    state.stop=false;busy(true);
    try {
      for(const plan of plans){
        const f=plan.f;let patched=f.content,changes=0,failed=0;
        for(const issue of plan.issues){
          if(state.stop){results.push({path:f.path,title:issue.title,severity:srFixSeverityV2(issue.severity),
            line:issue.line,status:'skipped',reason:'Đã dừng theo yêu cầu.'});done++;continue;}
          const row={path:f.path,title:String(issue.title||'Vấn đề'),severity:srFixSeverityV2(issue.severity),
            line:issue.line,status:'manual',reason:''};
          notify({done,total,filesDone,filesTotal:plans.length,path:f.path});
          if(!issue.evidence || patched.indexOf(issue.evidence)<0 || patched.indexOf(issue.evidence)!==patched.lastIndexOf(issue.evidence)){
            row.reason='Đoạn bằng chứng đã thay đổi hoặc không còn khớp duy nhất sau các bản vá trước.';
          }else{
            const part=contextOf(patched,issue.evidence,f.path);
            if(!part){row.reason='Không tìm thấy ngữ cảnh để tạo bản vá.';}
            else{
              try{
                const response=await request({action:'patch',file:part,issue});
                if(!Array.isArray(response?.edits)||response.edits.length<1||response.edits.length>3)
                  throw new Error('API không trả về 1-3 thay thế hợp lệ.');
                const draft=window.ARKSRGuardV4.applyEdits(patched,response.edits,issue,f.path);
                if(draft===patched)throw new Error('AI không thực hiện thay đổi nội dung.');
                patched=draft;changes+=1;row.status='patched';row.reason='Đã tạo bản vá, chưa xác nhận bằng test thực thi.';
              }catch(e){
                row.reason=String(e?.message||e).slice(0,280);
                if(e?.auth){state.stop=true;row.reason='Phiên Admin không hợp lệ. Đăng nhập lại trước khi thử tiếp.';}
              }
            }
          }
          if(row.status!=='patched')failed++;
          row.id=window.ARKSRGuardV4.findingId(f.path,issue);
          results.push(row);done++;
          notify({done,total,filesDone,filesTotal:plans.length,path:f.path});
        }
        filesDone++;
        if(patched!==f.content)outputs.push({path:f.path,original:f.content,patched,patchedCount:changes,failedCount:failed});
        notify({done,total,filesDone,filesTotal:plans.length,path:f.path});
      }
    }finally{busy(false);}
    return {files:outputs,findings:results,tests:state.testReport?.summary||null,stopped:state.stop};
  }
  window.ARKSRFixExportV2=Object.freeze({version:'ARK_SR_FIX_BRIDGE_V2',summary:srFixSummaryV2,generate:srFixGenerateV2});

  window.ARKSelfReview = {
    getRepairSnapshotV71(){return (Array.isArray(state.files)?state.files:[]).filter(f=>f&&typeof f.path==='string'&&typeof f.content==='string').map(f=>({path:f.path,content:f.content}));},

    // ARK_SR_CODE_WORKSPACE_SNAPSHOT_V3: browser-only, no server endpoint or auto apply.
    workspaceSnapshot(path = '') {
      if(state.busy && !path)return {files:[],patches:[],findings:[],busy:true,stop:state.stop};
      const edits=[...state.patches.entries()].map(([name,item])=>({
        path:name,content:String(item?.content??''),count:Number(item?.count)||0,
        failed:Number(item?.failed)||0
      }));
      const names=new Set(edits.map(x=>x.path));
      const files=state.files.filter(f=>path?f.path===path:names.has(f.path))
        .map(f=>({path:f.path,content:f.content}));
      const findings=[...state.reviews.entries()].flatMap(([name,issues])=>
        (issues||[]).filter(x=>x&&!x.blocked).map(x=>({
          path:name,title:String(x.title||'Vấn đề'),severity:String(x.severity||'unknown')
        })));
      return {files,patches:edits,findings,busy:state.busy,stop:state.stop};
    },

    resumeVersion: "ARK_SR_RESUME_FALLBACK_V1_20261113",
    activate,
    version: "ARK_SR_TOAST_FIX_V2_20261113"
  };
})();