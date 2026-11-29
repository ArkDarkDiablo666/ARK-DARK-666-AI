/* ARK_BROWSER_THEME_SYNC_V35_20261121 */
(() => {
  'use strict';
  function sync() {
    let theme = 'dark';
    try {
      if (window.parent !== window && window.parent.location.origin === location.origin)
        theme = window.parent.document.documentElement.dataset.theme || 'dark';
      else theme = localStorage.getItem('ptv_theme') || 'dark';
    } catch (_) {}
    document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
  }
  sync();
  window.addEventListener('pageshow',sync);
  try {
    if (parent !== window && parent.location.origin === location.origin)
      new MutationObserver(sync).observe(parent.document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  } catch (_) {}
})();
