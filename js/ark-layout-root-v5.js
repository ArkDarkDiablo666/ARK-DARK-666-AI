/* ARK_LAYOUT_ROOT_V5 — one root scroll owner, no duplicate custom scrollbar. */
(() => {
  'use strict';
  if (window.__ARK_LAYOUT_ROOT_V5__) return;
  window.__ARK_LAYOUT_ROOT_V5__ = true;
  function boot() {
    if (window !== window.top) return;
    const root = document.documentElement;
    const body = document.body;
    const shell = document.getElementById('shell');
    const panel = document.getElementById('arkIndexConnectionsPanel');
    if (!shell || !panel || !body) return;
    try { history.scrollRestoration = 'manual'; } catch (_) {}
    let mode = null;
    let queued = false;
    const CLASS = 'ark-layout-root-v5';
    const isVisible = (el) => !!el && !el.hidden && getComputedStyle(el).display !== 'none';
    const normal = () => !window.matchMedia('(max-width: 900px)').matches && isVisible(shell) && !isVisible(panel); // ARK_MOBILE_V6_SCROLL

    function resetRoot() {
      if (window.matchMedia('(max-width: 900px)').matches) return; // ARK_MOBILE_V6_SCROLL
      const targets = [document.scrollingElement, root, body];
      for (const el of targets) if (el && el.scrollTop) el.scrollTop = 0;
      if (window.scrollY) window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    }

    function sync() {
      queued = false;
      const shellMode = normal();
      // Never allow a root-scroll position saved by browser/restored from
      // Connections to persist in a regular tab. Reset BEFORE locking it.
      if (shellMode) {
        root.classList.remove('ark-root-scroll-v3', 'ark-layout-guard-v4', 'ark-connections-active');
        resetRoot();
        root.classList.add(CLASS);
        resetRoot();
        // An older page loaded an unnecessary custom root scrollbar.
        document.getElementById('arkRootScrollTrackV3')?.remove();
      } else {
        root.classList.remove(CLASS);
        // Existing Connections styles use this class for document scrolling.
        if (isVisible(panel)) root.classList.add('ark-connections-active');
      }
      if (mode !== shellMode) {
        mode = shellMode;
        if (shellMode) {
          // Edge may perform its scroll restoration after the hidden attr change.
          requestAnimationFrame(() => { if (normal()) resetRoot(); });
          setTimeout(() => { if (normal()) resetRoot(); }, 80);
        }
      }
    }

    function schedule() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(sync);
    }

    const observer = new MutationObserver(schedule);
    for (const el of [shell, panel]) observer.observe(el, {
      attributes: true, attributeFilter: ['hidden', 'class', 'style']
    });
    // A scroll event on WINDOW means that the *document* scrolled, not sidebar.
    window.addEventListener('scroll', () => { if (normal() && window.scrollY > 0) resetRoot(); }, {passive:true});
    window.addEventListener('pageshow', schedule);
    window.addEventListener('popstate', schedule);
    window.addEventListener('resize', schedule, {passive:true});
    window.addEventListener('focus', () => { if (normal()) resetRoot(); });

    window.ARKLayoutV5 = {
      repair() { sync(); resetRoot(); },
      inspect() {
        const r = shell.getBoundingClientRect();
        const head = document.querySelector('header.top')?.getBoundingClientRect();
        const scrollEl = document.scrollingElement || root;
        const o = {
          normalTab: normal(),
          connectionsVisible: isVisible(panel),
          documentScrollY: window.scrollY,
          htmlScrollTop: root.scrollTop,
          bodyScrollTop: body.scrollTop,
          rootScrollHeight: scrollEl.scrollHeight,
          viewportHeight: innerHeight,
          headerTop: head ? Math.round(head.top) : null,
          shellTop: Math.round(r.top),
          shellBottom: Math.round(r.bottom),
          shellHeight: Math.round(r.height),
          locked: root.classList.contains(CLASS),
          hasOldV3Scrollbar: !!document.getElementById('arkRootScrollTrackV3')
        };
        console.table(o);
        return o;
      }
    };
    sync();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, {once:true});
  } else boot();
})();
