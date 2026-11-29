
/* ARK_NOTEBOOK_CELL_HEIGHT_V52 */

(() => {
  "use strict";

  if (window.ARKCellHeightV52) return;
  window.ARKCellHeightV52 = true;

  const notebook = document.getElementById(
    "arkNotebookV2"
  );

  if (!notebook) return;

  // Thiết lập giao diện cell.
  const style = document.createElement("style");
  style.id = "ark-cell-height-v52-css";

  style.textContent = `
    #arkNotebookV2 .ark52-cell .ark52-editor-slot {
      height: auto !important;
      min-height: 0 !important;
      max-height: none !important;
      overflow: visible !important;
    }

    #arkNotebookV2 .ark52-cell .CodeMirror {
      box-sizing: border-box !important;
      height: var(
        --ark52-cell-height,
        300px
      ) !important;
      min-height: 260px !important;
      max-height: none !important;
    }

    #arkNotebookV2 .ark52-cell .CodeMirror-scroll {
      min-height: 100% !important;
    }

    #arkNotebookV2 .ark52-cell textarea:not(#nbCode) {
      min-height: 280px;
      resize: vertical;
    }

    #arkNotebookV2 .ark52-resizer {
      height: 11px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: ns-resize;
      touch-action: none;
      user-select: none;
      border-radius: 0 0 9px 9px;
      background: transparent;
    }

    #arkNotebookV2 .ark52-resizer::before {
      content: "";
      display: block;
      width: 54px;
      height: 3px;
      border-radius: 99px;
      background: var(--line, #3e3e46);
      transition:
        background .15s,
        width .15s;
    }

    #arkNotebookV2 .ark52-resizer:hover::before,
    #arkNotebookV2 .ark52-resizer:focus-visible::before {
      width: 84px;
      background: var(--accent, #e11d2e);
    }

    #arkNotebookV2 .ark52-resizer:focus-visible {
      outline: 2px solid var(
        --accent,
        #e11d2e
      );
      outline-offset: -2px;
    }

    @media (max-width: 650px) {
      #arkNotebookV2 .ark52-cell .CodeMirror {
        min-height: 200px !important;
      }
    }
  `;

  document.head.appendChild(style);

  // Nhận diện nút chạy của từng cell.
  function isRunButton(button) {
    const label = (
      button.textContent || ""
    ).trim().toLowerCase();

    return /^(?:▶|▷|▸)?\s*chạy\s*$/.test(label);
  }

  // Chỉ chọn card cell, không chọn editor file.
  function findCell(editor) {
    let node = editor.parentElement;

    while (node && node !== notebook) {
      const buttons = [
        ...node.querySelectorAll("button")
      ];

      const hasRun = buttons.some(
        isRunButton
      );

      const hasRename = buttons.some(
        button =>
          /^(?:đổi tên|rename)$/i.test(
            (
              button.textContent || ""
            ).trim()
          )
      );

      const sameEditor =
        node.querySelector(".CodeMirror") === editor;

      if (
        hasRun &&
        hasRename &&
        sameEditor
      ) {
        return node;
      }

      node = node.parentElement;
    }

    return null;
  }

  // Đổi chiều cao CodeMirror.
  function setHeight(wrapper, height) {
    const value = Math.max(
      200,
      Math.min(
        1200,
        Math.round(height)
      )
    );

    if (
      Number(wrapper.dataset.ark52Height) === value
    ) {
      return;
    }

    wrapper.dataset.ark52Height = String(value);

    wrapper.style.setProperty(
      "--ark52-cell-height",
      value + "px"
    );

    const cm = wrapper.CodeMirror;

    if (
      cm &&
      typeof cm.refresh === "function"
    ) {
      requestAnimationFrame(() => {
        if (wrapper.isConnected) {
          cm.refresh();
        }
      });
    }
  }

  // Tự điều chỉnh chiều cao theo số dòng.
  function autoHeight(wrapper) {
    const cm = wrapper.CodeMirror;

    if (
      !cm ||
      typeof cm.lineCount !== "function"
    ) {
      return;
    }

    const lineHeight =
      typeof cm.defaultTextHeight === "function"
        ? Math.max(
            16,
            cm.defaultTextHeight()
          )
        : 20;

    let rows = cm.lineCount() + 2;

    // Tính thêm số dòng khi bật line wrapping.
    if (
      cm.getOption &&
      cm.getOption("lineWrapping") &&
      typeof cm.defaultCharWidth === "function" &&
      typeof cm.getLine === "function"
    ) {
      const width = Math.max(
        250,
        wrapper.clientWidth - 65
      );

      const chars = Math.max(
        25,
        Math.floor(
          width / Math.max(
            6,
            cm.defaultCharWidth()
          )
        )
      );

      rows = 2;

      for (
        let i = 0;
        i < cm.lineCount();
        i++
      ) {
        rows += Math.max(
          1,
          Math.ceil(
            (
              cm.getLine(i) || ""
            ).length / chars
          )
        );
      }
    }

    const limit = Math.max(
      500,
      Math.min(
        900,
        window.innerHeight * 0.78
      )
    );

    const minimum =
      window.innerWidth < 650
        ? 220
        : 300;

    const desired = Math.min(
      limit,
      Math.max(
        minimum,
        rows * lineHeight + 24
      )
    );

    const manual = Number(
      wrapper.dataset.ark52Manual
    ) || 0;

    setHeight(
      wrapper,
      Math.max(desired, manual)
    );
  }

  // Khởi tạo từng cell.
  function initialize(wrapper) {
    if (
      wrapper.dataset.ark52Ready === "1"
    ) {
      return;
    }

    const cell = findCell(wrapper);

    if (!cell) return;

    const slot = wrapper.parentElement;

    if (!slot) return;

    wrapper.dataset.ark52Ready = "1";

    cell.classList.add(
      "ark52-cell"
    );

    slot.classList.add(
      "ark52-editor-slot"
    );

    // Thanh kéo bên dưới editor.
    const handle = document.createElement(
      "div"
    );

    handle.className = "ark52-resizer";
    handle.tabIndex = 0;

    handle.setAttribute(
      "role",
      "separator"
    );

    handle.setAttribute(
      "aria-orientation",
      "horizontal"
    );

    handle.setAttribute(
      "aria-label",
      "Kéo lên xuống để đổi chiều cao cell"
    );

    wrapper.insertAdjacentElement(
      "afterend",
      handle
    );

    let originY = 0;
    let originHeight = 0;
    let active = false;

    handle.addEventListener(
      "pointerdown",
      event => {
        if (event.button !== 0) return;

        active = true;
        originY = event.clientY;

        originHeight = Number(
          wrapper.dataset.ark52Height
        ) || 300;

        handle.setPointerCapture(
          event.pointerId
        );

        event.preventDefault();
      }
    );

    handle.addEventListener(
      "pointermove",
      event => {
        if (!active) return;

        const value = Math.max(
          200,
          Math.min(
            1200,
            originHeight +
            event.clientY -
            originY
          )
        );

        wrapper.dataset.ark52Manual =
          String(value);

        setHeight(
          wrapper,
          value
        );
      }
    );

    const stop = () => {
      active = false;
    };

    handle.addEventListener(
      "pointerup",
      stop
    );

    handle.addEventListener(
      "pointercancel",
      stop
    );

    // Có thể dùng phím mũi tên để đổi chiều cao.
    handle.addEventListener(
      "keydown",
      event => {
        if (
          event.key !== "ArrowUp" &&
          event.key !== "ArrowDown"
        ) {
          return;
        }

        const current = Number(
          wrapper.dataset.ark52Height
        ) || 300;

        const value = Math.max(
          200,
          Math.min(
            1200,
            current +
            (
              event.key === "ArrowDown"
                ? 40
                : -40
            )
          )
        );

        wrapper.dataset.ark52Manual =
          String(value);

        setHeight(
          wrapper,
          value
        );

        event.preventDefault();
      }
    );

    const cm = wrapper.CodeMirror;

    if (
      cm &&
      typeof cm.on === "function"
    ) {
      cm.on(
        "changes",
        () => {
          requestAnimationFrame(
            () => autoHeight(wrapper)
          );
        }
      );
    }

    autoHeight(wrapper);
  }

  // Theo dõi cell mới được thêm vào Notebook.
  let scheduled = false;

  function scan() {
    scheduled = false;

    notebook
      .querySelectorAll(".CodeMirror")
      .forEach(initialize);
  }

  function schedule() {
    if (scheduled) return;

    scheduled = true;
    requestAnimationFrame(scan);
  }

  const observer = new MutationObserver(
    schedule
  );

  observer.observe(
    notebook,
    {
      childList: true,
      subtree: true
    }
  );

  window.addEventListener(
    "resize",
    schedule,
    {
      passive: true
    }
  );

  schedule();
})();
