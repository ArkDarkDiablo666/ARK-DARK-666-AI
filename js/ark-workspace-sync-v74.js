// Đồng bộ danh sách giữa các khu vực; kênh liên tab chỉ truyền ID và loại thay đổi.
(() => {
  'use strict';
  const base = window.ARKWorkspaceV65; if (!base || base.changed) return;
  const allowed = /^(?:project-(?:create|delete|notes)|file-(?:create|save|delete)|artifact-(?:create|save|delete|share|revoke)|job-(?:create|step|pause|retry|delete)|schedule-(?:create|toggle|delete)|cloud-(?:create|start|pause|resume|delete)|v67-agent-(?:create|resume|pause|cancel|approve)|v67-collab-publish|v69-auto-(?:create|toggle|delete)|v69-index-toggle|rag-(?:index|clear)|graph-(?:add|delete))$/;
  const idPattern = /^[a-zA-Z0-9_-]{1,100}$/;
  const sender = crypto.randomUUID(), seen = new Set(), $ = id => document.getElementById(id);
  const changes = new Set();
  let channel = null, timer = 0, refreshing = false, queued = false, stale = false, warned = false;
  const panel = document.createElement('div'); panel.className = 'actions'; panel.hidden = true;
  const message = document.createElement('span'); message.className = 'muted'; message.setAttribute('role', 'status');
  const refresh = document.createElement('button'); refresh.type = 'button'; refresh.textContent = 'Cập nhật danh sách';
  panel.append(message, refresh); $('status')?.after(panel);
  const cleanId = value => typeof value === 'string' && idPattern.test(value) ? value : '';
  function clean(data, remote) {
    if (!data || !allowed.test(data.action) || typeof data.eventId !== 'string' || data.eventId.length > 100) return null;
    return { action: data.action, id: cleanId(data.id), project: cleanId(data.project), eventId: data.eventId,
      sender: typeof data.sender === 'string' ? data.sender.slice(0, 100) : '', remote };
  }
  function show(text) { message.textContent = text; panel.hidden = false; }
  function projectSelectors(projects) {
    for (const id of ['c66Project', 'k66Project', 'v67JobProject', 'r69ProjectId', 'k69Project', 'p69Project']) {
      const select = $(id); if (!select) continue;
      const previous = select.value, placeholder = select.querySelector('option[value=""]')?.textContent || 'Chọn project';
      select.replaceChildren(new Option(placeholder, ''), ...projects.map(project => new Option(project.name, project.id)));
      if (projects.some(project => project.id === previous)) select.value = previous;
    }
  }
  async function update(manual = false) {
    if (refreshing) { queued = true; return; }
    if (document.hidden && !manual) { stale = true; return; }
    refreshing = true; refresh.disabled = true;
    const toast = manual ? base.toast('Đang cập nhật danh sách…', 'run', 0) : null;
    const current = [...changes]; changes.clear();
    try {
      const result = await base.refresh(); projectSelectors(result?.projects || []);
      const tasks = [base.loadFiles(), window.ARKCloudMetadata74?.refreshFiles()];
      if (current.some(action => /^(artifact-|v67-collab-publish)/.test(action))) tasks.push(window.ARKCloudMetadata74?.refreshArtifacts(), window.ARKCollabMetadata74?.refreshDocuments());
      if (current.some(action => /^v69-auto-/.test(action))) tasks.push(window.ARK69?.refreshAutomations?.());
      const results = await Promise.allSettled(tasks);
      if (results.some(result => result.status === 'rejected')) throw Error('Một số danh sách chưa tải được. Nội dung đang soạn được giữ nguyên.');
      stale = false; warned = false;
      if (!base.hasUnsavedChanges?.()) panel.hidden = true;
      else show('Danh sách đã cập nhật. Nội dung đang soạn được giữ nguyên.');
      toast?.finish('Đã cập nhật danh sách.', 'ok');
    } catch (error) {
      for (const action of current) changes.add(action);
      stale = true; show(error.message || 'Chưa cập nhật được danh sách.');
      if (toast) toast.finish(message.textContent, 'err');
      else if (!warned) { warned = true; base.toast(message.textContent, 'warn'); }
    } finally {
      refreshing = false; refresh.disabled = false;
      if (queued) { queued = false; schedule(); }
    }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(() => void update(), 220); }
  function receive(detail) {
    if (seen.has(detail.eventId)) return;
    seen.add(detail.eventId); if (seen.size > 256) seen.delete(seen.values().next().value);
    stale = true; changes.add(detail.action);
    if (detail.remote) show('Dữ liệu vừa thay đổi ở phiên khác. Danh sách đang được cập nhật; nội dung đang soạn được giữ nguyên.');
    schedule();
  }
  base.changed = (action, body = {}, result = {}) => {
    if (!allowed.test(action)) return;
    const detail = clean({ action, id: body.id || result.id, project: body.project || result.project_id,
      eventId: crypto.randomUUID(), sender }, false);
    window.dispatchEvent(new CustomEvent('ark:workspace-change', { detail }));
    try { channel?.postMessage({ action: detail.action, id: detail.id, project: detail.project, eventId: detail.eventId, sender }); } catch {}
  };
  base.refreshMetadata = () => update(true);
  window.addEventListener('ark:workspace-change', event => { const detail = clean(event.detail, event.detail?.remote === true); if (detail) receive(detail); });
  try { channel = new BroadcastChannel('ark_workspace_changes_v74'); channel.onmessage = event => {
    const detail = clean(event.data, true); if (detail && detail.sender !== sender) window.dispatchEvent(new CustomEvent('ark:workspace-change', { detail }));
  }; } catch {}
  refresh.onclick = () => void update(true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && stale) schedule(); });
  window.addEventListener('pagehide', () => { clearTimeout(timer); channel?.close(); });
})();
