/* ARK ROOT SCROLL V3: visual scrollbar for the outer window; native scroll remains. */
(() => {
  'use strict';
  if (window.__ARK_ROOT_SCROLL_V3__) return;
  window.__ARK_ROOT_SCROLL_V3__ = true;

  function init() {
    // This script is installed only in index.html; do not run inside an iframe.
    if (window.self !== window.top) return;
    const root = document.documentElement;
    const scroller = document.scrollingElement || root;
    if (!document.body || !scroller) return;
    root.classList.add('ark-root-scroll-v3');

    const track = document.createElement('div');
    track.id = 'arkRootScrollTrackV3';
    track.hidden = true;
    track.tabIndex = 0;
    track.setAttribute('role', 'scrollbar');
    track.setAttribute('aria-label', 'Cuộn trang ARK AI');
    track.setAttribute('aria-orientation', 'vertical');
    track.setAttribute('aria-valuemin', '0');
    const thumb = document.createElement('span');
    thumb.className = 'ark-root-thumb';
    track.appendChild(thumb);
    document.body.appendChild(track);

    let scheduled = false;
    let drag = null;
    let range = 0;
    let maxScroll = 0;
    let thumbHeight = 30;

    function update() {
      scheduled = false;
      // documentElement is the real scroll root in standards-mode HTML.
      const viewport = Math.max(1, scroller.clientHeight || window.innerHeight);
      const content = Math.max(scroller.scrollHeight, document.body.scrollHeight);
      maxScroll = Math.max(0, content - viewport);
      // If the document cannot scroll, do not render an inert bar.
      if (maxScroll <= 1) {
        track.hidden = true;
        return;
      }
      track.hidden = false;
      const h = Math.max(1, track.clientHeight);
      thumbHeight = Math.min(h, Math.max(28, Math.round(h * viewport / content)));
      range = Math.max(0, h - thumbHeight);
      const ratio = Math.min(1, Math.max(0, scroller.scrollTop / maxScroll));
      thumb.style.height = thumbHeight + 'px';
      thumb.style.transform = `translateY(${Math.round(range * ratio)}px)`;
      track.setAttribute('aria-valuemax', String(Math.round(maxScroll)));
      track.setAttribute('aria-valuenow', String(Math.round(scroller.scrollTop)));
    }

    function schedule() {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(update);
    }

    function scrollToY(y) {
      window.scrollTo(0, Math.max(0, Math.min(maxScroll, y)));
      schedule();
    }

    track.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || track.hidden) return;
      event.preventDefault();
      const rect = track.getBoundingClientRect();
      const top = Math.min(rect.height - thumbHeight,
                           Math.max(0, event.clientY - rect.top - thumbHeight / 2));
      const displayedThumbTop = range ? (scroller.scrollTop / maxScroll) * range : 0;
      const onThumb = event.clientY - rect.top >= displayedThumbTop &&
        event.clientY - rect.top <= displayedThumbTop + thumbHeight;
      if (!onThumb && range > 0) scrollToY(top / range * maxScroll);
      drag = { id: event.pointerId, y: event.clientY, scroll: scroller.scrollTop };
      try { track.setPointerCapture(event.pointerId); } catch (_) {}
    });

    track.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.id || !range) return;
      event.preventDefault();
      scrollToY(drag.scroll + (event.clientY - drag.y) / range * maxScroll);
    });
    const stopDrag = (event) => {
      if (drag && event.pointerId === drag.id) drag = null;
    };
    track.addEventListener('pointerup', stopDrag);
    track.addEventListener('pointercancel', stopDrag);
    track.addEventListener('lostpointercapture', () => { drag = null; });

    track.addEventListener('keydown', (event) => {
      const step = Math.max(50, Math.round(window.innerHeight * .12));
      const keys = {
        ArrowDown: step, ArrowUp: -step,
        PageDown: window.innerHeight * .85,
        PageUp: -window.innerHeight * .85,
      };
      if (event.key === 'Home') { event.preventDefault(); scrollToY(0); }
      else if (event.key === 'End') { event.preventDefault(); scrollToY(maxScroll); }
      else if (Object.hasOwn(keys, event.key)) {
        event.preventDefault();
        scrollToY(scroller.scrollTop + keys[event.key]);
      }
    });

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('pageshow', schedule);
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(schedule);
      ro.observe(document.body);
      ro.observe(root);
    }
    // Iframe content or async apps may grow without changing a direct box size.
    // A cheap fallback keeps the thumb accurate when embedded content changes.
    setInterval(() => { if (!document.hidden) schedule(); }, 1300);
    schedule();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else init();
})();
