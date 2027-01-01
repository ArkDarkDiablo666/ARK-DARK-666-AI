// Xem toàn bộ dữ liệu với TanStack Virtual; giữ phân trang khi bundle chưa sẵn sàng.
const instances = new WeakMap();
const ROW_HEIGHT = 38, PAGE_SIZE = 100;
let library;
const load = () => library ||= import('../vendor/ark74/virtual-core.js').catch(error => { library = null; throw error; });
const node = (document, tag, text, className) => { const el = document.createElement(tag); if (text != null) el.textContent = text; if (className) el.className = className; return el; };
export function disposeDatasetPreview(container) { instances.get(container)?.destroy(); }

export function renderDatasetPreview(container, headers, rows, options = {}) {
  disposeDatasetPreview(container);
  if (!Array.isArray(headers) || !Array.isArray(rows)) throw Error('Dữ liệu bảng không hợp lệ.');
  const document = container.ownerDocument, columns = headers.length + 1;
  const frame = node(document, 'div', null, 'ark74-virtual-table');
  frame.setAttribute('role', 'table'); frame.setAttribute('aria-label', 'Xem trước dữ liệu');
  frame.setAttribute('aria-colcount', String(columns)); frame.setAttribute('aria-rowcount', String(rows.length + 1));
  frame.style.setProperty('--ark74-grid-columns', headers.length ? `56px repeat(${headers.length}, minmax(160px, 1fr))` : '56px');
  frame.style.setProperty('--ark74-row-height', `${ROW_HEIGHT}px`);
  frame.style.setProperty('--ark74-grid-width', `${56 + headers.length * 160}px`);
  const tools = node(document, 'div', null, 'actions ark74-table-tools');
  const summary = node(document, 'span', '', 'muted'), label = node(document, 'label', 'Dòng ');
  const jump = node(document, 'input'); jump.type = 'number'; jump.min = '1'; jump.max = String(Math.max(1, rows.length)); jump.value = '1'; jump.setAttribute('aria-label', 'Số dòng cần xem');
  const go = node(document, 'button', 'Đi tới'), prev = node(document, 'button', 'Trang trước'), next = node(document, 'button', 'Trang sau');
  for (const button of [go, prev, next]) button.type = 'button';
  label.append(jump); tools.append(summary, label, go, prev, next);
  const headClip = node(document, 'div', null, 'ark74-grid-head-clip'), head = node(document, 'div', null, 'ark74-grid-row ark74-grid-head');
  head.setAttribute('role', 'row'); head.setAttribute('aria-rowindex', '1');
  for (const title of ['#', ...headers]) { const cell = node(document, 'div', String(title), 'ark74-grid-cell'); cell.setAttribute('role', 'columnheader'); head.append(cell); }
  headClip.append(head);
  const viewport = node(document, 'div', null, 'ark74-grid-viewport'), sizer = node(document, 'div', null, 'ark74-grid-sizer');
  viewport.tabIndex = 0; viewport.setAttribute('role', 'rowgroup'); viewport.setAttribute('aria-label', 'Các dòng dữ liệu'); viewport.append(sizer);
  frame.append(tools, headClip, viewport); container.replaceChildren(frame);
  let destroyed = false, virtualizer = null, cleanup = null, page = 0;
  const makeRow = (index, top = null) => {
    const row = node(document, 'div', null, 'ark74-grid-row'); row.dataset.index = String(index);
    row.setAttribute('role', 'row'); row.setAttribute('aria-rowindex', String(index + 2));
    if (top !== null) { row.classList.add('ark74-grid-virtual'); row.style.transform = `translateY(${top}px)`; }
    for (let col = -1; col < headers.length; col++) {
      const value = col < 0 ? String(index + 1) : String(rows[index]?.[col] ?? '');
      const cell = node(document, 'div', value.length > 250 ? value.slice(0, 250) + '…' : value, 'ark74-grid-cell');
      cell.setAttribute('role', col < 0 ? 'rowheader' : 'cell'); cell.title = value.slice(0, 8000);
      row.append(cell);
    }
    return row;
  };
  const paged = () => {
    const start = page * PAGE_SIZE, end = Math.min(rows.length, start + PAGE_SIZE);
    sizer.style.height = ''; sizer.replaceChildren(...rows.slice(start, end).map((_, offset) => makeRow(start + offset)));
    summary.textContent = rows.length ? `${start + 1}–${end} / ${rows.length.toLocaleString('vi-VN')} dòng` : 'Chưa có dòng dữ liệu.';
    prev.disabled = page <= 0; next.disabled = end >= rows.length; go.disabled = !rows.length;
  };
  const render = () => {
    if (destroyed || !virtualizer) return;
    sizer.style.height = `${virtualizer.getTotalSize()}px`;
    sizer.replaceChildren(...virtualizer.getVirtualItems().map(item => makeRow(item.index, item.start)));
  };
  const scrollToRow = index => {
    if (destroyed || !rows.length) return;
    index = Math.max(0, Math.min(rows.length - 1, Math.trunc(Number(index) || 0)));
    jump.value = String(index + 1);
    if (virtualizer) virtualizer.scrollToIndex(index, { align: 'start' });
    else { page = Math.floor(index / PAGE_SIZE); paged(); viewport.scrollTop = (index % PAGE_SIZE) * ROW_HEIGHT; }
  };
  go.onclick = () => scrollToRow(Number(jump.value) - 1);
  jump.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); go.click(); } };
  prev.onclick = () => { page--; paged(); viewport.scrollTop = 0; };
  next.onclick = () => { page++; paged(); viewport.scrollTop = 0; };
  viewport.addEventListener('scroll', () => { headClip.scrollLeft = viewport.scrollLeft; }, { passive: true });
  viewport.addEventListener('keydown', event => { if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); scrollToRow(event.key === 'Home' ? 0 : rows.length - 1); } });
  paged();
  const result = { scrollToRow, destroy() { if (destroyed) return; destroyed = true; cleanup?.(); instances.delete(container); }, ready: null };
  instances.set(container, result);
  result.ready = Promise.resolve(options.virtualCore || load()).then(core => {
    if (destroyed) return 'destroyed';
    virtualizer = new core.Virtualizer({ count: rows.length, getScrollElement: () => viewport,
      estimateSize: () => ROW_HEIGHT, overscan: 6, observeElementRect: core.observeElementRect,
      observeElementOffset: core.observeElementOffset, scrollToFn: core.elementScroll, onChange: render });
    cleanup = virtualizer._didMount(); virtualizer._willUpdate(); render();
    prev.hidden = next.hidden = true;
    summary.textContent = `${rows.length.toLocaleString('vi-VN')} dòng · Cuộn để xem toàn bộ`;
    frame.dataset.engine = 'tanstack-virtual'; return 'tanstack-virtual';
  }).catch(() => {
    if (destroyed) return 'destroyed';
    cleanup?.(); virtualizer = null; frame.dataset.engine = 'paged'; paged();
    (options.notify || window.ARKWorkspaceV65?.toast)?.('Đang hiển thị dữ liệu theo trang. Bạn vẫn có thể xem và xuất toàn bộ dữ liệu.', 'warn');
    return 'paged';
  });
  return result;
}
