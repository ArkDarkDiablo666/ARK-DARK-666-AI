/* ARK NAV NORMALIZE V10: preserve click handlers, align only the file-tools button. */
(() => {
  'use strict';
  if (window.__arkNavNormalizeV10) return;
  window.__arkNavNormalizeV10 = true;
  function apply() {
    const nodes = document.querySelectorAll('header button,header a,nav button,nav a');
    for (const el of nodes) {
      const title = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (title.length > 64 || !title.toLocaleLowerCase('vi').includes('công cụ tệp')) continue;
      el.classList.add('ark-filetools-nav-v10');
      const inAdminNav = !!el.closest('#tabs');
      const ref = inAdminNav ? document.querySelector('#tabs button[data-v]') : null;
      const h = ref?.getBoundingClientRect().height;
      if (Number.isFinite(h) && h >= 28 && h <= 48) el.style.setProperty('--ark-filetools-height', Math.round(h) + 'px');
      el.querySelectorAll('svg').forEach(svg => svg.classList.add('ark-filetools-icon-v10'));
    }
  }
  function boot() {
    apply();
    // Menus can be reconstructed after login or when tabs change.
    const top = document.querySelector('header');
    if (top) new MutationObserver(apply).observe(top, {childList: true, subtree: true});
    window.addEventListener('pageshow', apply);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once: true});
  else boot();
})();
