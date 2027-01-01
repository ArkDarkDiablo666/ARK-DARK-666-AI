/* ARK_STUDIO_BINARY_V44 */
/* ARK AI Admin Studio V29 — uses the EXISTING Admin toast, no parallel toast UI. */
(() => {
  'use strict';
  if (window.ARKStudioV29) return;
  const $ = id => document.getElementById(id);
  const BASE = 'http://127.0.0.1:8765';
  let result = null, draft = '', proposalMeta=null, proposalOwner=null, pendingCode = null, active = false;
  let lastNotice = '', lastNoticeAt = 0, oncePending = false;
  const gid = () => sessionStorage.getItem('adm_gid') || '';
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The Admin toast is exported by a tiny hook inside its existing inline script.
  // Never create a second toast host or a second stack of success notifications.
  function notify(text, kind = 'info', ms = 4200) {
    const value = String(text || '').trim();
    if (!value) return null;
    const now = Date.now(), key = kind + '|' + value;
    if (key === lastNotice && now - lastNoticeAt < 1800) return null;
    lastNotice = key; lastNoticeAt = now;
    const host = window.ARKAdminToast;
    if (typeof host === 'function') return host(value, kind, ms);
    // Only inline status when the base Admin toast has not loaded yet.
    return null;
  }
  function status(text, kind = '') {
    const el = $('arkStStatus');
    if (!el) return;
    el.textContent = String(text || '');
    el.dataset.kind = kind;
  }
  function animateResult() {
    const el = $('arkStDetail');
    if (!el || reducedMotion()) return;
    el.classList.remove('arkst-result-updated');
    void el.offsetWidth;
    el.classList.add('arkst-result-updated');
  }
  function details(text) {
    const el = $('arkStDetail');
    if (!el) return;
    el.textContent = String(text || '');
    animateResult();
  }
  function progress(label) {
    status(label, 'busy');
    const host = window.ARKAdminToast;
    let handle = typeof host === 'function' ? host(label, 'run', 0) : null;
    let closed = false;
    return {
      finish(text, kind = 'ok', ms = 4500) {
        if (closed) return;
        closed = true;
        status(text, kind === 'err' ? 'error' : kind === 'warn' ? 'warn' : 'ok');
        if (handle && typeof handle.finish === 'function') handle.finish(text, kind, ms);
        else {
          if (typeof handle === 'function') handle();
          notify(text, kind, ms);
        }
      },
      close() {
        if (closed) return;
        closed = true;
        if (typeof handle === 'function') handle();
      }
    };
  }
  async function withActivity(button, label, fn) {
    if (active) return;
    active = true;
    const panel = $('v-studio');
    if (button) button.disabled = true;
    if (panel) panel.dataset.arkstBusy = 'true';
    let task = null;
    try {
      const data = await fn(() => {
        task = progress(label);
        return task;
      });
      return data;
    } catch (error) {
      const text = String(error?.message || error || 'Không thể thực hiện tác vụ');
      if (task) task.finish(text, 'err', 7000);
      else { status(text, 'error'); notify(text, 'err', 6500); }
      return null;
    } finally {
      active = false;
      if (button) button.disabled = false;
      if (panel) delete panel.dataset.arkstBusy;
    }
  }
  async function api(action, body = {}) {
    const headers = {'x-google-id': gid(), 'Content-Type': 'application/json'};
    const r = await fetch('/api/admin/ark-studio', {
      method: action ? 'POST' : 'GET', headers,
      body: action ? JSON.stringify({action, ...body}) : undefined, cache: 'no-store'
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(data.error || 'HTTP ' + r.status);
    return data;
  }
  // Silent on TAB CHANGES: no toast for opening/closing/navigating the Studio.
  async function gate() {
    try {
      await api();
      if (!oncePending) {
        oncePending = true;
        readPending().catch(() => { oncePending = false; });
      }
      if (!active) status('Admin đã xác thực — sẵn sàng thực hiện tác vụ', 'ok');
      return true;
    } catch (error) {
      if (!active) status('Chưa được xác thực Admin: ' + error.message, 'error');
      return false;
    }
  }
  function ensureRights() {
    if (!$('arkStOwnership')?.checked) throw Error('Hãy xác nhận quyền sử dụng mã nguồn/ứng dụng.');
  }
  function requireAdmin() {
    return gate().then(ok => { if (!ok) throw Error('Không có quyền Admin hoặc phiên đăng nhập đã hết hạn.'); });
  }
  function parseGithub() {
    const value = $('arkStGithub').value.trim();
    if (!/^https:\/\/github\.com\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+\/?(?:\?.*)?$/.test(value)) {
      throw Error('Cần link repo public dạng https://github.com/owner/repo');
    }
    return value.split('?')[0];
  }
  async function runGithub(mode) {
    const button = $(mode === 'propose' ? 'arkStPropose' : 'arkStGithubRun');
    return withActivity(button, mode === 'propose' ? 'AI đang phân tích repo và đề xuất nâng cấp…' : 'Đang đọc cấu trúc GitHub…', async begin => {
      ensureRights();
      await requireAdmin();
      const url = parseGithub(), requirement = $('arkStRequirement').value.trim();
      draft='';proposalMeta=null;proposalOwner=null;$('arkStProposalZip').disabled=true;$('arkStDownloadPy').disabled=true;
      const running = begin();
      const owner=gid();const data = await api(mode, {url, requirement, output: $('arkStTarget').value});if(!owner||owner!==gid())throw Error('Phiên Admin đã thay đổi.');
      result = null;
      if (mode === 'inspect') {
        details(`REPO: ${data.full_name}\nBranch: ${data.branch}\nNgôn ngữ: ${data.language || 'không rõ'}\n\n${data.description || ''}\n\nFILES:\n${(data.files || []).map(f => ' • ' + f.path).join('\n')}\n\nLƯU Ý:\n${(data.warnings || []).join('\n')}`);
        const warning = Array.isArray(data.warnings) && data.warnings.length;
        running.finish(warning ? 'Đã đọc repo; có lưu ý cần xem' : 'Đã đọc cấu trúc GitHub', warning ? 'warn' : 'ok');
      } else {
        draft = data.text || '';proposalOwner=owner;proposalMeta={url,requirement,truncated:!!data.truncated,created:new Date().toISOString()};$('arkStProposalZip').disabled=!draft.trim();
        details(draft);
        $('arkStDownloadPy').disabled = !/```(?:python|py)|^#!|^import /m.test(draft);
        running.finish(data.truncated ? 'Bản thảo AI có thể bị cắt; cần kiểm tra trước khi sử dụng' : 'AI đã tạo bản thảo source/script; cần duyệt trước khi chạy', data.truncated ? 'warn' : 'ok');
      }
    });
  }
  function localKey() { return $('arkStLocalKey').value.trim(); }
  async function local(path, data = null) {
    const key = localKey();
    if (!key) throw Error('Nhập mã companion được in trong PowerShell');
    const r = await fetch(BASE + path, {
      method: data ? 'POST' : 'GET',
      headers: {'X-ARK-REA-Key': key, ...(data ? {'Content-Type': 'application/json'} : {})},
      body: data ? JSON.stringify(data) : undefined, cache: 'no-store'
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(out.error || 'Local HTTP ' + r.status);
    return out;
  }
  const fileB64 = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(Error('Không đọc được file'));
    reader.readAsDataURL(file);
  });
  async function build() {
    return withActivity($('arkStBuild'), 'Đang phân tích và đóng gói trên máy cục bộ…', async begin => {
      ensureRights();
      await requireAdmin();
      const url = $('arkStGithub').value.trim();
      const file = $('arkStFile').files[0] || (!url ? pendingCode : null);
      const target = $('arkStTarget').value;
      // ARK_STUDIO_V30_NATIVE_BUILD: explicit opt-in; only for a trusted uploaded ZIP.
      const nativeBuild = !!$('arkStNativeBuild')?.checked;
      if (nativeBuild && target !== 'desktop') throw Error('Chỉ cho phép build EXE khi chọn Windows/Desktop.');
      if (nativeBuild && !$('arkStFile').files[0]) throw Error('Chỉ build EXE từ ZIP bạn tải lên và đã kiểm tra, không build trực tiếp GitHub.');
      if (!file && !url) throw Error('Chọn ZIP/APK/EXE hoặc cung cấp URL GitHub public');
      if (file && file.size > 35 * 1024 * 1024) throw Error('File quá 35 MiB');
      result = null; $('arkStDownload').disabled = true;
      const running = begin();
      const payload = file
        ? {filename: file.name, content_base64: await fileB64(file), output: target, requirements: $('arkStRequirement').value, native_build: nativeBuild, authorized: true}
        : {url: parseGithub(), output: target, requirements: $('arkStRequirement').value, authorized: true};
      result = await local(file ? '/analyze' : '/repo-build', payload);
      details(`Nguồn: ${result.source}\nLoại kết quả: ${result.result_label}\nTệp: ${result.files_count}\nWeb có sẵn: ${result.web_source_detected ? 'Có' : 'Không'}\nREA: ${result.rea?.status || 'n/a'}\nKiểm kê: ${result.binary_inspection?.status || result.binary_inspection?.format || 'n/a'}\nJADX: ${result.binary_inspection?.source_files || 0} tệp (nếu đã bật và có công cụ)\nNative EXE: ${result.native_build?.status || 'không yêu cầu'} ${result.native_build?.detail || ''}\n\n${result.result_type === 'analysis_only' ? 'CHỈ BÁO CÁO PHÂN TÍCH, CHƯA CÓ ỨNG DỤNG CHẠY ĐƯỢC.' : 'ĐÃ TẠO GÓI MÃ NGUỒN. Electron/Android cần build và kiểm thử thêm.'}`);
      $('arkStDownload').disabled = false;
          // ARK_STUDIO_V30_AUTO_DOWNLOAD — one click Build -> Download ZIP, never claim native EXE/APK.
          let downloaded = false, autoError = '';
          if ($('arkStAutoDownload')?.checked) {
            try {
              const url = BASE + '/download/' + encodeURIComponent(result.job_id);
              const fetched = await fetch(url, {headers: {'X-ARK-REA-Key': localKey()}, cache:'no-store'});
              if (!fetched.ok) throw Error('HTTP ' + fetched.status);
              const blob = await fetched.blob();
              if (!blob.size) throw Error('ZIP trả về trống');
              saveBlob(blob, (result.source || 'project').replace(/\.[^.]+$/, '') + '_' + result.requested_output + '.zip');
              downloaded = true;
            } catch (e) { autoError = String(e.message || e); }
          }
          if (autoError) {
            running.finish('Đã đóng gói nhưng tự tải thất bại: '+autoError+' — dùng nút Tải ZIP.', 'warn');
          } else {
        // ARK_STUDIO_V30_NATIVE_RESULT: report actual artifacts rather than confusing ZIP with EXE.
        if (nativeBuild && result.native_build?.status !== 'ok') {
          running.finish('Đã đóng gói nhưng chưa tạo được EXE: '+(result.native_build?.detail || result.native_build?.status || 'không rõ')+'. Xem native_build.log.', 'warn');
        } else {
          const nativeOk=result.native_build?.status==='ok';
          const message=nativeOk?'Đã tạo EXE Windows chưa ký số trong ZIP.' :
            result.result_type==='analysis_only'?'Đã tạo báo cáo phân tích; chưa có ứng dụng chạy được.':
            'Đã tạo ZIP mã nguồn, chưa phải EXE/APK biên dịch.';
          running.finish(message+(downloaded?' Đã gửi tải về máy.':''),result.result_type==='analysis_only'?'warn':'ok');
        }
          }
              });
  }
  function saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
  async function downloadPackage() {
    return withActivity($('arkStDownload'), 'Đang chuẩn bị ZIP…', async begin => {
      if (!result) throw Error('Chưa có ZIP để tải');
      const running = begin();
      const r = await fetch(BASE + '/download/' + encodeURIComponent(result.job_id), {
        headers: {'X-ARK-REA-Key': localKey()}
      });
      if (!r.ok) throw Error('Không tải được: HTTP ' + r.status);
      const blob = await r.blob();
      saveBlob(blob, (result.source || 'project').replace(/\.[^.]+$/, '') + '_' + result.requested_output + '.zip');
      running.finish('Đã gửi ZIP tới trình duyệt để tải', 'ok');
    });
  }
  async function downloadPython() {
    try{await requireAdmin();if(!proposalOwner||proposalOwner!==gid())throw Error('Phiên Admin đã thay đổi.');}catch(e){notify(e.message,'err');return;}
    const match = draft.match(/```(?:python|py)\s*\n([\s\S]*?)```/i);
    const py = match?.[1] || (draft.startsWith('#!') ? draft : '');
    if (!py) {
      status('AI chưa trả đoạn Python hoàn chỉnh; hãy kiểm tra bản thảo.', 'error');
      notify('AI chưa trả đoạn Python hoàn chỉnh', 'warn');
      return;
    }
    saveBlob(new Blob([py], {type: 'text/x-python;charset=utf-8'}), 'ark_repo_upgrade_proposal.py');
    status('Đã gửi script Python tới trình duyệt; hãy kiểm tra trước khi chạy', 'ok');
    notify('Đã chuẩn bị script Python để tải', 'ok');
  }
  async function downloadProposal(){return withActivity($('arkStProposalZip'),'Đang đóng gói bản đề xuất…',async begin=>{
    await requireAdmin();if(!proposalOwner||proposalOwner!==gid())throw Error('Phiên Admin đã thay đổi.');if(!draft.trim()||!proposalMeta)throw Error('Chưa có đề xuất AI.');const running=begin();const zip=window.ARKFileExportV64?.zipEntries;if(!zip)throw Error('Chưa nạp bộ ZIP dùng chung.');
    const files=[['PROPOSAL.md',draft],['manifest.json',JSON.stringify({schema:'ark-studio-proposal-v87',verification:'proposed_not_executed',...proposalMeta},null,2)],['README.txt','Bản đề xuất do AI tạo, chưa chạy hoặc xác minh. Không tự áp dụng/deploy. Đọc diff và dùng ARK Evolution để review trước khi áp dụng.']];
    const match=draft.match(/```(?:python|py)\s*\n([\s\S]*?)```/i);if(match?.[1])files.push(['proposal.py',match[1]]);
    saveBlob(zip(files),'ARK-studio-proposal.zip');running.finish('Đã chuẩn bị ZIP bản đề xuất (chưa kiểm thử).','ok');
  });}
  async function copy() {
    try {
      const text = $('arkStDetail').textContent;
      if (!text) throw Error('Chưa có nội dung để sao chép');
      await navigator.clipboard.writeText(text);
      status('Đã sao chép nội dung kết quả', 'ok');
      notify('Đã sao chép nội dung', 'ok');
    } catch (error) {
      status('Không sao chép được: ' + error.message, 'error');
      notify('Trình duyệt không cho phép sao chép', 'err');
    }
  }
  async function checkLocal() {
    return withActivity($('arkStCheck'), 'Đang kiểm tra companion cục bộ…', async begin => {
      await requireAdmin();
      const running = begin();
      const r = await fetch(BASE + '/health', {cache: 'no-store'});
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.ok) throw Error('Companion không sẵn sàng');
      running.finish('Companion hoạt động' + (data.rea_installed ? ' — đã nhận REA' : ' — chưa cài REA'), 'ok');
    });
  }
  async function readPending() {
    if (!('indexedDB' in window)) return;
    const db = await new Promise((resolve, reject) => {
      const q = indexedDB.open('ARK_ADMIN_BUILD_HANDOFF_V28', 1);
      q.onupgradeneeded = () => { if (!q.result.objectStoreNames.contains('jobs')) q.result.createObjectStore('jobs'); };
      q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error);
    });
    try {
      const data = await new Promise((resolve, reject) => {
        const q = db.transaction('jobs', 'readonly').objectStore('jobs').get('latest');
        q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error);
      });
      if (data?.blob && Date.now() - data.at < 86400000) {
        pendingCode = new File([data.blob], data.name || 'ark-code.zip', {type: 'application/zip'});
        const el = $('arkStPending');
        if (el) el.textContent = 'Đã nhận từ tab Code: ' + pendingCode.name + ' (' + Math.ceil(pendingCode.size / 1024) + ' KB)';
      }
    } finally { db.close(); }
  }
  function initialize() {
    const actions = [
      ['arkStGithubRun', () => runGithub('inspect')],
      ['arkStPropose', () => runGithub('propose')],
      ['arkStBuild', build],
      ['arkStDownload', downloadPackage],
      ['arkStDownloadPy', downloadPython],
      ['arkStProposalZip', downloadProposal],
      ['arkStCopy', copy],
      ['arkStCheck', checkLocal]
    ];
    for (const [id, fn] of actions) $(id)?.addEventListener('click', fn);
    const panel = $('v-studio');
    if (panel) {
      let previouslyHidden = panel.hidden;
      new MutationObserver(() => {
        const nowHidden = panel.hidden;
        if (nowHidden !== previouslyHidden) {
          previouslyHidden = nowHidden;
          if (!nowHidden) { gate(); animateResult(); }
        }
      }).observe(panel, {attributes: true, attributeFilter: ['hidden']});
      if (!panel.hidden) gate();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, {once: true});
  else initialize();
  window.ARKStudioV29 = {gate, notify, version: 29};
  window.ARKStudioV28 = window.ARKStudioV29;
})();
