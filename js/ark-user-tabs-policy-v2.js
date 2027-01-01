/* ARK_TABS_SILENT_HIDE_ADMIN_RIGHT_V2_20261115
   UI visibility control, not API authorization.
   Disabled items are removed from layout without toast/console warnings.
*/
(() => {
  'use strict';
  // ARK_PUBLIC_TABS_V15_20261117: Admin exemption only in a server-verified iframe, never /index.
  if (window.ARKUserTabPolicyV2) return;

  const NAMES = ['chat','image','video','code','film','connections','documents','data','marketing','audio','research','library'];
  const IDS = {
    chat:'mChat', image:'mImage', video:'mVideo',
    code:'mCode', film:'mFilm', connections:'mConnections',documents:'mDocuments',data:'mData',marketing:'mMarketing',audio:'mAudio',research:'mResearch',library:'mLibrary'
  };
  const DEFAULT = {chat:true,image:true,video:false,code:true,film:false,connections:false,documents:true,data:true,marketing:true,audio:true,research:true,library:true};
  const ROOT = document.documentElement;
  const byId = id => document.getElementById(id);
  const allowed = {...DEFAULT};
  let loaded = false;
  let changing = false;
  let scheduled = false;

  function setVisibility(node, visible) {
    if (!node) return;
    if (!visible) {
      if (node.dataset.arkTabHiddenV2 !== '1') {
        node.dataset.arkTabHiddenV2 = '1';
        node.dataset.arkOriginalHiddenV2 = node.hidden ? '1' : '0';
      }
      if (!node.hidden) node.hidden = true;
      if (node.style.getPropertyValue('display') !== 'none' ||
          node.style.getPropertyPriority('display') !== 'important') {
        node.style.setProperty('display', 'none', 'important');
      }
      node.setAttribute('aria-hidden','true');
      node.classList.remove('active');
    } else if (node.dataset.arkTabHiddenV2 === '1') {
      if (node.dataset.arkOriginalHiddenV2 === '0' && node.hidden) node.hidden = false;
      node.style.removeProperty('display');
      node.removeAttribute('aria-hidden');
      delete node.dataset.arkTabHiddenV2;
      delete node.dataset.arkOriginalHiddenV2;
    }
    // The legacy auth-ui may have hidden a real button before policy loaded.
    // Only restore actual router buttons, never a hidden content panel.
    if (visible && Object.values(IDS).includes(node.id) && node.hidden) node.hidden = false;
  }

  function commitState() {
    for (const name of NAMES) {
      ROOT.dataset['ark'+name.charAt(0).toUpperCase()+name.slice(1)+'On'] = allowed[name] ? '1' : '0';
      setVisibility(byId(IDS[name]), allowed[name]);
    }
    const connect = allowed.connections;
    setVisibility(byId('arkConnectionsBox'),connect);
    setVisibility(byId('arkConnectionsLink'),connect);
    setVisibility(byId('arkIndexConnectionsPanel'),connect);
  }

  function firstAllowed() {
    return NAMES.find(k => allowed[k] && byId(IDS[k])) || 'chat';
  }

  function correctRoute() {
    if (changing || (ROOT.dataset.ark80Tab && allowed[ROOT.dataset.ark80Tab])) return;
    const current = ROOT.dataset.mode;
    const panel = byId('arkIndexConnectionsPanel');
    const wrongMode = NAMES.includes(current) && !allowed[current];
    const forbiddenConnect = !allowed.connections && !!panel &&
      !panel.hidden && panel.dataset.arkTabHiddenV2 !== '1';
    if (!wrongMode && !forbiddenConnect) return;
    changing = true;
    try {
      const target = firstAllowed();
      const btn = byId(IDS[target]);
      if (btn) btn.click();
      if (!allowed[ROOT.dataset.mode] && NAMES.slice(0,6).includes(target)) ROOT.dataset.mode = target;
    } finally { changing = false; }
  }

  function render() {
    commitState();
    correctRoute();
  }

  function scheduleRender() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; render(); });
  }

  function apply(source) {
    const tabs = source && typeof source === 'object' ? source : DEFAULT;
    NAMES.forEach(name => {
      allowed[name] = typeof tabs[name] === 'boolean' ? tabs[name] : DEFAULT[name];
    });
    if (!NAMES.some(name => allowed[name])) allowed.chat = true;
    render();
    document.dispatchEvent(new Event('ark-user-tabs-updated'));
  }


  // ARK_ADMIN_EMBED_ALL_MODES_V1: Query string alone grants nothing.
  // Admin in Index OR same-origin Admin iframe requires server-verified session.
  function requestedAdminEmbed() {
    if (window.parent === window) return false;
    if (new URLSearchParams(location.search).get('ark_admin_embed') !== '1') return false;
    try { return window.frameElement?.id==='arkUsFrame' && window.parent.location.origin===location.origin && /^\/admin(?:\.html)?\/?$/.test(window.parent.location.pathname); } catch { return false; }
  }
  async function verifiedAdminEmbed() {
    if (!requestedAdminEmbed()) return false;
    try {
      // ARK_ADMIN_MODE_SYNC_V2_20261117: never trust the URL flag alone.
      const headers={accept:'application/json'};
      try{const gid=sessionStorage.getItem('adm_gid');if(gid)headers['x-google-id']=gid;}catch(_){}
      const res = await fetch('/api/admin/session', {credentials:'same-origin',cache:'no-store',headers});
      if (!res.ok) return false;
      const data=await res.json();
      return data?.ok === true && typeof data.email === 'string' && !!data.email;
    } catch { return false; }
  }

  async function refresh() {
    // ARK_ADMIN_REAL_MODE_V3_20261117: default deny until session endpoint says yes.
    ROOT.dataset.arkAdminSessionVerified='0';
    if (await verifiedAdminEmbed()) {
      apply(Object.fromEntries(NAMES.map(name => [name, true])));
      loaded = true;
      ROOT.dataset.arkAdminSessionVerified='1';
      document.dispatchEvent(new Event('ark-admin-embed-ready'));
      return;
    }
    try {
      const res = await fetch('/api/settings', {
        method:'GET', credentials:'same-origin', cache:'no-store',
        headers:{accept:'application/json'}
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !data.tabs || typeof data.tabs !== 'object' || Array.isArray(data.tabs)) {
        throw new Error('Invalid tab settings');
      }
      loaded = true;
      apply(data.tabs);
    } catch (_) {
      // No alarm/toast when hidden; unknown tabs stay disabled.
      loaded = false;
      apply(DEFAULT);
    }
    if(new URLSearchParams(location.search).get('ark_admin_embed')==='1')
      document.dispatchEvent(new Event('ark-admin-embed-denied'));
  }

  // Silently block programmatic or stale event clicks, without notifications.
  document.addEventListener('click', ev => {
    const target = ev.target;
    if (!(target instanceof Element)) return;
    const item = target.closest('#mChat,#mImage,#mVideo,#mCode,#mFilm,#mConnections,#arkConnectionsLink,#mDocuments,#mData,#mMarketing,#mAudio,#mResearch,#mLibrary');
    if (!item) return;
    const mode = item.id === 'arkConnectionsLink' ? 'connections' :
      NAMES.find(k => IDS[k] === item.id);
    if (mode && !allowed[mode]) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
    }
  }, true);

  const policyObserver = new MutationObserver(scheduleRender);
  policyObserver.observe(ROOT,{attributes:true,attributeFilter:['data-mode']});

  function boot() {
    apply(DEFAULT);
    const bar = byId('modesBox');
    if (bar) new MutationObserver(scheduleRender).observe(bar,{childList:true,subtree:true});
    refresh();
  }
  window.ARKUserTabPolicyV2 = {
    get tabs() { return {...allowed}; },
    get loaded() { return loaded; },
    refresh
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded',boot,{once:true});
  } else boot();
  window.addEventListener('pageshow',e=>{ if(e.persisted) refresh(); });
})();