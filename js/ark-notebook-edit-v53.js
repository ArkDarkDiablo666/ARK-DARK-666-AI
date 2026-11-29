
/* ARK_NOTEBOOK_EDIT_NAV_V53 */
(() => {
  'use strict';

  if (window.ARKNotebookV53) return;

  const root = document.getElementById('arkNotebookV2');
  if (!root) return;

  window.ARKNotebookV53 = true;

  // Go co che V52 neu con sot lai.
  document.getElementById(
    'ark-cell-height-v52-css'
  )?.remove();

  root.querySelectorAll('.ark52-resizer')
    .forEach(e => e.remove());

  root.querySelectorAll(
    '.ark52-editor-slot,.ark52-cell'
  ).forEach(e => {
    e.classList.remove(
      'ark52-editor-slot',
      'ark52-cell'
    );
  });

  const text = e =>
    (e?.textContent || '').trim().toLowerCase();

  const isRun = e =>
    /^(?:▶|▷|▸)?\s*chạy$/.test(text(e));

  const isRename = e =>
    /^(đổi tên|rename)$/.test(text(e));

  const isAddCode = e =>
    /^\+\s*code$/.test(text(e));

  const isAddText = e =>
    /^\+\s*(văn bản|text)$/.test(text(e));

  const states = new WeakMap();

  const MIN = 240;
  const DEFAULT = 320;
  const MAX = 1200;

  const limit = n =>
    Math.max(
      MIN,
      Math.min(MAX, Math.round(n))
    );

  // Tim dung card cell, khong chon editor main.py.
  function codeCard(wrapper) {
    let n = wrapper.parentElement;

    while (n && n !== root) {
      const buttons = [
        ...n.querySelectorAll('button')
      ];

      if (
        n.querySelector('.CodeMirror') === wrapper &&
        buttons.some(isRun) &&
        buttons.some(isRename)
      ) {
        return n;
      }

      n = n.parentElement;
    }

    return null;
  }

  function heightFor(cm, state) {
    const lines =
      typeof cm.lineCount === 'function'
        ? cm.lineCount()
        : 1;

    const lineHeight =
      typeof cm.defaultTextHeight === 'function'
        ? Math.max(17, cm.defaultTextHeight())
        : 21;

    const content = Math.min(
      MAX,
      (lines + 2) * lineHeight + 22
    );

    const minimum =
      window.innerWidth < 650
        ? 260
        : DEFAULT;

    return limit(
      Math.max(
        minimum,
        content,
        state.manual || 0
      )
    );
  }

  // Su dung API CodeMirror, khong thay doi
  // CodeMirror-scroll hay textarea noi bo.
  function setHeight(cm, state, height) {
    const wrapper =
      cm.getWrapperElement?.();

    if (!wrapper || !wrapper.isConnected) {
      return;
    }

    const px = limit(height);

    if (state.height === px) return;

    state.height = px;

    cm.setSize?.('100%', px);

    wrapper.style.setProperty(
      'height',
      px + 'px',
      'important'
    );

    cm.refresh?.();
  }

  function init(cm) {
    if (!cm || states.has(cm)) return;

    const wrapper =
      cm.getWrapperElement?.();

    if (!wrapper) return;

    const card = codeCard(wrapper);
    if (!card) return;

    const slot = wrapper.parentElement;
    if (!slot) return;

    card.classList.add('ark53-cell');
    slot.classList.add('ark53-slot');
    wrapper.classList.add('ark53-code');

    const state = {
      height: 0,
      manual: 0,
      card
    };

    states.set(cm, state);

    if (cm.getOption?.('readOnly')) {
      cm.setOption('readOnly', false);
    }

    // Thanh keo chieu cao tung cell.
    const grip = document.createElement('div');

    grip.className = 'ark53-grip';
    grip.tabIndex = 0;

    grip.setAttribute(
      'role',
      'separator'
    );

    grip.setAttribute(
      'aria-orientation',
      'horizontal'
    );

    grip.setAttribute(
      'aria-label',
      'Kéo để thay đổi chiều cao cell'
    );

    wrapper.insertAdjacentElement(
      'afterend',
      grip
    );

    let drag = null;

    grip.addEventListener(
      'pointerdown',
      e => {
        if (e.button !== 0) return;

        drag = {
          y: e.clientY,
          h: state.height || DEFAULT
        };

        grip.setPointerCapture(
          e.pointerId
        );

        e.preventDefault();
      }
    );

    grip.addEventListener(
      'pointermove',
      e => {
        if (!drag) return;

        state.manual = limit(
          drag.h + e.clientY - drag.y
        );

        setHeight(
          cm,
          state,
          state.manual
        );
      }
    );

    for (const event of [
      'pointerup',
      'pointercancel',
      'lostpointercapture'
    ]) {
      grip.addEventListener(
        event,
        () => {
          drag = null;
        }
      );
    }

    // Ho tro thay doi chieu cao bang ban phim.
    grip.addEventListener(
      'keydown',
      e => {
        if (
          e.key !== 'ArrowUp' &&
          e.key !== 'ArrowDown'
        ) {
          return;
        }

        state.manual = limit(
          (state.height || DEFAULT) +
          (
            e.key === 'ArrowDown'
              ? 40
              : -40
          )
        );

        setHeight(
          cm,
          state,
          state.manual
        );

        e.preventDefault();
      }
    );

    // Khi bam vao editor, giu focus CodeMirror.
    wrapper.addEventListener(
      'pointerup',
      e => {
        if (
          e.target.closest('.CodeMirror')
        ) {
          cm.focus?.();
        }
      }
    );

    let pending = false;

    const update = () => {
      if (pending) return;

      pending = true;

      requestAnimationFrame(() => {
        pending = false;

        setHeight(
          cm,
          state,
          heightFor(cm, state)
        );
      });
    };

    cm.on?.('changes', update);

    update();
  }

  // Thu thap cell Code va cell Van ban.
  function cells() {
    const found = new Set();

    root.querySelectorAll('.CodeMirror')
      .forEach(wrapper => {
        const card = codeCard(wrapper);

        if (card) {
          found.add(card);
        }
      });

    for (
      const button of root.querySelectorAll('button')
    ) {
      if (!isRename(button)) continue;

      let node = button.parentElement;

      while (node && node !== root) {
        const buttons = [
          ...node.querySelectorAll('button')
        ];

        const renameCount =
          buttons.filter(isRename).length;

        if (
          renameCount === 1 &&
          buttons.some(isAddCode) &&
          buttons.some(isAddText)
        ) {
          found.add(node);
          break;
        }

        node = node.parentElement;
      }
    }

    return [...found]
      .filter(
        e =>
          e.isConnected &&
          e.getClientRects().length
      )
      .sort(
        (a, b) =>
          a.compareDocumentPosition(b) &
          Node.DOCUMENT_POSITION_FOLLOWING
            ? -1
            : 1
      );
  }

  // Thanh dieu huong cell o canh phai.
  const nav = document.createElement('div');

  nav.className = 'ark53-nav';

  nav.setAttribute(
    'aria-label',
    'Điều hướng nhanh giữa các cell'
  );

  nav.innerHTML = `
    <button
      class="ark53-prev"
      type="button"
      aria-label="Cell trước"
    >⌃</button>

    <div
      class="ark53-track"
      role="slider"
      tabindex="0"
      aria-label="Chuyển đến cell"
      aria-valuemin="1"
      aria-valuemax="1"
      aria-valuenow="1"
    >
      <div class="ark53-thumb"></div>
    </div>

    <span
      class="ark53-count"
      aria-live="off"
    >1/1</span>

    <button
      class="ark53-next"
      type="button"
      aria-label="Cell sau"
    >⌄</button>
  `;

  document.body.append(nav);

  const track =
    nav.querySelector('.ark53-track');

  const thumb =
    nav.querySelector('.ark53-thumb');

  let list = [];
  let active = 0;
  let dragging = false;

  function jump(index, smooth = true) {
    if (!list.length) return;

    active = Math.max(
      0,
      Math.min(
        list.length - 1,
        index
      )
    );

    list[active].scrollIntoView({
      behavior: smooth ? 'smooth' : 'instant',
      block: 'start'
    });

    paint();
  }

  function paint() {
    nav.hidden =
      !root.getClientRects().length ||
      list.length < 2;

    if (nav.hidden) return;

    const max = list.length - 1;
    const thumbHeight = 24;

    const available = Math.max(
      0,
      track.clientHeight - thumbHeight
    );

    thumb.style.top = (
      max
        ? active / max * available
        : 0
    ) + 'px';

    track.setAttribute(
      'aria-valuemax',
      String(list.length)
    );

    track.setAttribute(
      'aria-valuenow',
      String(active + 1)
    );

    nav.querySelector(
      '.ark53-count'
    ).textContent =
      (active + 1) + '/' + list.length;
  }

  function activeFromScroll() {
    if (dragging || !list.length) return;

    let nearest = 0;
    let distance = Infinity;

    const ref = Math.max(
      80,
      window.innerHeight * 0.28
    );

    list.forEach((cell, index) => {
      const d = Math.abs(
        cell.getBoundingClientRect().top -
        ref
      );

      if (d < distance) {
        distance = d;
        nearest = index;
      }
    });

    active = nearest;
    paint();
  }

  function pointerIndex(e) {
    const box =
      track.getBoundingClientRect();

    const ratio = Math.max(
      0,
      Math.min(
        1,
        (e.clientY - box.top) /
        Math.max(1, box.height)
      )
    );

    return Math.round(
      ratio * (list.length - 1)
    );
  }

  track.addEventListener(
    'pointerdown',
    e => {
      if (e.button !== 0) return;

      dragging = true;

      track.setPointerCapture(
        e.pointerId
      );

      jump(
        pointerIndex(e),
        false
      );

      e.preventDefault();
    }
  );

  track.addEventListener(
    'pointermove',
    e => {
      if (dragging) {
        jump(
          pointerIndex(e),
          false
        );
      }
    }
  );

  for (const event of [
    'pointerup',
    'pointercancel',
    'lostpointercapture'
  ]) {
    track.addEventListener(
      event,
      () => {
        dragging = false;
        activeFromScroll();
      }
    );
  }

  track.addEventListener(
    'keydown',
    e => {
      const delta =
        e.key === 'ArrowUp'
          ? -1
          : e.key === 'ArrowDown'
            ? 1
            : 0;

      if (delta) {
        jump(active + delta);
        e.preventDefault();
      }

      if (e.key === 'Home') {
        jump(0);
        e.preventDefault();
      }

      if (e.key === 'End') {
        jump(list.length - 1);
        e.preventDefault();
      }
    }
  );

  nav.querySelector(
    '.ark53-prev'
  ).onclick = () => jump(active - 1);

  nav.querySelector(
    '.ark53-next'
  ).onclick = () => jump(active + 1);

  // Theo doi cell moi, khong quet lai
  // lien tuc khi nguoi dung go code.
  let scanTimer;

  function scan() {
    for (
      const wrapper of
      root.querySelectorAll('.CodeMirror')
    ) {
      const cm = wrapper.CodeMirror;

      if (cm) init(cm);
    }

    list = cells();
    activeFromScroll();
  }

  function schedule() {
    clearTimeout(scanTimer);

    scanTimer = setTimeout(
      scan,
      120
    );
  }

  new MutationObserver(records => {
    if (
      records.some(
        record =>
          !record.target.closest?.(
            '.CodeMirror'
          )
      )
    ) {
      schedule();
    }
  }).observe(
    root,
    {
      childList: true,
      subtree: true
    }
  );

  document.addEventListener(
    'scroll',
    activeFromScroll,
    {
      capture: true,
      passive: true
    }
  );

  window.addEventListener(
    'resize',
    schedule,
    {
      passive: true
    }
  );

  document.addEventListener(
    'click',
    schedule
  );

  schedule();
})();

