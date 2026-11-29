/* ARK_LAYOUT_GUARD_V4 — keep root scroll only for the Connections screen. */
(() => {
  'use strict';
  if (window.__ARK_LAYOUT_GUARD_V4__) return;
  window.__ARK_LAYOUT_GUARD_V4__ = true;

  function init() {
    if (window.self !== window.top) return; // Never modify iframe scroll.
    const shell = document.getElementById('shell');
    const connections = document.getElementById('arkIndexConnectionsPanel');
    if (!shell) {
      console.warn('[ARK layout V4] Không tìm thấy #shell. Không can thiệp cuộn trang.');
      return;
    }

    let active = null;
    let resetQueued = false;
    const html = document.documentElement;
    const klass = 'ark-layout-guard-v4';

    function visible(el) {
      return Boolean(el && !el.hidden && getComputedStyle(el).display !== 'none');
    }

    function resetOuterScroll() {
      if (resetQueued) return;
      resetQueued = true;
      requestAnimationFrame(() => {
        resetQueued = false;
        if (!html.classList.contains(klass)) return;
        const root = document.scrollingElement || html;
        if (root.scrollTop) root.scrollTop = 0;
        if (document.body?.scrollTop) document.body.scrollTop = 0;
        if (window.scrollY) window.scrollTo(0, 0);
      });
    }

    function sync() {
      const shellActive = visible(shell) && !visible(connections);
      html.classList.toggle(klass, shellActive);
      // Root-level scroll track belongs to Connections, not Chat/Code.
      if (shellActive && (active !== true || window.scrollY > 0)) resetOuterScroll();
      if (active !== shellActive) {
        active = shellActive;
        // Switching back from Connections to a normal tab should start at top.
        if (!shellActive && window.scrollY) window.scrollTo(0, 0);
      }
    }

    window.ARKLayoutGuardV4 = {
      inspect() {
        const root = document.scrollingElement || html;
        return {
          shellVisible: visible(shell),
          connectionsVisible: visible(connections),
          locked: html.classList.contains(klass),
          rootScrollY: root.scrollTop,
          rootScrollHeight: root.scrollHeight,
          viewportHeight: window.innerHeight,
          shellHeight: Math.round(shell.getBoundingClientRect().height),
          v3TrackPresent: !!document.getElementById('arkRootScrollTrackV3')
        };
      },
      sync
    };

    const observer = new MutationObserver(sync);
    for (const el of [shell, connections]) {
      if (el) observer.observe(el, {
        attributes: true, attributeFilter: ['hidden', 'style', 'class']
      });
    }
    window.addEventListener('pageshow', sync);
    window.addEventListener('resize', sync, { passive: true });
    sync();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else init();
})();
