/* ARK_COMPILER_UI_SYNC_V35_20261121: presentation only, no code execution changes. */
(() => {
  'use strict';
  if (window.ARKCompilerUISyncV35) return;
  const $ = id => document.getElementById(id);
  const root = $('arkNotebookV2'), panel = $('v-quick-code');
  if (!root || !panel) return;
  const KEY = 'ark_compiler_ui_v35_';
  const modes = ['stack','split'];
  function isHorizontal() {
    return root.dataset.ark20Layout === 'split' && matchMedia('(min-width: 1051px)').matches;
  }
  function percent(mode) {
    try {
      const n = Number(sessionStorage.getItem(KEY + mode));
      if (n >= 4 && n <= 96) return n;
    } catch (_) {}
    return 60;
  }
  function setRatio(p,save=true) {
    const mode = isHorizontal() ? 'split' : 'stack';
    const n = Math.max(4, Math.min(96, Number.isFinite(Number(p)) ? Number(p) : 60));
    root.style.setProperty('--ark35-code-fr', n + 'fr');
    root.style.setProperty('--ark35-result-fr', (100-n) + 'fr');
    if (save) try { sessionStorage.setItem(KEY + mode, String(n)); } catch (_) {}
  }
  function refreshEditor() {
    if (panel.hidden || root.classList.contains('ark-v14-compiler-open')) return;
    const cm = root.querySelector('.CodeMirror');
    if (cm?.CodeMirror?.refresh) try { cm.CodeMirror.refresh(); } catch (_) {}
  }
  let split;
  function installSplitter() {
    const panes = root.querySelector('.ark20-panes');
    const edit = panes?.querySelector(':scope > .nb-editor-host');
    const out = panes?.querySelector(':scope > .nb-results');
    if (!panes || !edit || !out || !root.classList.contains('ark20-ide')) return false;
    split = panes.querySelector(':scope > .ark35-splitter');
    if (!split) {
      split = document.createElement('div');
      split.className = 'ark35-splitter';
      split.setAttribute('role','separator');
      split.setAttribute('aria-label','Kéo để thay đổi kích thước vùng code và kết quả');
      split.setAttribute('tabindex','0');
      split.setAttribute('aria-valuemin','4');
      split.setAttribute('aria-valuemax','96');
      edit.after(split);
      split.addEventListener('pointerdown', startDrag);
      split.addEventListener('keydown', e => {
        const horizontal = isHorizontal();
        const direction = horizontal ? {'ArrowLeft':-5,'ArrowRight':5} : {'ArrowUp':-5,'ArrowDown':5};
        const key = e.key;
        if (!(key in direction) && !['Home','End'].includes(key)) return;
        e.preventDefault();
        const before = Number(split.getAttribute('aria-valuenow')) || 60;
        const want = key === 'Home' ? 4 : key === 'End' ? 96 : before + direction[key];
        setRatio(fitRatioToPane(want));
        split.setAttribute('aria-valuenow', String(Math.round(percent(horizontal ? 'split':'stack'))));
        refreshEditor();
      });
    }
    syncMode();
    return true;
  }
  function syncMode() {
    const mode = isHorizontal() ? 'split' : 'stack';
    setRatio(percent(mode),false);
    if (split) {
      split.setAttribute('aria-orientation',mode==='split'?'vertical':'horizontal');
      split.setAttribute('aria-valuenow',String(percent(mode)));
    }
    requestAnimationFrame(() => requestAnimationFrame(refreshEditor));
  }
  // Keep enough room to operate each pane, but never force a 20%-80% split.
  function fitRatioToPane(requested) {
    const r = root.querySelector('.ark20-panes')?.getBoundingClientRect();
    const total = isHorizontal() ? r?.width : r?.height;
    if (!total || !Number.isFinite(total)) return Math.max(4,Math.min(96,requested));
    const minCodePx = 30;
    const minOutputPx = 68;
    const lower = Math.max(4, 100 * minCodePx / total);
    const upper = Math.min(96, 100 - 100 * minOutputPx / total);
    // Unusually small screens: prioritize the result header instead of reversing bounds.
    if (upper < lower) return Math.max(4, Math.min(96, 50));
    return Math.max(lower, Math.min(upper, requested));
  }
  let outputOnlyButton = null;
  function setOutputOnly(on) {
    root.classList.toggle('ark38-output-only', !!on);
    if (outputOnlyButton) {
      outputOnlyButton.textContent = on ? 'Hiện lại code' : 'Chỉ kết quả';
      outputOnlyButton.setAttribute('aria-pressed',String(!!on));
      outputOnlyButton.title = on ? 'Khôi phục vùng code và kết quả' : 'Mở rộng kết quả chiếm toàn bộ workspace, kể cả Python/JS';
    }
    requestAnimationFrame(() => requestAnimationFrame(refreshEditor));
  }
  function setupOutputOnlyButton() {
    const bar = root.querySelector('#ark20Modes');
    if (!bar) return;
    outputOnlyButton = bar.querySelector('#ark38OutputOnly');
    if (!outputOnlyButton) {
      outputOnlyButton = document.createElement('button');
      outputOnlyButton.type = 'button';
      outputOnlyButton.id = 'ark38OutputOnly';
      outputOnlyButton.addEventListener('click', () => setOutputOnly(!root.classList.contains('ark38-output-only')));
      const before = bar.querySelector('#ark20RefreshPreview');
      if (before) bar.insertBefore(outputOnlyButton, before);
      else bar.append(outputOnlyButton);
      // A normal layout selection restores the editor automatically.
      bar.addEventListener('click', e => {
        if (e.target.closest('button[data-layout]')) setOutputOnly(false);
      },true);
    }
    setOutputOnly(root.classList.contains('ark38-output-only'));
  }
  function startDrag(e) {
    if (e.button !== 0 || root.dataset.ark20Layout === 'preview') return;
    e.preventDefault();
    const splitter = e.currentTarget;
    const panes = splitter.parentElement;
    splitter.setPointerCapture?.(e.pointerId);
    const move = evt => {
      const r = panes.getBoundingClientRect();
      const horizontal = isHorizontal();
      const total = horizontal ? r.width : r.height;
      if (!total) return;
      const start = horizontal ? r.left : r.top;
      const pos = horizontal ? evt.clientX : evt.clientY;
      const value = fitRatioToPane((pos-start)/total*100);
      setRatio(value);
      splitter.setAttribute('aria-valuenow',String(Math.round(value)));
      refreshEditor();
    };
    const end = () => {
      splitter.removeEventListener('pointermove',move);
      splitter.removeEventListener('pointerup',end);
      splitter.removeEventListener('pointercancel',end);
      refreshEditor();
    };
    splitter.addEventListener('pointermove',move);
    splitter.addEventListener('pointerup',end);
    splitter.addEventListener('pointercancel',end);
  }
  function updateBrowserTheme() {
    const frame = $('arkInlineFrameV14');
    try {
      const d = frame?.contentDocument;
      if (d?.documentElement) d.documentElement.dataset.theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    } catch (_) { /* Same-origin frame only. */ }
  }
  function boot() {
    if (!installSplitter()) return false;
    setupOutputOnlyButton();
    const frame = $('arkInlineFrameV14');
    frame?.addEventListener('load',updateBrowserTheme);
    updateBrowserTheme();
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      if (!panel.hidden) refreshEditor();
    }) : null;
    if (resize) resize.observe(root.querySelector('.nb-workbench') || root);
    const observer = new MutationObserver(records => {
      for (const r of records) {
        if (r.target === root && r.attributeName === 'data-ark20-layout') syncMode();
        if (r.target === root && r.attributeName === 'class') requestAnimationFrame(refreshEditor);
        if (r.target === panel && r.attributeName === 'hidden') requestAnimationFrame(() => requestAnimationFrame(refreshEditor));
        if (r.target === document.documentElement) updateBrowserTheme();
      }
    });
    observer.observe(root,{attributes:true,attributeFilter:['class','data-ark20-layout']});
    observer.observe(panel,{attributes:true,attributeFilter:['hidden']});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    window.addEventListener('resize',syncMode,{passive:true});
    window.ARKCompilerUISyncV35 = Object.freeze({version:'V38',setRatio,refreshEditor,setOutputOnly});
    return true;
  }
  let tries = 0;
  function schedule() {
    if (boot()) return;
    if (++tries < 40) setTimeout(schedule, 200);
    else console.warn('[ARK UI V35] Không tìm thấy layout V20; giữ nguyên giao diện cũ.');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',schedule,{once:true});
  else schedule();
})();
