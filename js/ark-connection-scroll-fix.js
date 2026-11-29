
/*
 * ARK AI - Index Connector Auto Height V2
 * Tu dong do noi dung va giam khoang trong.
 */

(() => {
  "use strict";

  const panel = document.getElementById(
    "arkIndexConnectionsPanel"
  );

  const frame = document.getElementById(
    "arkIndexConnectionsFrame"
  );

  if (
    !panel ||
    !frame ||
    window.__arkIndexNaturalHeightV2
  ) {
    return;
  }

  window.__arkIndexNaturalHeightV2 = true;

  let observer = null;
  let resizeObserver = null;
  let childWindow = null;
  let scheduled = false;

  // 1. Do chieu cao man hinh con lai

  function panelSize() {
    if (panel.hidden) return;

    const top = Math.max(
      0,
      panel.getBoundingClientRect().top
    );

    const available = Math.max(
      180,
      Math.floor(
        window.innerHeight - top - 4
      )
    );

    panel.style.setProperty(
      "--ark-connection-available",
      available + "px"
    );
  }

  // 2. Do chieu cao noi dung that
  // Khong lay body.scrollHeight vi gia tri
  // co the bang chieu cao iframe cu.

  function contentSize() {
    if (!frame.getAttribute("src")) {
      return;
    }

    try {
      const doc = frame.contentDocument;

      if (!doc || !doc.body) {
        return;
      }

      const main =
        doc.querySelector("main.wrap") ||
        doc.querySelector(".wrap");

      if (!main) return;

      const padding = parseFloat(
        doc.defaultView.getComputedStyle(
          doc.body
        ).paddingBottom
      ) || 0;

      let needed =
        main.getBoundingClientRect().bottom +
        padding +
        2;

      // Khi mo dialog, mo rong iframe
      // de khong cat mat hop thiet lap.

      const dialog = doc.querySelector(
        "dialog[open]"
      );

      if (dialog) {
        needed = Math.max(
          needed,
          dialog.getBoundingClientRect().bottom + 18
        );
      }

      needed = Math.ceil(
        Math.max(
          120,
          Math.min(100000, needed)
        )
      );

      if (
        Math.abs(
          frame.getBoundingClientRect().height -
          needed
        ) > 2
      ) {
        frame.style.height =
          needed + "px";
      }

    } catch (error) {
      // Giu co che du phong neu iframe
      // khong the truy cap truc tiep.
    }
  }

  // 3. Dong bo vi tri dialog

  function viewport() {
    if (
      !frame.contentWindow ||
      !frame.getAttribute("src")
    ) {
      return;
    }

    frame.contentWindow.postMessage(
      {
        type: "ARK_CONNECTION_VIEWPORT",
        top: Math.max(
          12,
          -frame.getBoundingClientRect().top + 18
        )
      },
      location.origin
    );
  }

  // 4. Tranh tinh lai lien tuc

  function update() {
    if (scheduled) return;

    scheduled = true;

    requestAnimationFrame(() => {
      scheduled = false;

      panelSize();
      contentSize();
      viewport();
    });
  }

  // 5. Giu thanh cuon rieng trong textarea,
  // JSON editor va dialog.

  function canChildScroll(event, win, doc) {
    if (doc.querySelector("dialog[open]")) {
      return true;
    }

    for (
      let node = event.target;
      node && node !== doc.body;
      node = node.parentElement
    ) {
      if (!(node instanceof win.HTMLElement)) {
        continue;
      }

      const style = win.getComputedStyle(
        node
      );

      if (
        !/(auto|scroll)/.test(style.overflowY) ||
        node.scrollHeight <= node.clientHeight + 2
      ) {
        continue;
      }

      if (
        event.deltaY > 0 &&
        node.scrollTop + node.clientHeight <
          node.scrollHeight - 2
      ) {
        return true;
      }

      if (
        event.deltaY < 0 &&
        node.scrollTop > 2
      ) {
        return true;
      }
    }

    return false;
  }

  // 6. Theo doi noi dung iframe

  function attach() {
    const win = frame.contentWindow;
    const doc = frame.contentDocument;

    if (
      !win ||
      !doc ||
      !doc.body ||
      win === childWindow
    ) {
      return;
    }

    childWindow = win;

    observer?.disconnect();
    resizeObserver?.disconnect();

    observer = new MutationObserver(
      update
    );

    observer.observe(doc.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true
    });

    const main =
      doc.querySelector("main.wrap") ||
      doc.querySelector(".wrap");

    if (
      main &&
      typeof ResizeObserver !== "undefined"
    ) {
      resizeObserver = new ResizeObserver(
        update
      );

      resizeObserver.observe(main);
    }

    // Lan chuot tren iframe van cuon duoc
    // tab Connector ben ngoai.

    win.addEventListener(
      "wheel",
      event => {
        if (
          panel.hidden ||
          event.ctrlKey ||
          canChildScroll(event, win, doc)
        ) {
          return;
        }

        const factor =
          event.deltaMode === 1
            ? 16
            : event.deltaMode === 2
              ? panel.clientHeight
              : 1;

        panel.scrollTop +=
          event.deltaY * factor;
      },
      { passive: true }
    );

    update();
  }

  // 7. Su kien

  frame.addEventListener(
    "load",
    attach
  );

  panel.addEventListener(
    "scroll",
    viewport,
    { passive: true }
  );

  window.addEventListener(
    "resize",
    update,
    { passive: true }
  );

  window.addEventListener(
    "scroll",
    update,
    { passive: true }
  );

  document.getElementById(
    "mConnections"
  )?.addEventListener(
    "click",
    () => {
      update();
      setTimeout(update, 120);
    }
  );

  new MutationObserver(update).observe(
    panel,
    {
      attributes: true,
      attributeFilter: ["hidden"]
    }
  );

  if (
    frame.contentDocument?.readyState ===
    "complete"
  ) {
    attach();
  }

  update();
})();
