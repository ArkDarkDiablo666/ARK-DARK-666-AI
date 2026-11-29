/* ARK_ADMIN_NOTEBOOK_STANDALONE_V5_20261117
   Move, never clone, the existing Notebook node. Preserve cells/IndexedDB.
*/
(() => {
  'use strict';
  if (window.ARKAdminNotebookTabV5) return;
  const $ = id => document.getElementById(id);
  const toast = (s, kind='info') => {
    if (window.ARKToastSyncV33?.notify) window.ARKToastSyncV33.notify(s,kind);
    else if (typeof window.ARKAdminToast === 'function') window.ARKAdminToast(s,kind);
  };
  function mount() {
    const panel = $('v-quick-code'), host = $('arkQuickCodeHostV4') || $('arkQuickCodeHostV5');
    const runner = $('arkUsRunner'), notebook = $('arkNotebookV2');
    if (!panel || !host || !runner || !notebook || !runner.contains(notebook)) {
      return false;
    }
    if (runner.parentElement !== host) host.appendChild(runner);
    runner.hidden = false;
    runner.removeAttribute('aria-hidden');
    runner.classList.add('ark-quick-standalone-v5');
    const oldTab = document.querySelector('#arkUsTabs [data-us-mode="quick"]');
    oldTab?.remove();
    return true;
  }
  function activate() {
    if (!mount()) {
      toast('Không tìm thấy Notebook để hiển thị ở tab Biên dịch nhanh.','err');
      return false;
    }
    // Notebook may have started while hidden. Refresh only its editor layout.
    try { window.ARKNotebookV2?.activate?.(); } catch (e) {
      console.warn('[ARK Notebook V5] activation:',e);
    }
    return true;
  }
  function boot() {
    if (!mount()) console.warn('[ARK Notebook V5] Chưa tìm thấy cấu trúc Notebook V2.');
  }
  window.ARKAdminNotebookTabV5 = Object.freeze({version:'V5',activate,mount});
  // Older admin show() implementations may still refer to the V4 controller.
  window.ARKAdminNotebookLayoutV4 = Object.freeze({activate,mount});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();
