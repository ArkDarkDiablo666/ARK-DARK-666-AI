// WebSocket Workspace Admin: vé HttpOnly ngắn hạn, HTTP là dự phòng.
(() => {
  'use strict';
  let ws = null, docId = '', serial = 0, epoch = 0, opening = null, controller = null;
  let connected = false, visible = true, retryAt = 0, lastNotice = '', account = '';
  const requests = new Map(), presence = new Map(), admin = true;
  const status = text => { const el = document.getElementById('c69SocketState'); if (el) el.textContent = text; };
  const notice = (key, text, kind) => {
    if (lastNotice === key) return;
    lastNotice = key; window.ARKWorkspaceV65?.toast(text, kind);
  };
  function credentials() { return { headers: { 'x-ark-work-admin': '1' }, identity: 'admin-cookie' }; }
  function close() {
    epoch++; controller?.abort(); controller = null; opening = null;
    const old = ws; ws = null; connected = false;
    if (old) old.close();
    for (const pending of requests.values()) { clearTimeout(pending.timer); pending.reject(Error('Kết nối trực tiếp đã đóng.')); }
    requests.clear(); presence.clear(); renderPresence(); status('HTTP dự phòng');
  }
  function renderPresence() {
    const el = document.getElementById('c69Presence'); if (!el) return;
    const now = Date.now();
    for (const [peer, value] of presence) if (now - value.at > 20000) presence.delete(peer);
    el.textContent = [...presence].map(([peer, value]) => `Người ${peer}: ký tự ${value.cursor ?? '—'}`).join(' · ') || 'Chưa có con trỏ khác.';
  }
  async function connect(id) {
    if (!visible || document.hidden || Date.now() < retryAt) return;
    const auth = credentials();
    if (account && account !== auth.identity) close();
    account = auth.identity;
    if (docId === id && (opening || (ws && [0, 1].includes(ws.readyState)))) return opening;
    close(); docId = id;
    const version = epoch, ctl = new AbortController(); controller = ctl;
    const attempt = (async () => {
      const timer = setTimeout(() => ctl.abort(), 8000);
      try {
        const response = await fetch('/api/ark-collab-v69', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
          signal: ctl.signal, headers: { 'content-type': 'application/json', ...auth.headers }, body: JSON.stringify({ id }) });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.ready) throw Object.assign(Error(result?.error || 'Không mở được cộng tác trực tiếp.'), { status: response.status });
        if (version !== epoch || !visible || document.hidden) return;
        const url = new URL('/api/ark-collab-v69', location.origin);
        url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'; url.searchParams.set('id', id);
        const socket = new WebSocket(url); ws = socket;
        socket.onopen = () => { if (ws !== socket) return; connected = true; retryAt = 0; status('WebSocket · đồng bộ trực tiếp'); notice('connected', 'Đã kết nối cộng tác trực tiếp.', 'ok'); };
        socket.onmessage = event => {
          if (ws !== socket) return;
          let data; try { data = JSON.parse(event.data); } catch { return; }
          if (data.type === 'presence') {
            presence.set(data.peer, { cursor: data.cursor, at: Date.now() }); renderPresence();
            if (data.dirty) window.dispatchEvent(new Event('ark69-remote-update'));
            return;
          }
          const pending = requests.get(data.request); if (!pending) return;
          clearTimeout(pending.timer); requests.delete(data.request);
          if (data.type === 'error') pending.reject(Object.assign(Error(data.error), { status: data.status }));
          else pending.resolve(data);
        };
        socket.onerror = () => { if (ws === socket) { retryAt = Date.now() + 15000; close(); notice('fallback', 'Kết nối trực tiếp gián đoạn; tiếp tục đồng bộ qua HTTP.', 'warn'); } };
        socket.onclose = event => {
          if (ws !== socket) return;
          retryAt = Date.now() + (event.code === 1008 ? 1000 : 5000); close();
          // Vé hết hạn được cấp lại ở lần sync tiếp theo; không báo lỗi mỗi hai phút.
          if (event.code !== 1008) notice('fallback', 'Kết nối trực tiếp đã đóng; tiếp tục đồng bộ qua HTTP.', 'warn');
        };
      } catch (error) {
        if (version !== epoch) return;
        retryAt = Date.now() + ([401, 403].includes(error.status) ? 30000 : 15000);
        status('HTTP dự phòng'); notice('fallback', error.status === 401 ? error.message : 'Chưa mở được cộng tác trực tiếp; tiếp tục đồng bộ qua HTTP.', 'warn');
      } finally { clearTimeout(timer); if (version === epoch) { opening = null; controller = null; } }
    })();
    opening = attempt; return attempt;
  }
  async function socketSync(body) {
    const id = ++serial;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { requests.delete(id); reject(Error('Kết nối trực tiếp hết thời gian.')); }, 8000);
      requests.set(id, { resolve, reject, timer });
      try { ws.send(JSON.stringify({ ...body, type: 'sync', request: id, cursor: document.getElementById('v67DocText')?.selectionStart ?? 0 })); }
      catch (error) { clearTimeout(timer); requests.delete(id); reject(error); }
    });
  }
  window.ARKCollab69 = {
    connect, close,
    async sync(body, fallback) {
      void connect(body.id).catch(() => {});
      if (!connected || !ws || ws.readyState !== 1) return fallback('v67-collab-sync', body);
      try { return await socketSync(body); }
      catch (error) {
        if ([401, 403, 404, 413].includes(error.status)) throw error;
        retryAt = Date.now() + 5000; close();
        // Delta Yjs idempotent: gửi lại qua HTTP không nhân đôi thao tác đã được lưu.
        return fallback('v67-collab-sync', body);
      }
    }
  };
  window.addEventListener('message', event => { if (event.source === parent && event.origin === location.origin && event.data?.type === 'ark66-visible') { visible = event.data.visible === true; if (!visible) close(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
  document.addEventListener('click', event => { const button = event.target.closest('[data-view]'); if (button && button.dataset.view !== 'live') close(); });
  window.addEventListener('storage', event => { if (['ptv_gid', 'ptv_gexp'].includes(event.key)) { account = ''; retryAt = 0; close(); } });
  window.addEventListener('pagehide', close); setInterval(renderPresence, 5000);
})();
