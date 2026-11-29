
/* ARK_PLATFORM_WORKSPACE_V10 */

(() => {
  "use strict";

  if (window.__arkPlatformWorkspaceV10) return;

  window.__arkPlatformWorkspaceV10 = true;

  const $ = id => document.getElementById(id);

  const mode = new URLSearchParams(
    location.search
  ).get("embed");

  const examples = {
    figma:
      "Tìm Sidebar bên phải trong file Figma, " +
      "đọc layer và tạo lệnh sửa chờ duyệt.",

    gmail:
      "Tìm 5 email gần nhất về dự án " +
      "và tóm tắt công việc cần làm.",

    drive:
      "Tìm file báo cáo trong Google Drive.",

    docs:
      "Đọc tài liệu kế hoạch và đề xuất " +
      "những phần cần chỉnh sửa.",

    sheets:
      "Đọc bảng tính và phân tích số liệu.",

    notion:
      "Tìm trang kế hoạch trong Notion " +
      "và tóm tắt nội dung.",

    slack:
      "Đọc các tin nhắn mới trong kênh dự án.",

    github:
      "Đọc các issue đang mở và tóm tắt."
  };

  // =========================================
  // CSS đồng bộ với Connector
  // =========================================

  const style = document.createElement("style");

  style.id = "arkPlatformWorkspaceV10CSS";

  style.textContent = `
    #arkWorkspaceV10 {
      border-top: 1px solid var(--line, #302b2d);
      margin-top: 18px;
      padding-top: 16px;
      min-width: 0;
    }

    #arkWorkspaceV10 [hidden],
    #arkWorkspaceV10[hidden] {
      display: none !important;
    }

    #arkWorkspaceV10 .ark-ws-intro {
      margin: 6px 0 13px;
      color: var(--muted, #a3999a);
      font-size: 12.5px;
      line-height: 1.65;
    }

    #arkWorkspaceV10 .ark-ws-state {
      padding: 10px 12px;
      background: var(--raise, #232327);
      border: 1px solid var(--line, #302b2d);
      border-radius: 10px;
      font-size: 12px;
      color: var(--muted, #a3999a);
      overflow-wrap: anywhere;
      margin: 9px 0;
    }

    #arkWorkspaceV10 .ark-ws-badge {
      display: inline-flex;
      padding: 4px 9px;
      border: 1px solid var(--line, #302b2d);
      border-radius: 99px;
      font-size: 11px;
      color: var(--muted, #a3999a);
    }

    #arkWorkspaceV10 .ark-ws-badge.ready {
      border-color: #34d39988;
      color: #34d399;
    }

    #arkWorkspaceV10 .ark-ws-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 9px;
      align-items: center;
      margin-top: 12px;
    }

    #arkWorkspaceV10 .ark-ws-label {
      font-size: 12px;
      display: block;
      margin: 14px 0 6px;
      color: var(--muted, #a3999a);
    }

    #arkWorkspaceV10 .ark-ws-prompt {
      width: 100%;
      min-height: 95px;
      resize: vertical;
      font: inherit;
      line-height: 1.6;
      background: var(--field, #0b0b0c);
      color: var(--ink, #f4f1f1);
      border: 1px solid var(--line, #302b2d);
      border-radius: 10px;
      padding: 11px 12px;
    }

    #arkWorkspaceV10 .ark-ws-ops {
      display: flex;
      gap: 7px;
      flex-wrap: wrap;
      margin: 8px 0;
    }

    #arkWorkspaceV10 .ark-ws-ops > span {
      border: 1px solid var(--line, #302b2d);
      background: var(--field, #0b0b0c);
      border-radius: 8px;
      padding: 5px 9px;
      font-size: 11px;
    }

    #arkWorkspaceV10
    #arkWorkspaceFigma > section {
      width: 100%;
      min-width: 0;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      background: transparent !important;
    }

    #arkWorkspaceV10
    #arkWorkspaceFigma .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 9px;
    }

    #arkWorkspaceV10
    #arkWorkspaceFigma .actions input {
      flex: 1 1 180px;
      min-width: 0 !important;
      min-height: 40px;
    }

    #arkWorkspaceV10
    #arkWorkspaceFigma .actions button {
      min-height: 40px;
    }

    #arkUniversalActions
    #arkActionParams:empty,

    #arkUniversalActions
    #arkActionResult:empty {
      display: none !important;
    }

    @media (max-width: 620px) {
      #arkWorkspaceV10 .ark-ws-actions > button {
        flex: 1 1 auto;
      }
    }
  `;

  document.head.append(style);

  // =========================================
  // Các hàm dùng chung
  // =========================================

  const make = (tag, text, className) => {
    const node = document.createElement(tag);

    if (text != null) {
      node.textContent = String(text);
    }

    if (className) {
      node.className = className;
    }

    return node;
  };

  const notify = (text, kind = "info") => {
    if (
      typeof window.ARKConnNotify === "function"
    ) {
      return window.ARKConnNotify(text, kind);
    }

    if (
      typeof window.ARKConnToast === "function"
    ) {
      return window.ARKConnToast(text, kind);
    }

    const status = $("arkPlatformStatus");

    if (status) {
      status.textContent = text;
    }
  };

  const drafts = new Map();

  let installed = false;
  let scheduled = false;

  // =========================================
  // Cài khu vực thao tác động
  // =========================================

  function install() {
    const card = $("arkUniversalActions");
    const provider = $("arkPlatformSelect");
    const operations = $("arkActionSelect");

    if (!card || !provider || !operations) {
      return false;
    }

    if (installed) return true;

    installed = true;

    const workspace = make("div");
    workspace.id = "arkWorkspaceV10";

    const figmaArea = make("div");
    figmaArea.id = "arkWorkspaceFigma";

    const generic = make("div");
    generic.id = "arkWorkspaceGeneric";

    const title = make(
      "h2",
      "Thao tác trên nền tảng"
    );

    const intro = make(
      "p",
      "",
      "ark-ws-intro"
    );

    const status = make(
      "p",
      "",
      "ark-ws-state"
    );

    const badge = make(
      "span",
      "",
      "ark-ws-badge"
    );

    const available = make(
      "div",
      "",
      "ark-ws-ops"
    );

    const label = make(
      "label",
      "Yêu cầu cần Agent hỗ trợ",
      "ark-ws-label"
    );

    label.htmlFor = "arkWsPrompt";

    const prompt = make(
      "textarea",
      "",
      "ark-ws-prompt"
    );

    prompt.id = "arkWsPrompt";

    const actions = make(
      "div",
      "",
      "ark-ws-actions"
    );

    const readButton = make(
      "button",
      "Đọc dữ liệu",
      "ghost"
    );

    readButton.type = "button";

    const agentButton = make(
      "button",
      "Nhờ Agent xử lý",
      "primary"
    );

    agentButton.type = "button";

    const accountButton = make(
      "button",
      "Xem thẻ kết nối",
      "ghost"
    );

    accountButton.type = "button";

    actions.append(
      readButton,
      agentButton,
      accountButton
    );

    generic.append(
      title,
      intro,
      status,
      badge,
      available,
      label,
      prompt,
      actions
    );

    workspace.append(
      figmaArea,
      generic
    );

    card.append(workspace);

    // =====================================
    // Giữ phần tử Figma gốc và event handler
    // =====================================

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

      if (section.parentElement !== figmaArea) {
        figmaArea.append(section);
      }

      section.classList.add(
        "ark-v9-figma-inline"
      );

      return true;
    }

    if (!mountFigma()) {
      const watcher = new MutationObserver(() => {
        if (mountFigma()) {
          watcher.disconnect();
          schedule();
        }
      });

      watcher.observe(
        document.body,
        {
          childList: true,
          subtree: true
        }
      );
    }

    // =====================================
    // Khi chọn nền tảng, thay giao diện
    // =====================================

    function render() {
      const id = provider.value;

      const name = id
        ? provider.selectedOptions[0]
            ?.textContent?.trim() || id
        : "nền tảng";

      const isFigma = id === "figma";

      const sourceStatus =
        $("arkPlatformStatus")?.textContent || "";

      const ops = [...operations.options].filter(
        item => item.value && !item.disabled
      );

      const figmaSection =
        $("arkFigmaPin")?.closest("section");

      // Chỉ Figma mới hiện phần mã ghép.
      figmaArea.hidden = !isFigma;

      generic.hidden = isFigma;

      if (figmaSection) {
        figmaSection.hidden = !isFigma;
      }

      if (isFigma) {
        if (!figmaSection) {
          generic.hidden = false;

          title.textContent =
            "Figma — Plugin chưa được tải";

          intro.textContent =
            "Không tìm thấy ô ghép Figma. " +
            "Hãy kiểm tra Figma Plugin " +
            "và tải lại trang.";
        }

        return;
      }

      if (!id) {
        title.textContent =
          "Chọn nền tảng để thao tác";

        intro.textContent =
          "Hãy chọn nền tảng phía trên.";

        status.textContent =
          "Chưa chọn nền tảng.";

        badge.textContent =
          "Chưa sẵn sàng";

        badge.classList.remove("ready");

        available.replaceChildren();

        readButton.disabled = true;
        agentButton.disabled = true;
        accountButton.disabled = true;

        return;
      }

      title.textContent =
        `Thao tác với ${name}`;

      intro.textContent =
        `Nhập yêu cầu cho ${name}. ` +
        "ARK AI chỉ dùng các công cụ " +
        "thực sự được Backend hỗ trợ. " +
        "Thao tác ghi cần được người dùng duyệt.";

      status.textContent =
        sourceStatus ||
        `${name}: kiểm tra trạng thái kết nối.`;

      badge.textContent =
        ops.length
          ? `${ops.length} thao tác đọc khả dụng`
          : "Chưa hỗ trợ thao tác đọc trực tiếp";

      badge.classList.toggle(
        "ready",
        ops.length > 0
      );

      available.replaceChildren();

      for (const op of ops) {
        available.append(
          make("span", op.textContent)
        );
      }

      if (!ops.length) {
        available.append(
          make(
            "span",
            "Chưa có adapter đọc khả dụng"
          )
        );
      }

      const originalRead = $("arkReadPlatform");

      readButton.disabled =
        !ops.length ||
        originalRead?.disabled !== false;

      agentButton.disabled = false;
      accountButton.disabled = false;

      prompt.placeholder =
        examples[id] ||
        `Ví dụ: Đọc dữ liệu ${name}, ` +
        "xác định đối tượng và đề xuất thao tác.";

      prompt.value = drafts.get(id) ?? "";
    }

    function schedule() {
      if (scheduled) return;

      scheduled = true;

      requestAnimationFrame(() => {
        scheduled = false;
        render();
      });
    }

    // =====================================
    // Các sự kiện
    // =====================================

    provider.addEventListener(
      "change",
      schedule
    );

    operations.addEventListener(
      "change",
      schedule
    );

    const watch = new MutationObserver(
      schedule
    );

    watch.observe(
      provider,
      { childList: true }
    );

    watch.observe(
      operations,
      { childList: true }
    );

    prompt.addEventListener("input", () => {
      if (provider.value) {
        drafts.set(
          provider.value,
          prompt.value
        );
      }
    });

    // Tận dụng API đọc thực tế của V8.
    readButton.addEventListener(
      "click",
      () => {
        const original = $("arkReadPlatform");

        if (!original || original.disabled) {
          notify(
            "Nền tảng chưa kết nối hoặc " +
            "chưa có thao tác đọc khả dụng.",
            "warn"
          );

          return;
        }

        original.click();
      }
    );

    // =====================================
    // Tạo yêu cầu Agent theo nền tảng
    // =====================================

    agentButton.addEventListener(
      "click",
      async () => {
        const id = provider.value;

        const name =
          provider.selectedOptions[0]
            ?.textContent?.trim() || id;

        const request = prompt.value.trim();

        if (!id || !request) {
          notify(
            "Hãy chọn nền tảng và nhập " +
            "yêu cầu cho Agent.",
            "warn"
          );

          prompt.focus();
          return;
        }

        const command = [
          `Hãy làm việc với ${name} (${id}) ` +
          "trong ARK AI.",

          "Sử dụng đúng tài khoản OAuth " +
          "của người đang đăng nhập.",

          `Yêu cầu: ${request}`,

          "Đọc dữ liệu thực tế trước. " +
          "Không bịa kết quả và không " +
          "tạo website thay thế.",

          "Nếu ghi hoặc chỉnh sửa, " +
          "chỉ tạo yêu cầu chờ chủ " +
          "tài khoản duyệt.",

          "Nếu adapter chưa hỗ trợ, " +
          "hãy báo lỗi thực tế."
        ].join("\n\n");

        if (
          mode === "index" &&
          window.parent !== window
        ) {
          window.parent.postMessage(
            {
              type: "ARK_CONNECTION_CHAT_ASSIST",
              prompt: command
            },
            location.origin
          );

          notify(
            `Đã chuyển yêu cầu ${name} ` +
            "sang Chat.",
            "info"
          );
        } else {
          try {
            await navigator.clipboard.writeText(
              command
            );

            notify(
              "Đã sao chép yêu cầu. " +
              "Mở Chat để sử dụng Agent.",
              "ok"
            );

          } catch {
            prompt.value = command;
            drafts.set(id, command);

            notify(
              "Hãy sao chép yêu cầu " +
              "trong ô nhập.",
              "warn"
            );
          }
        }
      }
    );

    // =====================================
    // Đi tới thẻ kết nối tương ứng
    // =====================================

    accountButton.addEventListener(
      "click",
      () => {
        const name =
          provider.selectedOptions[0]
            ?.textContent?.trim();

        const cards = [
          ...document.querySelectorAll(
            "#platforms .platform"
          )
        ];

        const match = cards.find(card =>
          card.querySelector("h3")
            ?.textContent?.trim() === name
        );

        if (!match) {
          notify(
            "Không tìm thấy thẻ nền tảng " +
            "trong danh mục đang lọc.",
            "warn"
          );

          return;
        }

        match.scrollIntoView({
          block: "center",
          behavior: "smooth"
        });

        match.querySelector("button")
          ?.focus({ preventScroll: true });
      }
    );

    window.addEventListener(
      "load",
      schedule,
      { once: true }
    );

    schedule();

    return true;
  }

  // V8 có thể khởi tạo sau DOMContentLoaded,
  // nên chờ đến khi khung thao tác xuất hiện.

  if (!install()) {
    const wait = new MutationObserver(() => {
      if (install()) {
        wait.disconnect();
      }
    });

    wait.observe(
      document.documentElement,
      {
        childList: true,
        subtree: true
      }
    );

    window.addEventListener(
      "load",
      () => {
        if (install()) {
          wait.disconnect();
        }
      },
      { once: true }
    );
  }
})();
