
/*
 * ARK AI - Connector Tabs V5
 * Toast dong bo Admin / Index.
 *
 * Giu nguyen:
 * - Tab Ket noi ung dung
 * - Iframe Admin / Index
 * - Tu dong dieu chinh chieu cao
 * - AI ho tro chuyen sang Chat
 * - Thong bao tu Connector V4/V5
 */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const frames = () => [
    $("arkConnectionsFrame"),
    $("arkIndexConnectionsFrame")
  ].filter(Boolean);

  const panel = $("arkIndexConnectionsPanel");
  const shell = $("shell");
  const connBtn = $("mConnections");

  let onConnections = false;

  // ===================================================
  // TOAST CSS - GIONG ADMIN
  // ===================================================

  const styleId = "arkUnifiedToastCSS";

  if (!$(styleId)) {
    const style = document.createElement("style");

    style.id = styleId;

    style.textContent = `
      @keyframes arkUTIn {
        from {
          opacity: 0;
          transform: translateY(18px) scale(.9);
        }
        to {
          opacity: 1;
          transform: none;
        }
      }

      @keyframes arkUTOut {
        to {
          opacity: 0;
          transform: translateY(14px) scale(.94);
        }
      }

      @keyframes arkUTShake {
        0%, 100% { translate: 0; }
        20% { translate: -6px; }
        40% { translate: 5px; }
        60% { translate: -3px; }
        80% { translate: 2px; }
      }

      @keyframes arkUTPop {
        from {
          transform: scale(.25) rotate(-70deg);
          opacity: 0;
        }
        to {
          transform: none;
          opacity: 1;
        }
      }

      #arkHostToasts {
        position: fixed;
        bottom: max(16px, env(safe-area-inset-bottom));
        right: 16px;
        z-index: 2147483640;
        width: min(390px, calc(100vw - 32px));
        display: flex;
        flex-direction: column;
        gap: 10px;
        pointer-events: none;
      }

      #arkHostToasts > .ark-ut {
        --c1: #3b82f6;
        --c2: #06b6d4;
        --c3: #8b5cf6;
        --ang: 0deg;

        pointer-events: auto;
        box-sizing: border-box;
        position: relative;
        width: 100%;
        min-width: 0;

        display: grid;
        overflow: hidden;

        grid-template-columns:
          26px minmax(0,1fr) auto 20px;

        grid-template-areas:
          "ti tk tt tx"
          "ti tm tm tm";

        column-gap: 12px;
        row-gap: 4px;
        align-items: start;

        padding: 13px 10px 17px 14px;

        border: 2px solid transparent;
        border-radius: 16px;

        color: var(--ink, #f4f1f1);

        font:
          14px/1.45 "Be Vietnam Pro",
          system-ui, sans-serif;

        background:
          linear-gradient(
            var(--surface, #18181b),
            var(--surface, #18181b)
          ) padding-box,
          conic-gradient(
            from var(--ang),
            var(--c1),
            var(--c2),
            var(--c3),
            var(--c1)
          ) border-box;

        box-shadow:
          0 14px 40px #0007,
          0 0 25px
            color-mix(
              in srgb,
              var(--c1) 32%,
              transparent
            );

        animation:
          arkUTIn .43s
          cubic-bezier(.2,.9,.3,1.25) both;
      }

      #arkHostToasts > .ark-ut.ok {
        --c1: #22c55e;
        --c2: #2dd4bf;
        --c3: #a3e635;
      }

      #arkHostToasts > .ark-ut.save {
        --c1: #10b981;
        --c2: #a3e635;
        --c3: #14b8a6;
      }

      #arkHostToasts > .ark-ut.err {
        --c1: #ff3b30;
        --c2: #ff9f1c;
        --c3: #e11d2e;

        animation:
          arkUTIn .43s ease both,
          arkUTShake .45s .1s both;
      }

      #arkHostToasts > .ark-ut.warn {
        --c1: #f59e0b;
        --c2: #fbbf24;
        --c3: #ef4444;
      }

      #arkHostToasts > .ark-ut.auth {
        --c1: #8b5cf6;
        --c2: #06b6d4;
        --c3: #ec4899;
      }

      #arkHostToasts > .ark-ut.run {
        --c1: #3b82f6;
        --c2: #06b6d4;
        --c3: #8b5cf6;
      }

      #arkHostToasts > .ark-ut.out {
        animation:
          arkUTOut .27s ease-in forwards;
      }

      #arkHostToasts .ark-ti {
        grid-area: ti;
        width: 26px;
        height: 26px;
        display: grid;
        place-items: center;
        margin-top: 1px;
      }

      #arkHostToasts .ark-ti svg {
        width: 26px;
        height: 26px;
        animation: arkUTPop .4s ease both;
      }

      #arkHostToasts .ark-ti .ark-spinner {
        display: block;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        box-sizing: border-box;
        border: 3px solid
          color-mix(
            in srgb,
            var(--c1) 28%,
            transparent
          );
        border-top-color: var(--c1);
      }

      #arkHostToasts .ark-tk {
        grid-area: tk;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: .08em;
        text-transform: uppercase;
        color: var(--c1);
        align-self: center;
      }

      #arkHostToasts .ark-tt {
        grid-area: tt;
        font: 12px/1.4 ui-monospace, monospace;
        color: var(--muted, #a3999a);
        align-self: center;
        white-space: nowrap;
      }

      #arkHostToasts .ark-tm {
        grid-area: tm;
        min-width: 0;
        max-height: 10em;
        overflow: auto;
        overflow-wrap: anywhere;
        color: var(--ink, #f4f1f1);
        font-size: 14px;
      }

      #arkHostToasts .ark-tx {
        grid-area: tx;
        align-self: center;
        all: unset;
        cursor: pointer;
        color: var(--muted, #a3999a);
        font-size: 20px;
        line-height: 1;
        text-align: center;
        border-radius: 7px;
      }

      #arkHostToasts .ark-tx:hover {
        color: var(--ink, #f4f1f1);
        background: var(--raise, #232327);
      }

      #arkHostToasts .ark-tx:focus-visible {
        outline: 2px solid
          var(--accent, #e11d2e);
      }

      #arkHostToasts .ark-tbar {
        position: absolute;
        left: 0;
        bottom: 0;
        width: 100%;
        height: 4px;
        transform-origin: left;

        background:
          linear-gradient(
            90deg,
            var(--c1),
            var(--c2),
            var(--c3)
          );
      }

      @media (prefers-reduced-motion: reduce) {
        #arkHostToasts > .ark-ut {
          animation: none;
        }

        #arkHostToasts > .ark-ut.out {
          animation:
            arkUTOut .15s ease forwards;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // ===================================================
  // TOAST CONTAINER
  // ===================================================

  let host = $("arkHostToasts");

  if (!host) {
    host = document.createElement("div");
    host.id = "arkHostToasts";

    host.setAttribute(
      "aria-live",
      "polite"
    );

    document.body.appendChild(host);
  }

  const notifications = new Map();

  const labels = {
    ok: "Hoàn tất",
    save: "Đã lưu",
    err: "Có lỗi",
    warn: "Lưu ý",
    info: "Thông báo",
    auth: "Tài khoản",
    run: "Đang xử lý"
  };

  const icons = {
    ok: `
      <circle cx="12" cy="12" r="10" opacity=".35"/>
      <path d="M7 12.5l3.2 3.2L17 9"/>
    `,

    err: `
      <circle cx="12" cy="12" r="10" opacity=".35"/>
      <path d="M12 7v6.5M12 16.8v.1"/>
    `,

    warn: `
      <path d="M12 3.5 22 20.5H2z" opacity=".5"/>
      <path d="M12 10v4.5M12 17.6v.1"/>
    `,

    info: `
      <circle cx="12" cy="12" r="10" opacity=".35"/>
      <path d="M12 11v6M12 7.4v.1"/>
    `
  };

  function glyph(type) {
    if (type === "run") {
      return '<span class="ark-spinner"></span>';
    }

    const key =
      type === "save" ? "ok" :
      type === "auth" ? "info" : type;

    return `
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="var(--c1)"
        stroke-width="2.8"
        stroke-linecap="round"
        stroke-linejoin="round">
        ${icons[key] || icons.info}
      </svg>
    `;
  }

  // ===================================================
  // DONG THONG BAO
  // ===================================================

  function dismiss(id) {
    const entry = notifications.get(id);

    if (!entry) return;

    clearTimeout(entry.timer);
    notifications.delete(id);

    entry.el.classList.add("out");

    setTimeout(() => {
      entry.el.remove();
    }, 300);
  }

  // ===================================================
  // HIEN THONG BAO
  // ===================================================

  function toast(
    message,
    rawType = "info",
    rawDuration = 4600,
    rawId
  ) {
    const type =
      Object.hasOwn(labels, rawType)
        ? rawType
        : "info";

    const id =
      typeof rawId === "string" &&
      rawId.length <= 100
        ? rawId
        : crypto.randomUUID();

    if (notifications.has(id)) {
      dismiss(id);
    }

    const duration =
      Number.isFinite(Number(rawDuration))
        ? Math.max(
            0,
            Math.min(30000, Number(rawDuration))
          )
        : 4600;

    const el = document.createElement("div");

    el.className = "ark-ut " + type;

    el.setAttribute(
      "role",
      type === "err" ? "alert" : "status"
    );

    const icon = document.createElement("span");
    icon.className = "ark-ti";

    // SVG cố định, không chứa dữ liệu từ User.
    icon.innerHTML = glyph(type);

    const title = document.createElement("div");
    title.className = "ark-tk";
    title.textContent = labels[type];

    const clock = document.createElement("span");
    clock.className = "ark-tt";

    const close = document.createElement("button");
    close.type = "button";
    close.className = "ark-tx";

    close.setAttribute(
      "aria-label",
      "Đóng thông báo"
    );

    close.textContent = "×";

    const body = document.createElement("div");
    body.className = "ark-tm";

    body.textContent =
      String(message ?? "").slice(0, 1200);

    const bar = document.createElement("i");
    bar.className = "ark-tbar";

    el.append(
      icon,
      title,
      clock,
      close,
      body,
      bar
    );

    const entry = {
      el,
      icon,
      clock,
      bar,
      type,
      duration,
      started: performance.now(),
      pausedAt: 0,
      timer: null
    };

    notifications.set(id, entry);
    host.appendChild(el);

    close.addEventListener(
      "click",
      () => dismiss(id)
    );

    if (duration > 0) {
      entry.timer = setTimeout(
        () => dismiss(id),
        duration
      );
    }

    // Di chuột vào thông báo để tạm dừng.
    if (duration > 0) {
      el.addEventListener("mouseenter", () => {
        if (
          !notifications.has(id) ||
          entry.pausedAt
        ) return;

        entry.pausedAt = performance.now();
        clearTimeout(entry.timer);
      });

      el.addEventListener("mouseleave", () => {
        if (
          !notifications.has(id) ||
          !entry.pausedAt
        ) return;

        entry.started +=
          performance.now() - entry.pausedAt;

        entry.pausedAt = 0;

        const left = Math.max(
          0,
          duration -
          (performance.now() - entry.started)
        );

        entry.timer = setTimeout(
          () => dismiss(id),
          left
        );
      });
    }

    // Giới hạn tối đa 5 thông báo.
    while (notifications.size > 5) {
      const oldest =
        notifications.keys().next().value;

      dismiss(oldest);
    }

    startAnimation();

    return id;
  }

  // ===================================================
  // HIEU UNG TOAST
  // ===================================================

  let frameRunning = false;

  function startAnimation() {
    if (frameRunning) return;

    frameRunning = true;
    requestAnimationFrame(animate);
  }

  function animate(now) {
    for (const item of notifications.values()) {
      const elapsed =
        (item.pausedAt || now) - item.started;

      // Viền gradient chuyển động.
      const speed =
        item.type === "err" ? 1400 : 2600;

      const angle =
        ((now / speed) % 1) * 360;

      item.el.style.setProperty(
        "--ang",
        angle.toFixed(1) + "deg"
      );

      if (item.duration > 0) {
        // Thanh thời gian đếm ngược.
        const progress = Math.max(
          0,
          1 - elapsed / item.duration
        );

        item.bar.style.transform =
          "scaleX(" +
          progress.toFixed(3) +
          ")";
      } else {
        // Thông báo xử lý: đồng hồ + spinner.
        const minutes =
          Math.floor(elapsed / 60000);

        const seconds =
          Math.floor(elapsed / 1000) % 60;

        item.clock.textContent =
          String(minutes).padStart(2, "0") +
          ":" +
          String(seconds).padStart(2, "0");

        item.bar.style.transform =
          "scaleX(" +
          (0.75 + 0.2 * Math.cos(now / 850))
            .toFixed(3) +
          ")";

        const spinner =
          item.icon.querySelector(
            ".ark-spinner"
          );

        if (spinner) {
          spinner.style.transform =
            "rotate(" +
            (((now / 800) % 1) * 360)
              .toFixed(1) +
            "deg)";
        }
      }
    }

    if (notifications.size) {
      requestAnimationFrame(animate);
    } else {
      frameRunning = false;
    }
  }

  // ===================================================
  // CONNECTION TAB / IFRAME
  // ===================================================

  function viewport(frame) {
    if (
      !frame?.contentWindow ||
      !frame.getAttribute("src")
    ) return;

    const rect = frame.getBoundingClientRect();

    const top = Math.max(
      12,
      -rect.top + 18
    );

    frame.contentWindow.postMessage(
      {
        type: "ARK_CONNECTION_VIEWPORT",
        top
      },
      location.origin
    );
  }

  function syncViewport() {
    for (const frame of frames()) {
      viewport(frame);
    }
  }

  function launchFrame(frame) {
    if (!frame) return;

    if (!frame.getAttribute("src")) {
      frame.src =
        frame.dataset.src ||
        "/connections.html?embed=index";
    }

    viewport(frame);
  }

  function selectConnections() {
    if (!panel || !shell) return;

    onConnections = true;
    document.documentElement.classList.add("ark-connections-active");

    panel.hidden = false;
    shell.hidden = true;

    if (connBtn) {
      connBtn.classList.add("active");

      connBtn.setAttribute(
        "aria-selected",
        "true"
      );
    }

    [
      "mChat",
      "mImage",
      "mVideo",
      "mCode",
      "mFilm"
    ].forEach(id => {
      $(id)?.classList.remove("active");
    });

    if ($("modeLabel")) {
      $("modeLabel").textContent =
        "Kết nối ứng dụng";
    }

    document.querySelector("header.top")
      ?.classList.remove("menu-open");

    launchFrame(
      $("arkIndexConnectionsFrame")
    );

    requestAnimationFrame(() => {
      syncViewport();

      window.scrollTo({
        top: 0,
        behavior: "instant"
      });
    });
    // ARK_CONNECTION_NAV_SILENT_V3: chuyển tab không tạo thông báo.

  }

  function exitConnections() {
    if (!onConnections) return;

    onConnections = false;
    document.documentElement.classList.remove("ark-connections-active");

    if (panel) panel.hidden = true;
    if (shell) shell.hidden = false;

    if (connBtn) {
      connBtn.classList.remove("active");

      connBtn.setAttribute(
        "aria-selected",
        "false"
      );
    }

    const mode =
      document.documentElement.dataset.mode ||
      "chat";

    const names = {
      chat: "Chat",
      image: "Ảnh",
      video: "Video",
      code: "Code",
      film: "Phim"
    };

    if ($("modeLabel")) {
      $("modeLabel").textContent =
        names[mode] || "Chat";
    }
  }

  if (connBtn) {
    connBtn.addEventListener(
      "click",
      selectConnections
    );

    [
      "mChat",
      "mImage",
      "mVideo",
      "mCode",
      "mFilm"
    ].forEach(id => {
      $(id)?.addEventListener(
        "click",
        exitConnections
      );
    });

    new MutationObserver(() => {
      if (onConnections) {
        exitConnections();
      }
    }).observe(
      document.documentElement,
      {
        attributes: true,
        attributeFilter: ["data-mode"]
      }
    );
  }

  for (const frame of frames()) {
    frame.addEventListener("load", () => {
      viewport(frame);
      setTimeout(syncViewport, 250);
    });
  }

  window.addEventListener(
    "scroll",
    syncViewport,
    { passive: true }
  );

  window.addEventListener(
    "resize",
    syncViewport,
    { passive: true }
  );

  // ===================================================
  // NHAN TOAST TU CONNECTIONS.HTML
  // ===================================================

  window.addEventListener("message", event => {
    if (event.origin !== location.origin) {
      return;
    }

    const frame = frames().find(
      f => f.contentWindow === event.source
    );

    if (
      !frame ||
      !event.data ||
      typeof event.data !== "object"
    ) return;

    const data = event.data;

    // Tự chỉnh chiều cao iframe.
    if (data.type === "ARK_CONNECTION_HEIGHT") {

      const height = Number(data.height);

      if (
        Number.isFinite(height) &&
        height >= 100 &&
        height <= 100000
      ) {
        const value =
          Math.ceil(height + 8) + "px";

        if (frame.style.height !== value) {
          frame.style.height = value;
        }

        viewport(frame);
      }
    }

    // Hiển thị toast từ Connector.
    else if (
      data.type === "ARK_CONNECTION_TOAST"
    ) {
      toast(
        data.message,
        data.level,
        data.duration,
        data.id
      );
    }

    // Đóng toast xử lý đã hoàn thành.
    else if (
      data.type === "ARK_CONNECTION_TOAST_CLOSE"
    ) {
      dismiss(data.id);
    }

    // Chuyển yêu cầu AI hỗ trợ sang Chat.
    else if (
      data.type === "ARK_CONNECTION_CHAT_ASSIST"
    ) {
      if (
        connBtn &&
        $("mChat") &&
        $("prompt")
      ) {
        $("mChat").click();

        $("prompt").value =
          String(data.prompt || "").slice(0, 5000);

        $("prompt").focus();

        toast(
          "Đã đưa yêu cầu vào Chat. Kiểm tra rồi bấm Gửi.",
          "ok"
        );
      } else {
        toast(
          "Mở tab Chat ở trang chính để dùng hướng dẫn AI.",
          "info"
        );
      }
    }
  });

  window.ARKOpenConnections =
    selectConnections;
})();
