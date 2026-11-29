/* ARK_ACTIVITY_TABS_V2: compose two categories × two actors; reuse V1 reader. */
(() => {
  'use strict';
  if (window.__ARKActivityTabsV2) return;
  const root = document.getElementById('v-activity');
  if (!root) return;
  window.__ARKActivityTabsV2 = true;
  const main = [...root.querySelectorAll('#arkAcPrimary button[data-ac-kind]')];
  const scopes = [...root.querySelectorAll('#arkAcScope button[data-ac-scope]')];
  const bridge = [...root.querySelectorAll('[data-activity]')];
  const bridgeFor = v => bridge.find(b => b.dataset.activity === v);
  const setState = (nodes, current, field) => nodes.forEach(b => {
    const selected = b.dataset[field] === current;
    b.classList.toggle('on', selected);
    b.setAttribute('aria-pressed', String(selected));
  });
  let type = 'request';
  let scope = 'user';
  function activate(t, s) {
    type = t;
    scope = s;
    setState(main, type, 'acKind');
    setState(scopes, scope, 'acScope');
    const key = type + '_' + scope;
    const target = bridgeFor(key);
    if (!target) return;
    target.click(); // V1 handles D1 query, rendering, pagination, filtering.
    const description = root.querySelector('#arkAcStreamDescription');
    if (description) {
      description.textContent = type === 'request'
        ? (scope === 'user' ? 'Yêu cầu do người dùng khởi tạo.' : 'Các bước xử lý, lời gọi công cụ và model của hệ thống.')
        : (scope === 'user' ? 'Sự kiện do người dùng thực hiện.' : 'Sự kiện nội bộ, đồng bộ và lỗi của hệ thống.');
    }
  }
  main.forEach(b => b.addEventListener('click', () => activate(b.dataset.acKind, scope)));
  scopes.forEach(b => b.addEventListener('click', () => activate(type, b.dataset.acScope)));

  // Keep V1 4-way controls usable through older JS links, if any.
  bridge.forEach(b => b.addEventListener('click', () => {
    const key=b.dataset.activity || '';
    if (!/^(request|log)_(user|system)$/.test(key)) return;
    const [t,s]=key.split('_');
    type=t;scope=s;
    setState(main,t,'acKind');setState(scopes,s,'acScope');
  }));

  // The original Request/Logs tables (usage/events) stay available on demand.
  const app = document.getElementById('app');
  const nav = document.getElementById('tabs');
  function oldView(view) {
    const tab = nav?.querySelector('button[data-v="'+view+'"]');
    if (!tab) return;
    tab.click(); // Existing Admin code owns pagination, filters and legacy API.
    nav?.querySelector('button[data-v="activity"]')?.classList.add('on');
  }
  root.querySelector('#arkAcOldRequests')?.addEventListener('click',()=>oldView('rows'));
  root.querySelector('#arkAcOldLogs')?.addEventListener('click',()=>oldView('events'));
  for (const old of ['rows','events']) {
    const panel = app?.querySelector('#v-'+old);
    if (!panel || panel.querySelector('.ark-ac-back')) continue;
    const back = document.createElement('button');
    back.type='button'; back.className='ark-ac-back';
    back.textContent='← Giám sát hoạt động';
    back.addEventListener('click',()=>nav?.querySelector('button[data-v="activity"]')?.click());
    panel.prepend(back);
  }
  setState(main,type,'acKind');
  setState(scopes,scope,'acScope');
})();
