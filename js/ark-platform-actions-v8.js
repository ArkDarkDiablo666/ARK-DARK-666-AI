
// ARK_PLATFORM_ACTIONS_V8

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const mode = new URLSearchParams(
    location.search
  ).get("embed");

  const view = mode === "admin" ? "admin" : "user";

  const token = () =>
    window.ARKConnGetToken?.() || "";

  let platforms = [];
  let selected = false;

  function mk(tag, text, cls) {
    const el = document.createElement(tag);

    if (text !== undefined && text !== null) {
      el.textContent = String(text);
    }

    if (cls) el.className = cls;

    return el;
  }

  function notify(message, type = "info") {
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

    const el = mk("div", null, "toast " + type);

    el.append(
      mk(
        "strong",
        type === "err" ? "Có lỗi" : "Thông báo"
      ),
      mk("p", message)
    );

    host.prepend(el);

    setTimeout(() => el.remove(), 4500);
  }

  async function api(url, method = "GET", body) {
    if (!token()) {
      throw new Error(
        "Phiên ARK AI không hợp lệ. Hãy đăng nhập lại."
      );
    }

    const response = await fetch(url, {
      method,
      headers: {
        "x-google-id": token(),
        ...(body
          ? { "content-type": "application/json" }
          : {})
      },
      ...(body
        ? { body: JSON.stringify(body) }
        : {}),
      cache: "no-store"
    });

    const data = await response.json().catch(
      () => ({})
    );

    if (!response.ok) {
      throw new Error(
        data.error || `HTTP ${response.status}`
      );
    }

    return data;
  }

  function render() {
    if (!selected) return;

    const current = $("arkPlatformSelect").value;

    const platform = platforms.find(
      p => p.id === current
    );

    const previousAction = $("arkActionSelect").value;

    $("arkActionSelect").replaceChildren();
    $("arkActionParams").replaceChildren();

    // Figma Plugin chỉ hiện khi chọn Figma.
    const figmaSection = document
      .querySelector("#arkFigmaPin")
      ?.closest("section");

    if (figmaSection) {
      figmaSection.hidden = current !== "figma";
    }

    if (!platform) {
      $("arkPlatformStatus").textContent =
        "Chưa có nền tảng khả dụng. " +
        "Hãy kiểm tra quyền và cấu hình Admin.";
      return;
    }

    const connected = !!platform.connected;

    $("arkPlatformStatus").textContent =
      `${platform.name}: ` +
      (connected
        ? "đã kết nối"
        : "chưa kết nối tài khoản") +
      (!platform.configured
        ? " · cần cấu hình OAuth"
        : "");

    for (const op of platform.operations || []) {
      $("arkActionSelect").append(
        new Option(op.label || op.id, op.id)
      );
    }

    if (
      (platform.operations || []).some(
        op => op.id === previousAction
      )
    ) {
      $("arkActionSelect").value = previousAction;
    }

    const op = (platform.operations || []).find(
      x => x.id === $("arkActionSelect").value
    );

    if (op) {
      for (const key of op.params || []) {
        const lab = mk("label", null, "fld");

        lab.append(mk("span", key));

        const inp = mk("input");

        inp.type = "text";
        inp.dataset.param = key;

        lab.append(inp);

        $("arkActionParams").append(lab);
      }
    }

    $("arkReadPlatform").disabled =
      !connected || !op || !platform.configured;

    $("arkActionSelect").disabled =
      !connected ||
      !platform.operations?.length;

    $("arkActionNote").textContent =
      !connected
        ? "Hãy đăng nhập và kết nối tài khoản trước."
        : !platform.operations?.length
          ? "Nền tảng chưa có thao tác đọc được hỗ trợ."
          : "Thao tác ghi cần thực hiện qua Agent " +
            "và được chủ tài khoản duyệt.";
  }

  async function load() {
    const data = await api(
      "/api/connectors/catalog?view=" + view
    );

    platforms = (data.platforms || []).filter(
      p => p.enabled && !p.hidden && p.supported
    );

    const previous = $("arkPlatformSelect").value;

    $("arkPlatformSelect").replaceChildren(
      new Option("Chọn nền tảng đã bật", "")
    );

    for (const p of platforms) {
      $("arkPlatformSelect").append(
        new Option(p.name, p.id)
      );
    }

    $("arkPlatformSelect").value =
      platforms.some(p => p.id === previous)
        ? previous
        : platforms[0]?.id || "";

    selected = true;

    render();
  }

  async function read() {
    const provider = $("arkPlatformSelect").value;
    const operation = $("arkActionSelect").value;

    const params = {};

    for (
      const input of
      $("arkActionParams").querySelectorAll(
        "[data-param]"
      )
    ) {
      params[input.dataset.param] =
        input.value.trim();
    }

    $("arkReadPlatform").disabled = true;

    $("arkActionResult").textContent =
      "Đang đọc dữ liệu…";

    try {
      const data = await api(
        "/api/connectors/read",
        "POST",
        { provider, operation, params }
      );

      $("arkActionResult").textContent =
        JSON.stringify(data, null, 2).slice(
          0,
          30000
        );

      notify(
        "Đã nhận kết quả đọc từ " + provider,
        "ok"
      );
    } catch (error) {
      $("arkActionResult").textContent =
        error.message;

      notify(
        "Đọc thất bại: " + error.message,
        "err"
      );
    } finally {
      render();
    }
  }

  async function askAgent() {
    const p = platforms.find(
      x => x.id === $("arkPlatformSelect").value
    );

    if (!p) {
      return notify(
        "Chưa chọn nền tảng đã bật.",
        "warn"
      );
    }

    const text =
      `Tôi muốn thao tác trên nền tảng ${p.name} ` +
      `(${p.id}) đã được bật trong ARK AI. ` +
      "Hãy kiểm tra tài khoản đã kết nối và " +
      "dùng công cụ Connector thật để đọc dữ liệu. " +
      "Nếu yêu cầu ghi hoặc chỉnh sửa, " +
      "chỉ tạo thao tác chờ chủ tài khoản duyệt. " +
      "Không tuyên bố đã thực hiện nếu chưa có " +
      "kết quả từ API. Nếu chưa hỗ trợ adapter, " +
      "hãy báo rõ lỗi.";

    if (
      mode === "index" &&
      parent !== window
    ) {
      parent.postMessage(
        {
          type: "ARK_CONNECTION_CHAT_ASSIST",
          prompt: text
        },
        location.origin
      );

      notify(
        "Đã chuyển yêu cầu sang Chat.",
        "info"
      );
    } else {
      try {
        await navigator.clipboard.writeText(text);

        notify(
          "Đã sao chép. Mở Chat và dán để dùng Agent.",
          "ok"
        );
      } catch {
        $("arkActionResult").textContent = text;

        notify(
          "Hãy sao chép yêu cầu trong ô kết quả.",
          "info"
        );
      }
    }
  }

  function init() {
    if ($("arkUniversalActions")) return;

    const old = $("arkFigmaPin")
      ?.closest("section");

    const parentNode =
      old?.parentElement ||
      document.querySelector("main.wrap") ||
      document.body;

    const section = mk(
      "section",
      null,
      "section card"
    );

    section.id = "arkUniversalActions";

    section.style.setProperty(
      "--cc",
      "#e11d2e"
    );

    const title = mk(
      "h2",
      "Thao tác trên nền tảng đã bật"
    );

    const description = mk(
      "p",
      "Chọn nền tảng và thao tác đã được Backend " +
      "hỗ trợ. Tác vụ ghi phải qua Agent và bước duyệt.",
      "msg"
    );

    const row = mk(
      "div",
      null,
      "ark-platform-fields"
    );

    const providerLabel = mk(
      "label",
      null,
      "fld"
    );

    providerLabel.append(
      mk("span", "Nền tảng")
    );

    const provider = mk("select");

    provider.id = "arkPlatformSelect";

    providerLabel.append(provider);

    const actionLabel = mk(
      "label",
      null,
      "fld"
    );

    actionLabel.append(
      mk("span", "Thao tác đọc")
    );

    const operation = mk("select");

    operation.id = "arkActionSelect";

    actionLabel.append(operation);

    row.append(providerLabel, actionLabel);

    const status = mk(
      "p",
      "Đang tải nền tảng…",
      "msg"
    );

    status.id = "arkPlatformStatus";

    const params = mk(
      "div",
      null,
      "ark-platform-fields"
    );

    params.id = "arkActionParams";

    const actions = mk("div", null, "row");

    const readButton = mk(
      "button",
      "Đọc thử",
      "primary"
    );

    readButton.id = "arkReadPlatform";

    const agentButton = mk(
      "button",
      "Nhờ Agent thao tác",
      "ghost"
    );

    agentButton.id = "arkAskPlatformAgent";

    const refresh = mk(
      "button",
      "Tải lại nền tảng",
      "ghost"
    );

    refresh.id = "arkReloadPlatforms";

    actions.append(
      readButton,
      agentButton,
      refresh
    );

    const note = mk("p", "", "msg");

    note.id = "arkActionNote";

    const output = mk(
      "pre",
      "",
      "ark-platform-output"
    );

    output.id = "arkActionResult";

    section.append(
      title,
      description,
      row,
      status,
      params,
      actions,
      note,
      output
    );

    if (old) {
      parentNode.insertBefore(section, old);
    } else {
      parentNode.append(section);
    }

    provider.addEventListener(
      "change",
      render
    );

    operation.addEventListener(
      "change",
      render
    );

    readButton.addEventListener(
      "click",
      read
    );

    agentButton.addEventListener(
      "click",
      askAgent
    );

    refresh.addEventListener(
      "click",
      () => load().catch(
        e => notify(e.message, "err")
      )
    );

    load().catch(error => {
      status.textContent = error.message;
      notify(error.message, "err");
    });
  }

  if (document.readyState === "complete") {
    init();
  } else {
    window.addEventListener(
      "load",
      init,
      { once: true }
    );
  }
})();
