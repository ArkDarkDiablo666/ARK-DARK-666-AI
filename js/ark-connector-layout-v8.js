
// ARK_CONNECTOR_LAYOUT_V8

(() => {
  "use strict";

  for (const [panelId, frameId, variable] of [
    [
      "arkIndexConnectionsPanel",
      "arkIndexConnectionsFrame",
      "--ark-real-height"
    ],
    [
      "v-connections",
      "arkConnectionsFrame",
      "--ark-admin-real-height"
    ]
  ]) {
    const panel = document.getElementById(panelId);
    const frame = document.getElementById(frameId);

    if (!panel || !frame) continue;

    let watched = null;
    let ro = null;
    let mo = null;
    let scheduled = false;

    const active = () => !panel.hidden;

    function measure() {
      if (!active()) return;

      let doc;

      try {
        doc = frame.contentDocument;
      } catch {
        return;
      }

      if (!doc?.body) return;

      const root =
        doc.querySelector("main.wrap") ||
        doc.querySelector("main") ||
        doc.body;

      let bottom = root.getBoundingClientRect().bottom;

      const dialog = doc.querySelector("dialog[open]");

      if (dialog) {
        bottom = Math.max(
          bottom,
          dialog.getBoundingClientRect().bottom + 16
        );
      }

      const height = Math.max(
        120,
        Math.min(100000, Math.ceil(bottom + 14))
      );

      const old = parseFloat(
        frame.style.getPropertyValue(variable)
      );

      if (
        !Number.isFinite(old) ||
        Math.abs(old - height) > 2
      ) {
        frame.style.setProperty(
          variable,
          height + "px"
        );
      }

      frame.contentWindow?.postMessage(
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

    function schedule() {
      if (scheduled) return;

      scheduled = true;

      requestAnimationFrame(() => {
        scheduled = false;
        measure();
      });
    }

    function scrollableInside(target, delta, view, doc) {
      if (doc.querySelector("dialog[open]")) {
        return true;
      }

      let el = target?.nodeType === 1
        ? target
        : target?.parentElement;

      while (el && el !== doc.body) {
        const css = view.getComputedStyle(el);

        if (
          /(auto|scroll)/.test(css.overflowY) &&
          el.scrollHeight > el.clientHeight + 2
        ) {
          if (
            delta > 0 &&
            el.scrollTop + el.clientHeight <
              el.scrollHeight - 2
          ) {
            return true;
          }

          if (
            delta < 0 &&
            el.scrollTop > 2
          ) {
            return true;
          }
        }

        el = el.parentElement;
      }

      return false;
    }

    function attach() {
      let doc, view;

      try {
        doc = frame.contentDocument;
        view = frame.contentWindow;
      } catch {
        return;
      }

      if (
        !doc?.body ||
        !view ||
        view === watched
      ) {
        return;
      }

      watched = view;

      ro?.disconnect();
      mo?.disconnect();

      ro = new ResizeObserver(schedule);

      ro.observe(
        doc.querySelector("main.wrap") || doc.body
      );

      mo = new MutationObserver(schedule);

      mo.observe(doc.body, {
        childList: true,
        subtree: true,
        characterData: true
      });

      doc.addEventListener(
        "wheel",
        event => {
          if (
            !active() ||
            event.ctrlKey ||
            scrollableInside(
              event.target,
              event.deltaY,
              view,
              doc
            )
          ) {
            return;
          }

          event.preventDefault();

          const factor =
            event.deltaMode === 1
              ? 16
              : event.deltaMode === 2
                ? innerHeight
                : 1;

          window.scrollBy(
            0,
            event.deltaY * factor
          );
        },
        { passive: false }
      );

      schedule();
    }

    frame.addEventListener("load", attach);

    panel.addEventListener(
      "scroll",
      schedule,
      { passive: true }
    );

    window.addEventListener(
      "resize",
      schedule,
      { passive: true }
    );

    window.addEventListener(
      "scroll",
      schedule,
      { passive: true }
    );

    new MutationObserver(schedule).observe(
      panel,
      {
        attributes: true,
        attributeFilter: ["hidden"]
      }
    );

    if (
      frame.contentDocument?.readyState === "complete"
    ) {
      attach();
    }

    schedule();
  }
})();
