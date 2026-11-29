/* ARK_ACTIVITY_KIND_COLORS_V22 — colors for every activity action, status and source. */
(() => {
  'use strict';
  if (window.__ARKActivityColorsV22) return;

  // Existing ARK palette: chat=cyan, summarize=pink, review=lime, code=amber.
  // Distinct colors for admin actions, connectors, model calls and more.
  const KNOWN = Object.freeze({
    'chat': 177, 'ai.chat': 177,
    'code': 35, 'ai.code': 35,
    'review': 94, 'ai.review': 94,
    'summarize': 326, 'ai.summarize': 326,
    'route': 194, 'ai.route': 194,
    'image': 274, 'ai.image': 274,
    'video': 315, 'ai.video': 315,
    'film': 347, 'site-plan': 54,
    'model.call': 232,
    'admin_view': 266,
    'admin_login': 248,
    'admin_logout': 250,
    'agent_create': 155,
    'agent_update': 48,
    'agent_delete': 356,
    'connector_toggle': 188,
    'connector_disconnect': 5,
    'connector_connect': 161,
    'connector_visibility': 292,
    'admin.connector.toggle': 188,
    'ui.upload_menu_open': 203,
    'file_upload': 190,
    'file_delete': 5,
    'login': 145,
    'logout': 16,
    'signup': 150,
    'error': 2,
    'warn': 44,
    'warning': 44,
    'attempt': 42,
    'unknown': 215,
    'ok': 148,
    'success': 148,
    'activity mới': 186,
    'request cũ (usage)': 226,
    'nhật ký cũ (events)': 270
  });

  // Hash stable for unknown/future actions: no hardcoded list size limit.
  function colorHue(value) {
    const key = String(value || '').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(KNOWN, key)) return KNOWN[key];
    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) {
      hash ^= key.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return ((hash >>> 0) * 137 % 360) | 0;
  }

  function chip(td, kind) {
    if (!td || td.querySelector('.ark-ac22-chip')) return;
    const value = (td.textContent || '').trim();
    if (!value || value === '—' || value === '-') return;
    const badge = document.createElement('span');
    badge.className = 'ark-ac22-chip ark-ac22-' + kind;
    badge.textContent = value; // Never treat DB log text as HTML.
    badge.title = value;
    badge.style.setProperty('--ark-kind-hue', String(colorHue(value)));
    td.replaceChildren(badge);
  }

  function paint() {
    const body = document.getElementById('av3Rows');
    if (!body) return;
    for (const tr of body.rows) {
      const cells = tr.cells;
      if (!cells || cells.length < 9) continue; // Skip empty/loading row.
      chip(cells[1], 'source');            // Activity mới / usage / events
      chip(cells[3], 'action');            // Tác vụ / loại: every action has a hue.
      chip(cells[5], 'status');            // ok / error / unknown / attempt.
    }
  }

  function boot() {
    const body = document.getElementById('av3Rows');
    if (!body) return false;
    window.__ARKActivityColorsV22 = true;
    paint();
    // Existing Activity uses replaceChildren + append rows on every page/filter/tab.
    // Observe only direct tbody row changes: no observer loops on badge spans.
    new MutationObserver(paint).observe(body, {childList:true});
    return true;
  }

  if (!boot()) {
    // In case the Admin tab renders lazily, watch for the table to appear.
    const observer = new MutationObserver(() => {
      if (boot()) observer.disconnect();
    });
    observer.observe(document.documentElement, {childList:true,subtree:true});
  }
})();
