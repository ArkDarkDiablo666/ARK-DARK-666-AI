/* ARK_MOTION_V26: Hieu ung hien thi; khong can thiep xu ly form/API. */
(() => {
  'use strict';
  if (window.ARKMotionV26) return;
  const panelSel = [
    '#v-overview', '#v-users', '#v-rows', '#v-events', '#v-settings',
    '#v-agents', '#v-selfreview', '#v-connections',
    '#s-agents', '#s-skills', '#s-tools',
    '#chatPane', '#imagePane', '#codePane',
    '#chatOpts', '#imageOpts', '#codeOpts',
    '#arkIndexConnectionsPanel', '#arkConnectionsPanel',
    '#codeView', '#imgBtns', '#chatLog', '#arkLinkShelf'
  ].join(',');
  const formSel = '#agForm, #skForm, #tlForm';
  const popupSel = '#arkAttachSourcesV6, #loginOv, [role="dialog"]';
  const classes = ['ark-v26-in', 'ark-v26-form-in', 'ark-v26-popup-in'];
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isShown = el => {
    if (!el || !el.isConnected || el.hidden || el.closest('[hidden]')) return false;
    try {
      return !!el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
    } catch (_) { return false; }
  };
  const animate = (el, kind = 'panel') => {
    if (!el || media.matches || !isShown(el)) return;
    const cls = kind === 'form' ? 'ark-v26-form-in'
      : kind === 'popup' ? 'ark-v26-popup-in' : 'ark-v26-in';
    el.classList.remove(...classes);
    // Reflow co chu dich de click lan 2 van chay animation.
    void el.offsetWidth;
    el.classList.add(cls);
    const clear = evt => {
      if (evt.target === el) {
        el.classList.remove(cls);
        el.removeEventListener('animationend', clear);
      }
    };
    el.addEventListener('animationend', clear);
  };

  // Ham danh rieng cho Agent/Skill/Cong cu: scroll muot + fade/slide.
  const focusForm = el => {
    if (!el) return;
    requestAnimationFrame(() => {
      if (!isShown(el)) return;
      animate(el, 'form');
      try { el.scrollIntoView({behavior: media.matches ? 'auto' : 'smooth', block:'start'}); }
      catch (_) { el.scrollIntoView(); }
    });
  };

  const reveal = el => {
    if (!isShown(el)) return;
    if (el.matches(formSel)) return; // Do focusForm() dam nhan, tranh chay 2 lan.
    if (el.matches(panelSel)) animate(el);
    else if (el.matches(popupSel)) animate(el, 'popup');
  };

  const observer = new MutationObserver(records => {
    for (const rec of records) {
      if (rec.type === 'attributes') {
        if (!rec.target.hasAttribute('hidden') &&
            rec.target.getAttribute('aria-hidden') !== 'true') reveal(rec.target);
      } else if (rec.type === 'childList') {
        for (const node of rec.addedNodes) {
          if (node.nodeType === 1 && node.matches?.('[role="dialog"]')) {
            requestAnimationFrame(() => reveal(node));
          }
        }
      }
    }
  });
  const init = () => {
    document.documentElement.classList.add('ark-motion-v26');
    observer.observe(document.documentElement, {
      subtree:true, childList:true, attributes:true,
      attributeFilter:['hidden','aria-hidden']
    });
  };
  window.ARKMotionV26 = { animate, focusForm, inspect: () => ({
    ready: true, reducedMotion: media.matches,
    forms: ['agForm','skForm','tlForm'].filter(id => document.getElementById(id)).length,
    panels: document.querySelectorAll(panelSel).length
  })};
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, {once:true});
  } else init();
})();
