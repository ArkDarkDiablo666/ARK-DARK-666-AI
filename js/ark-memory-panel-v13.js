// ARK_MEMORY_PANEL_V13_1 — Memory panel with accessible toast and true error handling.
(() => {
  'use strict';
  if (window.__arkMemoryPanelV131) return;
  window.__arkMemoryPanelV131 = true;

  const start = () => {
    const info = document.getElementById('memInfo');
    if (!info || document.getElementById('arkMemoryManageBtn')) return;

    // Toasts live outside <dialog> and use high-contrast, theme-neutral colors.
    // A modal dialog is in the browser top layer; toasts are displayed INSIDE
    // the dialog while it is open to avoid being hidden behind its backdrop.
    const dialog = document.createElement('dialog');
    dialog.id = 'arkMemoryDialog';
    dialog.style.cssText = 'width:min(700px,94vw);max-height:86vh;overflow:auto;background:var(--surface,#18181b);color:var(--ink,#f4f1f1);border:1px solid var(--line,#2f2a2b);border-top:3px solid var(--accent,#e11d2e);border-radius:16px;padding:18px;box-sizing:border-box';
    dialog.setAttribute('aria-label', 'Bộ nhớ ARK AI');

    const style = document.createElement('style');
    style.textContent = `
      #arkMemoryDialog::backdrop {background:rgba(0,0,0,.72);backdrop-filter:blur(3px)}
      #arkMemoryDialog {font:14px/1.55 "Be Vietnam Pro",system-ui,sans-serif}
      #arkMemoryDialog h3 {font-size:19px;font-weight:800;margin:0 0 12px}
      #arkMemoryDialog p {color:var(--muted,#a3999a)}
      #arkMemoryDialog input,#arkMemoryDialog textarea {display:block;width:100%;box-sizing:border-box;background:var(--field,#0b0b0c);color:var(--ink,#f4f1f1);border:1px solid var(--line,#2f2a2b);border-radius:9px;padding:10px;font:inherit}
      #arkMemoryDialog input:focus,#arkMemoryDialog textarea:focus {outline:2px solid var(--accent,#e11d2e);outline-offset:1px}
      #arkMemoryDialog .ark-memory-actions {display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 0}
      #arkMemoryDialog .ark-memory-actions button {border:1px solid var(--line,#2f2a2b);border-radius:9px;padding:9px 12px;cursor:pointer;background:var(--raise,#232327);color:var(--ink,#f4f1f1);font:600 13px/1.5 "Be Vietnam Pro",system-ui,sans-serif}
      #arkMemoryDialog .ark-memory-actions button:hover {border-color:var(--accent,#e11d2e)}
      #arkMemoryDialog .ark-memory-actions button:focus-visible {outline:2px solid var(--accent,#e11d2e);outline-offset:2px}
      #arkMemoryDialog .ark-memory-actions button:disabled {opacity:.55;cursor:wait}
      #arkMemoryDialog .ark-memory-actions button[data-primary="true"] {background:var(--accent,#e11d2e);color:white;border-color:var(--accent,#e11d2e)}
      #arkMemoryDialog .ark-memory-actions button[data-danger="true"] {color:var(--bad,#ff6b6b)}
      #arkMemoryDialog .ark-memory-results {white-space:pre-wrap;overflow-wrap:anywhere;max-height:230px;overflow:auto;color:var(--muted,#a3999a);font:12px/1.6 "JetBrains Mono",monospace}
      #arkMemoryDialog .ark-memory-toast-area {position:fixed;right:16px;bottom:16px;z-index:2147483647;display:grid;gap:9px;width:min(390px,calc(100vw - 32px));pointer-events:none}
      #arkMemoryDialog .ark-memory-toast {--tc:var(--accent,#e11d2e);position:relative;pointer-events:auto;display:flex;align-items:flex-start;gap:11px;padding:13px 38px 17px 14px;border:2px solid var(--tc);border-radius:14px;background:var(--surface,#18181b);color:var(--ink,#f4f1f1);box-shadow:0 14px 42px #0007;font:13px/1.5 "Be Vietnam Pro",system-ui,sans-serif;overflow:hidden;animation:arkMemoryToastIn .18s ease-out}
      #arkMemoryDialog .ark-memory-toast[data-type="success"] {--tc:#34d399}
      #arkMemoryDialog .ark-memory-toast[data-type="error"] {--tc:#ff5555}
      #arkMemoryDialog .ark-memory-toast[data-type="warning"] {--tc:#f59e0b}
      #arkMemoryDialog .ark-memory-toast[data-type="info"] {--tc:#3b82f6}
      #arkMemoryDialog .ark-memory-toast .toast-icon {color:var(--tc);flex:0 0 21px;width:21px;height:21px}
      #arkMemoryDialog .ark-memory-toast .toast-icon svg {width:21px;height:21px}
      #arkMemoryDialog .ark-memory-toast .toast-body {min-width:0;flex:1;overflow-wrap:anywhere}
      #arkMemoryDialog .ark-memory-toast .toast-body strong {display:block;font-size:11px;letter-spacing:.05em;text-transform:uppercase;margin-bottom:4px}
      #arkMemoryDialog .ark-memory-toast .toast-close {position:absolute;top:4px;right:6px;border:0;background:none;color:inherit;font-size:20px;cursor:pointer;padding:2px 6px}
      #arkMemoryDialog .ark-memory-toast .toast-progress {position:absolute;bottom:0;left:0;width:100%;height:3px;background:var(--tc);transform-origin:left;animation:arkMemoryProgress var(--duration,6s) linear forwards}
      #arkMemoryDialog .ark-memory-toast:hover .toast-progress {animation-play-state:paused}
      @keyframes arkMemoryToastIn {from {opacity:0;transform:translateY(12px)}to {opacity:1;transform:none}}
      @keyframes arkMemoryProgress {to {transform:scaleX(0)}}
      @media(max-width:600px){#arkMemoryDialog .ark-memory-toast-area {right:10px;bottom:10px;width:calc(100vw - 20px)}}
    `;
    document.head.appendChild(style);

    const toastArea = document.createElement('div');
    toastArea.className = 'ark-memory-toast-area';
    toastArea.setAttribute('aria-live', 'polite');
    toastArea.setAttribute('aria-relevant', 'additions');

    const toastIcons = {
      success:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
      error:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/>',
      warning:'<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v4M12 17h.01"/>',
      info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
    };
    function toast(message, type = 'info', duration = 4800) {
      const element = document.createElement('div');
      element.className = 'ark-memory-toast';
      element.dataset.type = type;
      element.setAttribute('role', type === 'error' ? 'alert' : 'status');
      const icon = document.createElement('span');
      icon.className = 'toast-icon';
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${toastIcons[type] || toastIcons.info}</svg>`;
      const body = document.createElement('div');
      body.className = 'toast-body';
      const title = document.createElement('strong');
      title.textContent = ({success:'Thành công',error:'Có lỗi',warning:'Cảnh báo',info:'Thông báo'})[type] || 'Thông báo';
      const content = document.createElement('div');
      content.textContent = String(message).slice(0,650);
      body.append(title, content);
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'toast-close';
      close.textContent = '×';
      close.setAttribute('aria-label','Đóng thông báo');
      const progress = document.createElement('div');
      progress.className = 'toast-progress';
      const remove = () => { clearTimeout(timerId); element.remove(); };
      close.addEventListener('click', remove);
      element.append(icon, body, close, progress);
      toastArea.appendChild(element);
      while (toastArea.children.length > 4) toastArea.firstChild.remove();
      let timerId = null;
      if (duration > 0) {
        element.style.setProperty('--duration', duration + 'ms');
        let remaining = duration;
        let started = performance.now();
        const resume = () => {started=performance.now();timerId=setTimeout(remove,remaining);};
        element.addEventListener('mouseenter', () => {
          clearTimeout(timerId);
          remaining=Math.max(0,remaining-(performance.now()-started));
        });
        element.addEventListener('mouseleave',resume);
        resume();
      } else progress.style.display = 'none';
      return remove;
    }

    const opener = document.createElement('button');
    opener.id = 'arkMemoryManageBtn';
    opener.type = 'button';
    opener.innerHTML = '<svg style="width:17px;height:17px;vertical-align:-3px;margin-right:6px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/></svg>Bộ nhớ dài hạn';
    opener.style.cssText = 'margin:8px 0;padding:8px 12px;cursor:pointer;border:1px solid var(--line,#2f2a2b);border-radius:9px;background:var(--raise,#232327);color:var(--ink,#f4f1f1);font:600 13px/1.4 Be Vietnam Pro,system-ui,sans-serif';
    info.parentElement?.append(opener);

    const heading = document.createElement('h3');
    heading.textContent = 'Bộ nhớ ARK AI';
    const description = document.createElement('p');
    description.textContent = 'Lưu hội thoại trên D1, tìm lại nội dung cũ và quản lý ký ức. Dữ liệu chỉ dành cho tài khoản đang đăng nhập.';
    const search = document.createElement('input');
    search.placeholder = 'Tìm lỗi, quyết định, tên file...';
    search.style.cssText = 'width:100%;padding:10px;box-sizing:border-box';
    search.setAttribute('aria-label', 'Tìm kiếm ký ức');
    const results = document.createElement('pre');
    results.className = 'ark-memory-results';
    results.setAttribute('aria-live', 'polite');
    const note = document.createElement('textarea');
    note.placeholder = 'Lưu quyết định hoặc thông tin quan trọng...';
    note.rows = 3;
    note.style.cssText = 'width:100%;margin-top:10px;padding:10px;box-sizing:border-box';
    const actions = document.createElement('div');
    actions.className = 'ark-memory-actions';
    const allButtons = [];
    let busy = false;

    function button(label, action) {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = label;
      if (['Ghi nhớ'].includes(label)) el.dataset.primary = 'true';
      if (label.startsWith('Xóa tất cả')) el.dataset.danger = 'true';
      allButtons.push(el);
      el.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        allButtons.forEach(b => { b.disabled = true; });
        el.textContent = 'Đang xử lý…';
        const dismiss = toast('Đang thực hiện: ' + label, 'info', 0);
        try {
          const outcome = await action();
          if (outcome?.message) toast(outcome.message, outcome.type || 'success');
        } catch (error) {
          const msg = String(error?.message || error);
          results.textContent = 'Lỗi: ' + msg;
          toast('Không thể ' + label.toLowerCase() + ': ' + msg, 'error', 7500);
        } finally {
          dismiss();
          el.textContent = label;
          busy = false;
          allButtons.forEach(b => { b.disabled = false; });
        }
      });
      actions.append(el);
      return el;
    }

    const searchButton = button('Tìm kiếm', async () => {
      const query = search.value.trim();
      if (!query) throw Error('Nhập từ khóa muốn tìm.');
      const rows = await window.ARKMemory.search(query);
      results.textContent = rows.map(x => `[${x.kind || 'memory'}] ${String(x.text || '').slice(0, 1800)}`).join('\n\n') || 'Không có kết quả.';
      return {message:`Tìm kiếm hoàn tất: ${rows.length} kết quả.`,type:rows.length ? 'success' : 'warning'};
    });
    search.addEventListener('keydown', event => {
      if (event.key === 'Enter') {event.preventDefault();searchButton.click();}
    });
    button('Ghi nhớ', async () => {
      const content = note.value.trim();
      if (!content) throw Error('Nhập nội dung cần ghi nhớ.');
      await window.ARKMemory.remember(content);
      note.value = '';
      results.textContent = 'Đã lưu ghi chú vào D1.';
      return {message:'Đã ghi nhớ thành công vào D1.'};
    });
    button('Nhập lịch sử cũ', async () => {
      const r = await window.ARKMemory.migrateLocal();
      const text = `Đã chuyển ${r.ok}/${r.total} cuộc trò chuyện; lỗi: ${r.fail}.`;
      results.textContent = text;
      return {message:text,type:r.fail ? 'warning' : 'success'};
    });
    button('Đồng bộ', async () => {
      const r = await window.ARKMemory.remote();
      const count = Number(r?.loaded || 0);
      results.textContent = `Đã đọc ${count} cuộc trò chuyện từ D1 và cập nhật dữ liệu cục bộ.`;
      return {message:'Đồng bộ D1 thành công.'};
    });
    button('Lập chỉ mục AI (8 mục)', async () => {
      const r = await window.ARKMemory.req('index');
      const count = Number(r?.indexed || 0);
      results.textContent = `Đã lập chỉ mục ${count} mục.`;
      return {message:`Đã lập chỉ mục ${count} mục.`,type:count ? 'success' : 'warning'};
    });
    button('Xuất dữ liệu', async () => {
      const data = await window.ARKMemory.req('export');
      const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'ark-memory-export.json';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return {message:'Đã tạo file xuất ký ức JSON.'};
    });
    button('Xóa tất cả (D1 + máy này)', async () => {
      const accepted = window.confirm('XÓA VĨNH VIỄN hội thoại và ký ức của tài khoản này trên D1 và trình duyệt đang dùng?');
      if (!accepted) return null;
      await window.ARKMemory.clearAll();
      const email = window.ARKMemoryIdentity?.current?.() || 'guest';
      localStorage.removeItem('ptv_convs');
      localStorage.removeItem('ptv_cur');
      localStorage.removeItem('ark_mem_browser_' + encodeURIComponent(email) + '_convs');
      localStorage.removeItem('ark_mem_browser_' + encodeURIComponent(email) + '_current');
      toast('Đã xóa dữ liệu bộ nhớ. Đang tải lại trang.', 'success', 1200);
      setTimeout(() => location.reload(), 950);
      return null;
    });
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = 'Đóng';
    closeButton.addEventListener('click', () => dialog.close());
    actions.append(closeButton);

    dialog.append(heading, description, search, results, note, actions, toastArea);
    document.body.appendChild(dialog);
    opener.addEventListener('click', () => {
      dialog.showModal();
      if (!localStorage.getItem('ptv_gid')) {
        toast('Hãy đăng nhập Google để sử dụng bộ nhớ D1.', 'warning', 5200);
      }
      search.focus();
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {once:true});
  } else {
    start();
  }
})();
