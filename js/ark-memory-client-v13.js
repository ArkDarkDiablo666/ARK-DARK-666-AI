// ARK MEMORY CLIENT V14 — durable, account-scoped, automatic conversation sync.
(() => {
  'use strict';
  if (window.ARKMemory) return;
  const PREFIX = 'ark_mem_pending_v14_';
  const CHECK_EVERY = 15000;
  const MAX_RETRY = 60000;
  let active = false, timer = null, retry = 1000, account = '', syncing = false;
  let queue = {}, seen = {}, loadRequested = false;
  let blockedToken = '', blockedStatus = 0, nextAttempt = 0, epoch = 0, remoteTask = null, clearing = false;
  const blocked = () => !!blockedToken && blockedToken === token();
  const error = (message,status=0) => Object.assign(new Error(message),{status});
  const isTerminal = e => [400,401,403,404,405,413,422].includes(e.status);
  function stop(e,id){if(id!==token())return;blockedToken=id;blockedStatus=e.status;clearTimeout(timer);timer=null;notice(e.status===401||e.status===403?'auth-required':'blocked',e.message);}
  function resumeNewToken(){if(blockedToken&&blockedToken!==token()){blockedToken='';blockedStatus=0;nextAttempt=0;retry=1000;}}

  const token = () => {
    const id = localStorage.getItem('ptv_gid') || '';
    const expiration = Number(localStorage.getItem('ptv_gexp') || 0);
    return id && expiration > Date.now() ? id : '';
  };
  const owner = () => {
    if (!token()) return '';
    try { return String(JSON.parse(localStorage.getItem('ptv_guser') || '{}').email || '').toLowerCase(); }
    catch { return ''; }
  };
  const key = (name) => PREFIX + encodeURIComponent(name);
  const safeJson = (s, fallback) => { try { return JSON.parse(s); } catch { return fallback; } };
  const notice = (state, detail = '') => window.dispatchEvent(new CustomEvent('ark:memory-status', {detail:{state,detail,pending:Object.keys(queue).length}}));

  function switchOwner() {
    const next = owner();
    resumeNewToken();
    if (next === account) return;
    epoch++; blockedToken=''; blockedStatus=0; nextAttempt=0; loadRequested=false;
    account = next;
    queue = next ? safeJson(localStorage.getItem(key(next)), {}) : {};
    if (!queue || typeof queue !== 'object' || Array.isArray(queue)) queue = {};
    seen = {};
    retry = 1000;
    clearTimeout(timer);timer=null;
    notice(next ? 'ready' : 'signed-out');
  }
  function persist() {
    if (!account) return;
    try { localStorage.setItem(key(account), JSON.stringify(queue)); }
    catch (e) { console.error('ARK memory pending queue could not be saved', e); notice('storage-error', String(e)); }
  }
  async function req(op, body={}) {
    const id = token();
    const who=owner(), g=epoch;
    if (!id || !who) throw error('Chưa đăng nhập Google hoặc phiên đã hết hạn',401);
    if(blocked()) throw error('Memory đang tạm dừng; cần xác thực lại hoặc kiểm tra lỗi dữ liệu.',blockedStatus);
    const response = await (window.ARKV3Request||window.fetch.bind(window))('/api/ark-memory', {
      method: 'POST', credentials: 'same-origin',
      headers: {'content-type':'application/json','x-google-id':id},
      body: JSON.stringify({op,...body})
    });
    const data = await response.json().catch(() => ({}));
    if(g!==epoch||who!==owner()||id!==token())throw error('Phiên tài khoản đã thay đổi',409);
    if (!response.ok) {const e=error(data.error||`HTTP ${response.status}`,response.status);if(isTerminal(e))stop(e,id);throw e;}
    return data;
  }
  function enqueue(conversation) {
    if (clearing || !conversation || !conversation.id || !account) return;
    const id = String(conversation.id);
    const snapshot = JSON.stringify(conversation);
    if (seen[id] === snapshot) return;
    seen[id] = snapshot;
    queue[id] = conversation;
    persist();
    notice('pending');
    schedule(800);
  }
  function syncConversation(conversation) {
    switchOwner();
    if (!account || localStorage.getItem('ark_mem_browser_owner')!==account) return;
    try { enqueue(JSON.parse(JSON.stringify(conversation))); }
    catch (e) { console.warn('ARK memory invalid conversation',e); }
  }
  function scanLocal() {
    switchOwner();
    if (!account || clearing || blocked()) return;
    // Only scan a cache explicitly assigned to this account by the existing identity module.
    if(localStorage.getItem('ark_mem_browser_owner')!==account)return;
    const list = safeJson(localStorage.getItem('ptv_convs') || '[]', []);
    if (!Array.isArray(list)) return;
    for (const conversation of list) {
      if (conversation && conversation.id) enqueue(conversation);
    }
  }
  function schedule(delay = 800) {
    clearTimeout(timer);timer=null;
    resumeNewToken();
    if (account && !clearing && !blocked() && Object.keys(queue).length) timer = setTimeout(()=>{timer=null;void flush();}, Math.max(delay,nextAttempt-Date.now(),0));
  }
  async function flush() {
    if (active) return;
    switchOwner();
    if (!account || !token() || !navigator.onLine || blocked() || clearing) return;
    if(Date.now()<nextAttempt){schedule(0);return;}
    active = true;
    const originalOwner = account, originalToken=token(), g=epoch;
    try {
      const ids = Object.keys(queue);
      for (const id of ids) {
        if (g!==epoch || account !== originalOwner || owner() !== originalOwner || token()!==originalToken || clearing) break;
        const conversation = queue[id];
        if (!conversation) continue;
        const snapshot = JSON.stringify(conversation);
        await req('sync', {conversation});
        // Never delete a newer snapshot that arrived during an in-flight sync.
        if (g===epoch && token()===originalToken && account === originalOwner && queue[id] && JSON.stringify(queue[id]) === snapshot) {
          delete queue[id];
          persist();
        }
        retry = 1000; nextAttempt=0;
      }
      if(g===epoch&&originalToken===token())notice(Object.keys(queue).length ? 'pending' : 'synced');
    } catch (e) {
      if(g===epoch&&originalToken===token()&&!blocked()&&!clearing){
        if(isTerminal(e))stop(e,originalToken);else {retry=Math.min(MAX_RETRY,retry*2);nextAttempt=Date.now()+retry;notice('retry',String(e));}
      }
    } finally {
      active = false;
      if (!clearing&&!blocked()&&account&&Object.keys(queue).length) schedule(retry);
      else if(!clearing&&!blocked()&&account&&loadRequested){loadRequested=false;void remote(true);}
    }
  }
  async function remote(silent = false) {
    switchOwner();
    if(blocked()||clearing){if(silent)return {loaded:0,skipped:true};throw error('Memory đang tạm dừng. Kiểm tra phiên đăng nhập.',blockedStatus);}
    if (!account) {
      if (silent) return {loaded:0,skipped:true};
      throw Error('Chưa đăng nhập Google');
    }
    if (Object.keys(queue).length || active) {
      loadRequested = true;
      schedule(0);
      if (silent) return {loaded:0,skipped:true,pending:true};
      throw Error('Đang đồng bộ dữ liệu cục bộ. Hãy thử lại sau.');
    }
    if(remoteTask)return remoteTask;
    const g=epoch,id=token();
    remoteTask=(async()=>{try {
      const result = await req('conversations');
      if(g!==epoch||id!==token()||clearing)return {loaded:0,skipped:true};
      const conversations = Array.isArray(result.conversations) ? result.conversations : [];
      if (typeof window.ARKMemoryImport !== 'function') throw Error('Thiếu bộ nhận ARKMemoryImport');
      window.ARKMemoryImport(conversations);
      // Mark imported snapshots as known to avoid an unnecessary upload loop.
      const local = safeJson(localStorage.getItem('ptv_convs') || '[]', []);
      if (Array.isArray(local)) for (const c of local) if (c?.id) seen[String(c.id)] = JSON.stringify(c);
      return {loaded: conversations.length};
    } catch (e) {
      if (silent) return {loaded:0,error:String(e)};
      throw e;
    }finally{remoteTask=null;}})();return remoteTask;
  }
  async function migrateLocal() {
    scanLocal();
    const total = Object.keys(queue).length;
    await flush();
    return {total,ok:total-Object.keys(queue).length,fail:Object.keys(queue).length};
  }
  const search = async query => (await req('search',{query})).matches || [];
  const remember = (content, project='', kind='note') => req('remember',{content,project,kind});
  const clearAll = async () => {
    switchOwner();if(active||remoteTask||clearing)throw Error('Đang đồng bộ; hãy thử lại sau.');
    clearing=true;clearTimeout(timer);timer=null;const g=epoch,id=token();
    try{const response=await req('delete_all',{confirm:'DELETE MY ARK MEMORY'});
      if(g===epoch&&id===token()){queue={};seen={};loadRequested=false;persist();const local=safeJson(localStorage.getItem('ptv_convs')||'[]',[]);if(Array.isArray(local))for(const c of local)if(c?.id)seen[String(c.id)]=JSON.stringify(c);}
      return response;
    }finally{clearing=false;}
  };
  window.ARKMemory = {syncConversation,remote,migrateLocal,search,remember,clearAll,req,flush,scanLocal,
    pending:() => Object.keys(queue).length, status:()=>({paused:blocked(),http:blocked()?blockedStatus:0,pending:Object.keys(queue).length})};
  function start() {
    switchOwner();
    scanLocal();
    if (Object.keys(queue).length) {loadRequested = true; schedule(200);}
    else void remote(true);
    setInterval(() => {scanLocal();if (Object.keys(queue).length && !active && !timer) schedule(0);}, CHECK_EVERY);
  }
  window.addEventListener('online', () => {scanLocal();schedule(0);});
  window.addEventListener('focus', () => {scanLocal();schedule(0);});
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {scanLocal();schedule(0);}
  });
  window.addEventListener('ark:login', () => {switchOwner();scanLocal();loadRequested=true;schedule(0);
    if (!Object.keys(queue).length) {loadRequested=false;void remote(true);}
  });
  window.addEventListener('ark:logout', () => {switchOwner();});
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, {once:true});
})();
