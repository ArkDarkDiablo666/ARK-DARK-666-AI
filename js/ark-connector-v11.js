
// ARK CONNECTOR V11
// Single controller. No fake API adapters.

(() => {
  "use strict";

  if (window.__arkConnectorV11) return;
  window.__arkConnectorV11 = true;

  const $ = id => document.getElementById(id);

  const embedded = new URLSearchParams(
    location.search
  ).get("embed");

  if (["admin", "index"].includes(embedded)) {
    document.documentElement.classList.add(
      "ark-conn-embedded"
    );
  }

  // ===========================================
  // TOAST
  // ===========================================

  const toast = (message, type = "info") => {
    if (
      typeof window.ARKConnNotify === "function"
    ) {
      return window.ARKConnNotify(message, type);
    }

    if (
      typeof window.ARKConnToast === "function"
    ) {
      return window.ARKConnToast(message, type);
    }

    const host = $("toasts");
    if (!host) return;

    const el = document.createElement("div");
    el.className = "toast " + type;

    const title = document.createElement("strong");
    title.textContent =
      type === "err" ? "Có lỗi" : "Thông báo";

    const body = document.createElement("p");
    body.textContent = message;

    el.append(title, body);
    host.prepend(el);

    setTimeout(() => el.remove(), 4500);
  };

  // ===========================================
  // PARENT: DO CHIEU CAO IFRAME
  // ===========================================

  function heightBridge() {
    const targets = [
      [
        "arkIndexConnectionsPanel",
        "arkIndexConnectionsFrame"
      ],
      [
        "v-connections",
        "arkConnectionsFrame"
      ]
    ];

    for (const [panelId, frameId] of targets) {
      const panel = $(panelId);
      const frame = $(frameId);

      if (!panel || !frame) continue;

      window.addEventListener("message", event => {
        if (
          event.origin !== location.origin ||
          event.source !== frame.contentWindow ||
          event.data?.type !==
            "ARK_CONNECTION_HEIGHT"
        ) {
          return;
        }

        const height = Number(event.data.height);

        if (
          Number.isFinite(height) &&
          height >= 120 &&
          height <= 100000
        ) {
          const old = parseFloat(
            frame.style.getPropertyValue(
              "--ark-v11-height"
            )
          ) || 0;

          if (Math.abs(height - old) > 3) {
            frame.style.setProperty(
              "--ark-v11-height",
              Math.ceil(height) + "px"
            );
          }
        }
      });

      let queued = false;

      const viewport = () => {
        if (
          queued ||
          !frame.getAttribute("src")
        ) return;

        queued = true;

        requestAnimationFrame(() => {
          queued = false;

          frame.contentWindow?.postMessage(
            {
              type: "ARK_CONNECTION_VIEWPORT",
              top: Math.max(
                12,
                18 -
                  frame.getBoundingClientRect().top
              )
            },
            location.origin
          );
        });
      };

      frame.addEventListener("load", viewport);

      window.addEventListener(
        "scroll",
        viewport,
        { passive: true }
      );

      window.addEventListener(
        "resize",
        viewport,
        { passive: true }
      );
    }
  }

  // ===========================================
  // WORKSPACE CHUNG
  // ===========================================

  function workspace() {
    const main = document.querySelector("main.wrap");

    if (!main || !$("platforms")) return;

    const card = document.createElement("section");

    card.id = "arkUniversalActions";
    card.className = "section card";

    card.style.setProperty(
      "--cc",
      "var(--accent,#e11d2e)"
    );

    card.innerHTML = `
      <h2>Thao tác trên nền tảng đã bật</h2>

      <p class="msg">
        Chọn nền tảng và phương thức thao tác.
        Chỉ những thao tác đọc API được Backend
        công bố mới được gọi trực tiếp.
      </p>

      <div class="ark-v11-fields">
        <label class="fld">
          <span>Nền tảng</span>

          <select
            id="arkPlatformSelect"
            aria-label="Nền tảng">
          </select>
        </label>

        <label class="fld">
          <span>Thao tác đọc / Agent</span>

          <select
            id="arkActionSelect"
            aria-label="Thao tác đọc hoặc Agent">
          </select>
        </label>
      </div>

      <p
        id="arkPlatformStatus"
        class="msg"
        role="status">
      </p>

      <div
        id="arkActionParams"
        class="ark-v11-fields">
      </div>

      <label
        class="fld"
        id="arkPromptLabel"
        hidden>
        <span>Yêu cầu cho Agent</span>

        <textarea
          id="arkPrompt"
          rows="3"
          placeholder="Mô tả việc cần thao tác...">
        </textarea>
      </label>

      <div class="row ark-v11-actions">
        <button
          type="button"
          id="arkDoAction"
          class="primary">
          Thực hiện
        </button>

        <button
          type="button"
          id="arkFindCard"
          class="ghost">
          Đến thẻ kết nối
        </button>
      </div>

      <p
        id="arkActionNote"
        class="msg"
        aria-live="polite">
      </p>

      <pre
        id="arkActionResult"
        hidden>
      </pre>

      <div id="arkFigmaMount" hidden></div>
    `;

    main.append(card);

    const provider = $("arkPlatformSelect");
    const action = $("arkActionSelect");
    const params = $("arkActionParams");

    const prompt = $("arkPrompt");
    const promptLabel = $("arkPromptLabel");

    const primary = $("arkDoAction");
    const notes = $("arkActionNote");
    const status = $("arkPlatformStatus");
    const output = $("arkActionResult");

    const figmaMount = $("arkFigmaMount");

    let platforms = [];
    let busy = false;

    const drafts = new Map();

    const option = (
      label,
      value,
      disabled = false
    ) => {
      const o = new Option(label, value);
      o.disabled = disabled;
      return o;
    };

    const selected = () =>
      platforms.find(
        p => p.id === provider.value
      ) || null;

    const chosenOperation = () =>
      selected()?.operations?.find(
        op => op.id === action.value.slice(4)
      );

    function showOutput(value) {
      output.textContent = String(value || "");

      output.hidden = !output.textContent;
    }

    // =======================================
    // GIU NGUYEN FIGMA PLUGIN THAT
    // =======================================

    function mountFigma() {
      const pin = $("arkFigmaPin");

      const section =
        pin?.closest("section") ||
        pin?.closest(".card");

      if (
        !section ||
        section === card ||
        section.contains(card)
      ) {
        return false;
      }

      // Di chuyen DOM, khong clone.
      if (section.parentElement !== figmaMount) {
        figmaMount.append(section);
      }

      section.classList.add(
        "ark-v11-figma-inline"
      );

      section.hidden = provider.value !== "figma";

      figmaMount.hidden =
        provider.value !== "figma";

      return true;
    }

    if (!mountFigma()) {
      const observer = new MutationObserver(() => {
        if (mountFigma()) {
          observer.disconnect();
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true
      });

      // Khong theo doi DOM mai mai.
      setTimeout(() => observer.disconnect(), 10000);
    }

    // =======================================
    // FIELDS CUA THAO TAC API
    // =======================================

    function paramsForAction() {
      params.replaceChildren();

      const op = chosenOperation();

      if (!op) return;

      for (const key of op.params || []) {
        const lab = document.createElement("label");
        lab.className = "fld";

        const label = document.createElement("span");
        label.textContent = key;

        const input = document.createElement("input");
        input.dataset.param = key;
        input.placeholder = "Nhập " + key;

        lab.append(label, input);
        params.append(lab);
      }
    }

    // =======================================
    // KHI CHON THAO TAC
    // =======================================

    function refreshAction() {
      const p = selected();

      const isApi = action.value.startsWith("api:");

      promptLabel.hidden = isApi || !p;

      paramsForAction();

      primary.textContent =
        isApi
          ? "Đọc thử API"
          : "Nhờ Agent thao tác";

      primary.disabled =
        busy ||
        !p ||
        (
          isApi &&
          (!p.connected || !p.configured)
        );

      if (!p) {
        notes.textContent =
          "Chưa có nền tảng khả dụng.";
        return;
      }

      if (isApi) {
        notes.textContent =
          !p.connected
            ? "Chưa kết nối tài khoản."
            : !p.configured
              ? "Chưa cấu hình OAuth."
              : "Chỉ gọi thao tác đọc được Backend khai báo.";
      } else {
        notes.textContent =
          !p.connected
            ? "Chưa kết nối tài khoản. Agent chưa thể đọc dữ liệu riêng."
            : "Agent cần công cụ phù hợp. Thao tác ghi cần duyệt.";
      }

      if (p.id === "figma") {
        figmaMount.hidden = false;

        const section =
          figmaMount.querySelector("section");

        if (section) {
          section.hidden = false;
        }
      } else {
        figmaMount.hidden = true;
      }
    }

    // =======================================
    // KHI CHON NEN TANG
    // =======================================

    function refreshProvider() {
      const p = selected();

      action.replaceChildren();

      if (!p) {
        action.append(
          option("Chọn nền tảng trước", "")
        );

        action.disabled = true;
        status.textContent =
          "Chưa chọn nền tảng.";

        refreshAction();
        return;
      }

      // Luon cho phep mo select.
      action.disabled = false;

      const ops = p.operations || [];

      // API that tu Backend.
      for (const op of ops) {
        action.append(
          option(
            "API: " + (op.label || op.id),
            "api:" + op.id
          )
        );
      }

      // Thong bao khi khong co API doc.
      if (!ops.length) {
        action.append(
          option(
            "Chưa có thao tác đọc API",
            "none",
            true
          )
        );
      }

      // Agent la lua chon rieng,
      // khong gia lam API doc.
      action.append(
        option(
          "Nhờ Agent đọc dữ liệu (nếu có công cụ)",
          "agent:read"
        )
      );

      action.append(
        option(
          "Nhờ Agent chỉnh sửa (cần duyệt)",
          "agent:edit"
        )
      );

      action.value =
        ops.length
          ? "api:" + ops[0].id
          : "agent:read";

      status.textContent =
        p.name +
        ": " +
        (
          p.connected
            ? "đã kết nối"
            : "chưa kết nối"
        ) +
        " · " +
        ops.length +
        " thao tác đọc API.";

      prompt.value =
        drafts.get(p.id) || "";

      showOutput("");
      refreshAction();
    }

    // =======================================
    // NHAN DANH MUC TU HUB
    // =======================================

    function applyCatalog() {
      const snapshot =
        window.ARKConnectorSnapshot;

      if (!snapshot) return;

      const previous = provider.value;

      platforms = (Array.isArray(snapshot.platforms)?snapshot.platforms:[]).filter(
        p =>
          p.enabled &&
          !p.hidden &&
          p.supported
      );

      provider.replaceChildren();

      if (!platforms.length) {
        provider.append(
          option(
            "Chưa có nền tảng đã bật",
            ""
          )
        );
      } else {
        for (const p of platforms) {
          provider.append(
            option(p.name, p.id)
          );
        }
      }

      provider.value =
        platforms.some(
          p => p.id === previous
        )
          ? previous
          : platforms[0]?.id || "";

      provider.disabled = !platforms.length;

      refreshProvider();
    }

    provider.addEventListener(
      "change",
      refreshProvider
    );

    action.addEventListener(
      "change",
      refreshAction
    );

    prompt.addEventListener("input", () => {
      if (provider.value) {
        drafts.set(
          provider.value,
          prompt.value
        );
      }
    });

    window.addEventListener(
      "ark:catalog",
      applyCatalog
    );

    applyCatalog();

    // =======================================
    // TIM THE KET NOI TUONG UNG
    // =======================================

    $("arkFindCard").addEventListener(
      "click",
      () => {
        const p = selected();
        if (!p) return;

        const match = [
          ...document.querySelectorAll(
            "#platforms .platform"
          )
        ].find(
          el =>
            el.querySelector("h3")
              ?.textContent.trim() === p.name
        );

        if (!match) {
          toast(
            "Nền tảng chưa có trong danh sách lọc. Hãy xóa bộ lọc tìm kiếm.",
            "warn"
          );
          return;
        }

        match.scrollIntoView({
          behavior: "smooth",
          block: "center"
        });
      }
    );

    // =======================================
    // THUC HIEN THAO TAC
    // =======================================

    async function doAction() {
      const p = selected();

      if (!p || busy) return;

      if (!p.connected) {
        toast(
          "Hãy đăng nhập và kết nối tài khoản " +
            p.name +
            " trước.",
          "warn"
        );
        return;
      }

      // API DOC THAT
      if (action.value.startsWith("api:")) {
        if (!p.configured) {
          toast(
            "OAuth chưa được cấu hình.",
            "warn"
          );
          return;
        }

        const op = chosenOperation();

        if (!op) {
          toast(
            "Không có thao tác API hợp lệ.",
            "err"
          );
          return;
        }

        const args = {};

        for (
          const input of
          params.querySelectorAll("[data-param]")
        ) {
          args[input.dataset.param] =
            input.value.trim();

          if (!args[input.dataset.param]) {
            toast(
              "Vui lòng nhập " +
                input.dataset.param,
              "warn"
            );

            input.focus();
            return;
          }
        }

        busy = true;
        primary.disabled = true;

        showOutput("Đang gọi API đọc...");

        try {
          const token =
            window.ARKConnGetToken?.();

          if (!token) {
            throw Error(
              "Phiên ARK AI hết hạn."
            );
          }

          const response = await fetch(
            "/api/connectors/read",
            {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "x-google-id": token
              },
              body: JSON.stringify({
                provider: p.id,
                operation: op.id,
                params: args
              }),
              cache: "no-store"
            }
          );

          const data = await response
            .json()
            .catch(() => ({}));

          if (!response.ok) {
            throw Error(
              data.error ||
                "HTTP " + response.status
            );
          }

          showOutput(
            JSON.stringify(
              data.data ?? data,
              null,
              2
            ).slice(0, 30000)
          );

          toast(
            "Đã đọc dữ liệu từ " + p.name,
            "ok"
          );
        } catch (error) {
          showOutput(
            "Lỗi: " + error.message
          );

          toast(
            "Đọc dữ liệu thất bại: " +
              error.message,
            "err"
          );
        } finally {
          busy = false;
          refreshAction();
        }
      }

      // AGENT
      else {
        const task = prompt.value.trim();

        if (!task) {
          toast(
            "Nhập yêu cầu cho Agent trước.",
            "warn"
          );

          prompt.focus();
          return;
        }

        const text = [
          `Tôi muốn thao tác trên ${p.name} (${p.id}), tài khoản ARK AI đã kết nối.`,
          `Yêu cầu: ${task}`,
          "Hãy kiểm tra công cụ thực sự có và đọc dữ liệu thật trước khi lập lệnh.",
          "Nếu không hỗ trợ, hãy báo rõ.",
          "Không tạo website thay cho chỉnh sửa.",
          "Lệnh ghi cần chủ tài khoản duyệt; Figma cần Plugin đúng file."
        ].join("\n\n");

        if (
          embedded === "index" &&
          parent !== window
        ) {
          parent.postMessage(
            {
              type: "ARK_CONNECTION_CHAT_ASSIST",
              prompt: text
            },
            location.origin
          );

          toast(
            "Đã chuyển yêu cầu sang Chat.",
            "info"
          );
        } else {
          try {
            await navigator.clipboard.writeText(
              text
            );

            toast(
              "Đã sao chép yêu cầu cho Agent.",
              "ok"
            );
          } catch {
            showOutput(text);

            toast(
              "Hãy sao chép yêu cầu trong ô kết quả.",
              "warn"
            );
          }
        }
      }
    }

    primary.addEventListener(
      "click",
      doAction
    );
  }

  // ===========================================
  // CHILD: GUI CHIEU CAO THUC
  // ===========================================

  function childHeight() {
    if (
      !["admin", "index"].includes(embedded) ||
      parent === window
    ) return;

    const main =
      document.querySelector("main.wrap");

    if (!main) return;

    let queued = false;
    let last = 0;

    const post = () => {
      if (queued) return;

      queued = true;

      requestAnimationFrame(() => {
        queued = false;

        const rect =
          main.getBoundingClientRect();

        const padding =
          parseFloat(
            getComputedStyle(
              document.body
            ).paddingBottom
          ) || 0;

        const height = Math.max(
          140,
          Math.ceil(
            rect.bottom + padding + 8
          )
        );

        if (Math.abs(height - last) > 3) {
          last = height;

          parent.postMessage(
            {
              type: "ARK_CONNECTION_HEIGHT",
              height
            },
            location.origin
          );
        }
      });
    };

    const ro = new ResizeObserver(post);

    ro.observe(main);

    window.addEventListener("load", post);

    document.fonts?.ready
      .then(post)
      .catch(() => {});

    document.addEventListener(
      "wheel",
      event => {
        if (
          document.querySelector(
            "dialog[open]"
          ) ||
          event.ctrlKey
        ) return;

        let node = event.target;

        while (
          node &&
          node !== document.body
        ) {
          const style =
            getComputedStyle(node);

          if (
            /(auto|scroll)/.test(
              style.overflowY
            ) &&
            node.scrollHeight >
              node.clientHeight + 2
          ) {
            const down =
              event.deltaY > 0;

            if (
              (
                down &&
                node.scrollTop +
                  node.clientHeight <
                  node.scrollHeight - 2
              ) ||
              (
                !down &&
                node.scrollTop > 2
              )
            ) {
              return;
            }
          }

          node = node.parentElement;
        }

        const k =
          event.deltaMode === 1
            ? 16
            : event.deltaMode === 2
              ? innerHeight
              : 1;

        parent.scrollBy(
          0,
          event.deltaY * k
        );
      },
      { passive: true }
    );

    post();
  }

  // ===========================================
  // INITIALIZE
  // ===========================================

  function init() {
    heightBridge();
    workspace();
    childHeight();
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      init,
      { once: true }
    );
  } else {
    init();
  }
})();

// ARK_CONNECTIONS_V59_ARRAY
