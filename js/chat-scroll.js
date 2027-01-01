// Giữ vị trí đọc khi cập nhật hội thoại; chỉ bám cuối nếu người dùng đang ở cuối.
(() => {
  'use strict';
  if (window.ARKChatScroll) return;
  const END_TOLERANCE = 4;
  let log, host, conversation = '', pinned = true, revision = 0, pending = 0;
  let lastWrite = null, lastRow = null, resize;

  const isRoot = el => el === document.scrollingElement;
  const visible = () => !!log?.getClientRects().length && !log.closest('[hidden]');
  const nearEnd = el => el.scrollHeight - el.scrollTop - el.clientHeight <= END_TOLERANCE;
  const canScroll = el => /auto|scroll|overlay/.test(getComputedStyle(el).overflowY);

  function owners() {
    const list = [];
    for (let el = log; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (canScroll(el)) list.push(el);
    }
    const root = document.scrollingElement;
    if (root && getComputedStyle(root).overflowY !== 'hidden' && root.scrollHeight > root.clientHeight) list.push(root);
    return list.length ? list : [log];
  }

  function selectHost() {
    const list = owners();
    const next = list.find(el => el.scrollHeight > el.clientHeight + END_TOLERANCE) || list[0];
    if (host !== next) { host = next; lastWrite = null; }
    return list;
  }

  function writeTop(el, top, left = el.scrollLeft) {
    el.scrollTop = top; el.scrollLeft = left;
    if (el === host) lastWrite = el.scrollTop;
  }

  function followEnd() {
    if (!pinned || !visible()) return;
    selectHost();
    writeTop(host, host.scrollHeight);
  }

  function watchLast() {
    if (!resize) return;
    if (lastRow === log.lastElementChild) return;
    if (lastRow) resize.unobserve(lastRow);
    lastRow = log.lastElementChild;
    if (lastRow) resize.observe(lastRow);
  }

  function bind() {
    const current = document.getElementById('chatLog');
    if (!current) return false;
    if (log === current) return true;
    log = current;
    selectHost();
    document.addEventListener('scroll', event => {
      if (!host || !visible() || (event.target !== host && !(isRoot(host) && event.target === document))) return;
      // Sự kiện phát sau một lần khôi phục không phải thao tác kéo của người đọc.
      if (lastWrite !== null && Math.abs(host.scrollTop - lastWrite) <= 1) return;
      lastWrite = null; pinned = nearEnd(host); revision++;
    }, true);
    log.addEventListener('wheel', event => {
      if (event.deltaY < 0) pinned = false;
      if (event.deltaY) { revision++; lastWrite = null; }
    }, { passive: true });
    log.addEventListener('touchmove', () => { pinned = false; revision++; lastWrite = null; }, { passive: true });
    log.addEventListener('pointerdown', () => { revision++; });
    log.addEventListener('keydown', event => {
      if (['ArrowUp', 'PageUp', 'Home'].includes(event.key)) { pinned = false; revision++; lastWrite = null; }
    });
    log.addEventListener('load', followEnd, true);
    if (typeof ResizeObserver === 'function') {
      resize = new ResizeObserver(followEnd);
      resize.observe(log);
    }
    const pane = log.closest('#chatPane');
    if (pane) new MutationObserver(() => { if (visible()) followEnd(); }).observe(pane, {
      attributes: true, attributeFilter: ['hidden']
    });
    watchLast();
    return true;
  }

  function anchor() {
    const top = isRoot(host) ? 0 : host.getBoundingClientRect().top + host.clientTop;
    for (const row of log.children) {
      const rect = row.getBoundingClientRect();
      if (rect.bottom > top && row.dataset.chatIndex !== undefined) {
        return { index: row.dataset.chatIndex, offset: rect.top - top };
      }
    }
    return null;
  }

  function capture(id, forceEnd = false) {
    if (!bind()) return null;
    const changed = conversation !== String(id ?? '');
    conversation = String(id ?? '');
    const list = selectHost();
    // Không coi một cú cuộn ngắn lên trên là yêu cầu tiếp tục bám cuối.
    if (changed || forceEnd) pinned = true;
    else if (!nearEnd(host)) pinned = false;
    return {
      conversation, revision, host, pinned, changed, top: host.scrollTop, left: host.scrollLeft,
      anchor: !pinned && !changed ? anchor() : null,
      parents: list.filter(el => el !== host).map(el => ({ el, top: el.scrollTop, left: el.scrollLeft }))
    };
  }

  function restore(snapshot) {
    if (!snapshot || !bind()) return;
    const token = ++pending;
    const apply = () => {
      if (token !== pending || snapshot.revision !== revision || snapshot.conversation !== conversation || !visible()) return;
      selectHost();
      pinned = snapshot.pinned;
      if (snapshot.changed && !log.children.length) {
        for (const el of owners()) if (!isRoot(el)) writeTop(el, 0);
        return;
      }
      for (const saved of snapshot.parents) if (saved.el !== host) writeTop(saved.el, saved.top, saved.left);
      if (pinned) writeTop(host, host.scrollHeight, snapshot.left);
      else {
        const row = snapshot.anchor && [...log.children].find(el => el.dataset.chatIndex === snapshot.anchor.index);
        if (row) {
          const top = isRoot(host) ? 0 : host.getBoundingClientRect().top + host.clientTop;
          writeTop(host, host.scrollTop + row.getBoundingClientRect().top - top - snapshot.anchor.offset, snapshot.left);
        } else writeTop(host, snapshot.top, snapshot.left);
      }
    };
    apply();
    watchLast();
    // content-visibility và ảnh có thể hoàn tất bố cục sau lần vẽ DOM đồng bộ.
    requestAnimationFrame(() => { apply(); requestAnimationFrame(apply); });
  }

  function toEnd(id) {
    const snapshot = capture(id, true);
    restore(snapshot);
  }

  window.ARKChatScroll = Object.freeze({ capture, restore, toEnd });
})();
