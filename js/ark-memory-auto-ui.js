
(() => {
  "use strict";

  const processed = new WeakSet();
  let scheduled = false;

  const svg = paths =>
    `<svg viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round"
      aria-hidden="true">${paths}</svg>`;

  const icons = {
    database: svg(
      '<ellipse cx="12" cy="5" rx="9" ry="3"/>' +
      '<path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/>' +
      '<path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>'
    ),
    success: svg(
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="m8 12 3 3 5-6"/>'
    ),
    error: svg(
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M12 7v6M12 17h.01"/>'
    ),
    warning: svg(
      '<path d="m12 3 10 18H2L12 3Z"/>' +
      '<path d="M12 9v4M12 17h.01"/>'
    ),
    info: svg(
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M12 11v5M12 8h.01"/>'
    )
  };

  function textOf(el) {
    return (el?.textContent || "").replace(/\s+/g, " ").trim();
  }

  function toast(message, type = "info") {
    if (!message) return;

    let rail = document.getElementById("arkMemoryAutoToasts");
    if (!rail) {
      rail = document.createElement("div");
      rail.id = "arkMemoryAutoToasts";
      rail.setAttribute("aria-label", "Thông báo Bộ nhớ ARK AI");
      document.body.appendChild(rail);
    }

    const card = document.createElement("div");
    card.className = "ark-memory-auto-toast " + type;
    card.setAttribute("role", type === "error" ? "alert" : "status");

    const icon = document.createElement("span");
    icon.className = "toast-icon";
    icon.innerHTML = icons[type] || icons.info;

    const content = document.createElement("div");
    content.className = "toast-content";

    const title = document.createElement("strong");
    title.textContent = ({
      success: "Thành công",
      error: "Có lỗi",
      warning: "Cảnh báo",
      info: "Thông báo"
    })[type];

    const body = document.createElement("p");
    body.textContent = message;

    const close = document.createElement("button");
    close.type = "button";
    close.className = "toast-close";
    close.textContent = "×";
    close.setAttribute("aria-label", "Đóng thông báo");

    const progress = document.createElement("div");
    progress.className = "toast-progress";

    content.append(title, body);
    card.append(icon, content, close, progress);
    rail.appendChild(card);

    while (rail.children.length > 5) {
      rail.firstElementChild.remove();
    }

    const duration = type === "error" ? 8000 : 6000;
    card.style.setProperty("--duration", duration + "ms");

    let remaining = duration;
    let started = performance.now();
    let timeout;

    function dismiss() {
      clearTimeout(timeout);
      card.remove();
    }

    function resume() {
      started = performance.now();
      timeout = setTimeout(dismiss, remaining);
    }

    close.addEventListener("click", dismiss);

    card.addEventListener("mouseenter", () => {
      clearTimeout(timeout);
      remaining = Math.max(
        0, remaining - (performance.now() - started)
      );
    });

    card.addEventListener("mouseleave", resume);

    resume();
  }

  function replaceBrain(root) {
    const walker = document.createTreeWalker(
      root, NodeFilter.SHOW_TEXT
    );
    const nodes = [];

    while (walker.nextNode()) {
      if (walker.currentNode.nodeValue.includes("🧠")) {
        nodes.push(walker.currentNode);
      }
    }

    for (const node of nodes) {
      const parts = node.nodeValue.split("🧠");
      const fragment = document.createDocumentFragment();

      parts.forEach((part, i) => {
        if (i > 0) {
          const icon = document.createElement("span");
          icon.className = "ark-memory-database-icon";
          icon.innerHTML = icons.database;
          fragment.appendChild(icon);
        }
        if (part) {
          fragment.appendChild(document.createTextNode(part));
        }
      });

      node.replaceWith(fragment);
    }
  }

  function isCloseButton(button) {
    const txt = textOf(button).toLowerCase();
    const label = (
      button.getAttribute("aria-label") ||
      button.title || ""
    ).toLowerCase();

    return ["×", "✕", "✖", "x"].includes(txt) ||
      /^(đóng thông báo|close notification|dismiss)$/.test(label);
  }

  function detectType(message) {
    if (/lỗi:\s*[1-9]|thất bại một phần/i.test(message)) {
      return "warning";
    }
    if (/không thể|thất bại|bị lỗi|error/i.test(message)) {
      return "error";
    }
    if (/cảnh báo|chưa hoàn tất/i.test(message)) {
      return "warning";
    }
    if (/thành công|đã lưu|đã ghi nhớ|hoàn tất/i.test(message)) {
      return "success";
    }
    return "info";
  }

  function syncNotices(root) {
    const buttons = root.querySelectorAll(
      'button,[role="button"]'
    );

    for (const button of buttons) {
      if (!isCloseButton(button)) continue;

      let box = button.parentElement;

      for (let depth = 0; box && box !== root && depth < 3;
           depth++, box = box.parentElement) {

        if (processed.has(box)) break;

        if (box.querySelector(
          "input,textarea,select,h1,h2,h3,h4"
        )) break;

        if (box.querySelectorAll(
          'button,[role="button"]'
        ).length !== 1) continue;

        const message = textOf(box)
          .replace(/[×✕✖]\s*$/, "").trim();

        if (message.length < 10 || message.length > 300) {
          continue;
        }

        if (!/không thể|lỗi|thất bại|cảnh báo|đã chuyển|thành công|đã lưu|hoàn tất|đồng bộ|đã ghi nhớ/i.test(message)) {
          continue;
        }

        processed.add(box);
        box.classList.add("ark-memory-source-hidden");
        toast(message, detectType(message));
        break;
      }
    }
  }

  function sync() {
    scheduled = false;

    // Nút mở bảng Bộ nhớ được tạo động.
    for (const el of document.querySelectorAll(
      "button,a,[role='button']"
    )) {
      if (
        el.textContent.includes("🧠") &&
        /bộ nhớ|memory|ghi nhớ/i.test(textOf(el))
      ) {
        replaceBrain(el);
      }
    }

    for (const heading of document.querySelectorAll(
      "h1,h2,h3,h4,[role='heading']"
    )) {
      if (textOf(heading) !== "Bộ nhớ ARK AI") continue;

      let root = heading.parentElement;

      for (let i = 0; root && i < 7; i++) {
        if (
          root.querySelectorAll("button").length >= 4 &&
          root.querySelector("textarea,input")
        ) break;
        root = root.parentElement;
      }

      if (!root || root === document.body) continue;

      root.classList.add("ark-memory-auto");

      for (const button of root.querySelectorAll("button")) {
        const name = textOf(button).toLowerCase();

        if (name === "tìm kiếm" || name === "ghi nhớ") {
          button.classList.add("ark-memory-main-action");
        }

        if (/^(xóa|xoá) tất cả/.test(name)) {
          button.classList.add("ark-memory-danger");
        }
      }

      syncNotices(root);
    }
  }

  function scheduleSync() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(sync);
  }

  function start() {
    scheduleSync();
    new MutationObserver(scheduleSync).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, {
      once: true
    });
  } else {
    start();
  }
})();
