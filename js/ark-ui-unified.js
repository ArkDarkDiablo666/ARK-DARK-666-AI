
/*
 * ARK UI UNIFIED V7
 *
 * Khong thay doi API, OAuth hay Agent.
 * Giu nguyen event handler cua toast cu.
 */

(() => {
  "use strict";

  if (window.__arkUiUnifiedV7) {
    return;
  }

  window.__arkUiUnifiedV7 = true;

  const paths = {
    ok:
      '<circle cx="12" cy="12" r="10" opacity=".35"/>' +
      '<path d="m7 12.5 3.2 3.2L17 9"/>',

    err:
      '<circle cx="12" cy="12" r="10" opacity=".35"/>' +
      '<path d="M12 7v6.5M12 17v.1"/>',

    warn:
      '<path d="M12 3.5 22 20.5H2Z" opacity=".5"/>' +
      '<path d="M12 10v4.5M12 17v.1"/>',

    info:
      '<circle cx="12" cy="12" r="10" opacity=".35"/>' +
      '<path d="M12 10v7M12 7v.1"/>'
  };

  const spinner =
    '<span class="sp" ' +
    'style="display:block;width:20px;height:20px;' +
    'border:3px solid var(--c1);' +
    'border-right-color:transparent;' +
    'border-radius:50%"></span>';

  function kindOf(el) {
    if (el.classList.contains("err")) {
      return "err";
    }

    if (
      el.classList.contains("warn") ||
      el.classList.contains("ask")
    ) {
      return "warn";
    }

    if (el.classList.contains("run")) {
      return "run";
    }

    if (
      el.classList.contains("ok") ||
      el.classList.contains("save")
    ) {
      return "ok";
    }

    return "info";
  }

  function icon(type) {
    if (type === "run") {
      return spinner;
    }

    return (
      '<svg viewBox="0 0 24 24" ' +
      'fill="none" stroke="var(--c1)" ' +
      'stroke-width="2.8" ' +
      'stroke-linecap="round" ' +
      'stroke-linejoin="round">' +
      paths[type] +
      "</svg>"
    );
  }

  // Chuan hoa toast cu ma khong xoa event.
  function normalize(el) {
    if (
      el.dataset.arkUiNormalized === "7"
    ) {
      return;
    }

    el.dataset.arkUiNormalized = "7";

    const title =
      el.querySelector(":scope > strong") ||
      el.querySelector(":scope > .tk") ||
      el.querySelector(":scope > .ark-tk");

    const message =
      el.querySelector(":scope > p") ||
      el.querySelector(":scope > .tm") ||
      el.querySelector(":scope > .ark-tm");

    const close =
      el.querySelector(":scope > button") ||
      el.querySelector(":scope > .tx") ||
      el.querySelector(":scope > .ark-tx");

    const bar =
      el.querySelector(":scope > .progress") ||
      el.querySelector(":scope > .tbar") ||
      el.querySelector(":scope > .ark-tbar");

    // Toast Admin / Index da co icon va timer.
    if (
      el.querySelector(
        ".ti,.ark-ti,.toast-icon"
      )
    ) {
      return;
    }

    // Toast cu cua Connector:
    // <strong>, <p>, <button>, .progress.
    if (!title || !message) {
      return;
    }

    const ti = document.createElement("span");

    ti.className = "ti";

    // Chi su dung SVG co dinh do ARK quy dinh.
    ti.innerHTML = icon(kindOf(el));

    el.insertBefore(
      ti,
      el.firstChild
    );

    title.classList.add("tk");
    message.classList.add("tm");

    if (close) {
      close.classList.add("tx");
    }

    if (bar) {
      bar.classList.add("tbar");
    }

    if (
      !el.querySelector(".tt,.ark-tt")
    ) {
      const tt =
        document.createElement("span");

      tt.className = "tt";

      if (close) {
        el.insertBefore(tt, close);
      } else {
        el.appendChild(tt);
      }
    }
  }

  const toastSelector =
    "#toasts > .toast, " +
    "#arkHostToasts > .toast, " +
    "#arkHostToasts > .ark-ut, " +
    "#arkHostToasts > .ark-host-toast";

  let nativeHost = null;

  const resizeObserver =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(stackHosts)
      : null;

  // Neu Index/Admin co hai toast host,
  // khong cho chung de len nhau.
  function stackHosts() {
    const indexHost =
      document.getElementById("toasts");

    const connectorHost =
      document.getElementById(
        "arkHostToasts"
      );

    if (
      !indexHost ||
      !connectorHost ||
      indexHost === connectorHost
    ) {
      return;
    }

    const height = indexHost.children.length
      ? Math.ceil(
          indexHost.getBoundingClientRect().height
        ) + 10
      : 0;

    connectorHost.style.bottom =
      "calc(max(16px, " +
      "env(safe-area-inset-bottom)) + " +
      height +
      "px)";
  }

  function scan() {
    document.querySelectorAll(
      toastSelector
    ).forEach(normalize);

    const current =
      document.getElementById("toasts");

    if (
      current &&
      current !== nativeHost
    ) {
      if (nativeHost) {
        resizeObserver?.unobserve(
          nativeHost
        );
      }

      nativeHost = current;

      resizeObserver?.observe(
        current
      );
    }

    stackHosts();
    scheduleSpin();
  }

  let queued = false;

  const observer = new MutationObserver(
    (records) => {
      const relevant=records.some(record=>record.target.closest?.('#toasts,#arkHostToasts')||[...record.addedNodes,...record.removedNodes].some(n=>n.nodeType===1&&(n.matches?.('#toasts,#arkHostToasts')||n.querySelector?.('#toasts,#arkHostToasts'))));
      if(!relevant)return;
      if (queued) {
        return;
      }

      queued = true;

      queueMicrotask(() => {
        queued = false;
        scan();
      });
    }
  );

  observer.observe(
    document.body,
    {
      childList: true,
      subtree: true
    }
  );

  // Hieu ung vien gradient cho toast cu.
  // Toast moi da co animation rieng.
  let lastTick = 0, frame=0;
  function scheduleSpin(){if(!frame&&!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&document.querySelector(toastSelector))frame=requestAnimationFrame(spin);}
  function spin(now) {frame=0;if(document.hidden||!document.querySelector(toastSelector))return;
    if (now - lastTick > 40) {
      lastTick = now;

      const list =
        document.querySelectorAll(
          "#toasts > .toast" +
          "[data-ark-ui-normalized='7'], " +
          "#arkHostToasts > .ark-host-toast" +
          "[data-ark-ui-normalized='7']"
        );

      for (const el of list) {
        if (
          el._bar || !el.querySelector(".ti")
        ) {
          continue;
        }

        const speed =
          el.classList.contains("err")
            ? 1400
            : 2600;

        const angle =
          ((now / speed) % 1) * 360;

        el.style.setProperty(
          "--ang",
          angle.toFixed(1) + "deg"
        );

        const sp =
          el.querySelector(".ti .sp");

        if (sp) {
          sp.style.transform =
            "rotate(" +
            (((now / 800) % 1) * 360)
              .toFixed(1) +
            "deg)";
        }
      }
    }

    scheduleSpin();
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&frame){cancelAnimationFrame(frame);frame=0;}else scheduleSpin();});
  scan();
})();
