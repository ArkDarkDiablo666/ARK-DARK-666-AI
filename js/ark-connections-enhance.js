
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const embed =
    new URLSearchParams(location.search).get("embed");

  const embedded =
    embed === "admin" || embed === "index";

  const same = location.origin;

  if (embedded) {
    document.documentElement.classList.add(
      "ark-conn-embedded"
    );
  }

  function resize() {
    if (
      !embedded ||
      window.parent === window
    ) return;

    requestAnimationFrame(() => {
      const height = Math.max(
        document.body.scrollHeight,
        document.documentElement.scrollHeight
      );

      window.parent.postMessage({
        type: "ARK_CONNECTION_HEIGHT",
        height
      }, same);
    });
  }

  if (embedded) {
    new ResizeObserver(resize)
      .observe(document.body);

    const main = document.querySelector("main.wrap");

    if (main) {
      new ResizeObserver(resize).observe(main);
    }

    window.addEventListener("load", resize);
    window.addEventListener("resize", resize);

    window.addEventListener("message", event => {
      if (
        event.origin !== same ||
        event.source !== window.parent ||
        event.data?.type !== "ARK_CONNECTION_VIEWPORT"
      ) return;

      document.documentElement.style.setProperty(
        "--ark-dialog-top",
        Math.max(
          12,
          Math.min(100000, Number(event.data.top) || 12)
        ) + "px"
      );
    });

    resize();
  }

  function fallbackToast(
    message,
    kind = "info",
    duration = 4600
  ) {
    const host = $("toasts");

    if (!host) return;

    const el = document.createElement("div");
    el.className = "toast " + kind;

    const title = document.createElement("strong");
    title.textContent =
      kind === "err" ? "Có lỗi" :
      kind === "ok" ? "Hoàn tất" : "Thông báo";

    const p = document.createElement("p");
    p.textContent = message;

    const close = document.createElement("button");
    close.textContent = "×";
    close.setAttribute("aria-label", "Đóng");
    close.onclick = () => el.remove();

    el.append(title, p, close);
    host.prepend(el);

    if (duration > 0) {
      setTimeout(() => el.remove(), duration);
    }
  }

  function notify(
    message,
    level = "info",
    duration = 4600
  ) {
    if (
      embedded &&
      window.parent !== window
    ) {
      window.parent.postMessage({
        type: "ARK_CONNECTION_TOAST",
        id: crypto.randomUUID(),
        message: String(message),
        level,
        duration
      }, same);
    }

    else if (window.ARKConnToast) {
      window.ARKConnToast(
        message,
        level,
        duration
      );
    }

    else {
      fallbackToast(
        message,
        level,
        duration
      );
    }
  }

  window.ARKConnNotify = notify;

  function platforms() {
    const all = window.ARKConnector?.platforms || [];
    // Trợ lý AI tuyệt đối không gợi ý nền tảng đã ẩn cho người dùng.
    return all.filter(p => p && !p.hidden && (window.ARKConnector?.admin || p.enabled));
  }

  function currentAdmin() {
    return !!window.ARKConnector?.admin;
  }

  // =====================================================
  // TRỢ LÝ KẾT NỐI
  // =====================================================

  const guide = document.createElement("dialog");
  guide.id = "arkGuideDialog";

  guide.innerHTML = `
    <h2>AI hỗ trợ kết nối ứng dụng</h2>

    <p class="msg">
      Kiểm tra cấu hình, hướng dẫn OAuth và
      dùng AI Setup tạo bản nháp.
      AI không lấy được Client Secret hoặc
      tự cấp quyền thay bạn.
    </p>

    <label class="fld full" style="margin-top:12px">
      <span>Nền tảng</span>
      <select id="arkGuideProvider"></select>
    </label>

    <div
      id="arkGuideStatus"
      class="callout"
      aria-live="polite">
    </div>

    <div class="row"
         style="align-items:stretch;margin:12px 0">

      <button
        id="arkGuideCheck"
        class="ghost"
        type="button">
        Kiểm tra trạng thái
      </button>

      <button
        id="arkGuideCopy"
        class="ghost"
        type="button">
        Sao chép hướng dẫn
      </button>

      <button
        id="arkGuideAI"
        class="primary"
        type="button"
        hidden>
        ✧ AI tạo cấu hình
      </button>

      <button
        id="arkGuideChat"
        class="ghost"
        type="button">
        Nhờ AI trong Chat
      </button>
    </div>

    <div class="form-foot">
      <button
        id="arkGuideClose"
        class="ghost"
        type="button">
        Đóng
      </button>
    </div>
  `;

  document.body.append(guide);

  const button = document.createElement("button");
  button.id = "arkGuideButton";
  button.type = "button";
  button.textContent = "✧ AI hỗ trợ kết nối";
  button.className = "ghost";

  const bar = document.querySelector(
    "main.wrap .hero .row"
  );

  if (bar) bar.append(button);

  const select = $("arkGuideProvider");
  const status = $("arkGuideStatus");

  function clientNames(p) {
    const code = p.id.toUpperCase()
      .replace(/[^A-Z0-9]/g, "_");

    if (p.id === "figma") {
      return [
        "FIGMA_CLIENT_ID",
        "FIGMA_CLIENT_SECRET"
      ];
    }

    if (
      ["gmail", "drive", "docs"].includes(p.id)
    ) {
      return [
        "GOOGLE_CONNECT_CLIENT_ID",
        "GOOGLE_CONNECT_CLIENT_SECRET"
      ];
    }

    return [
      p.env?.id || `CONNECT_${code}_CLIENT_ID`,
      p.env?.secret || `CONNECT_${code}_CLIENT_SECRET`
    ];
  }

  function guideText(p) {
    if (!p) {
      return (
        "Chưa có dữ liệu nền tảng; " +
        "hãy đăng nhập và tải lại danh mục."
      );
    }

    const [clientId, secret] = clientNames(p);

    const callback =
      p.integration === "native"
        ? "/api/connectors/callback"
        : "/api/connectors/oauth-callback";

    return (
      `${p.name} (${p.id})\n` +

      `Admin bật: ${p.enabled ? "Có" : "Chưa"}; ` +
      `Adapter hỗ trợ: ${p.supported ? "Có" : "Chưa"}; ` +
      `OAuth cấu hình: ${p.configured ? "Có" : "Chưa"}; ` +
      `User đã kết nối: ${p.connected ? "Có" : "Chưa"}.\n\n` +

      `1. Admin kiểm tra adapter/tác vụ đọc cho ${p.name}.\n` +
      `2. Đăng ký OAuth App tại trang Developer chính thức.\n` +
      `3. Redirect URI: ${location.origin}${callback}\n` +
      `4. Cloudflare Secrets: ${clientId}, ${secret}.\n` +
      `5. User tự bấm Đăng nhập & kết nối.\n` +
      `6. Kiểm tra OAuth, thử tác vụ đọc và duyệt thao tác ghi.\n` +

      (!p.supported
        ? "\nChưa có adapter hoạt động. Cần hoàn thiện trước khi bật."
        : "")
    );
  }

  function selected() {
    return platforms().find(
      p => p.id === select.value
    );
  }

  function refreshGuide(preferred) {
    const list = platforms();
    const previous = preferred || select.value;

    select.replaceChildren(
      ...list.map(
        p => new Option(p.name, p.id)
      )
    );

    if (list.some(p => p.id === previous)) {
      select.value = previous;
    }

    status.textContent = guideText(selected());

    $("arkGuideAI").hidden = !currentAdmin();

    resize();
  }

  function openGuide(id) {
    refreshGuide(id);
    guide.showModal();

    resize();
  }

  button.addEventListener(
    "click",
    () => openGuide()
  );

  select.addEventListener("change", () => {
    status.textContent = guideText(selected());
  });

  $("arkGuideClose").onclick = () => {
    guide.close();
  };

  // =====================================================
  // KIỂM TRA TRẠNG THÁI OAUTH
  // =====================================================

  $("arkGuideCheck").onclick = async () => {
    notify(
      "Đang đối chiếu trạng thái Connector…",
      "run",
      2500
    );

    const token = (() => {
      try {
        return (
          (
            Number(
              localStorage.getItem("ptv_gexp") || 0
            ) > Date.now() + 15000
              ? localStorage.getItem("ptv_gid")
              : null
          ) ||
          sessionStorage.getItem("adm_gid") ||
          ""
        );
      } catch {
        return "";
      }
    })();

    if (!token) {
      return notify(
        "Hãy đăng nhập ARK AI trước.",
        "warn"
      );
    }

    try {
      const response = await fetch(
        "/api/connectors/catalog",
        {
          headers: {
            "x-google-id": token
          },
          cache: "no-store"
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw Error(
          data.error || `HTTP ${response.status}`
        );
      }

      const p = (Array.isArray(data.platforms)?data.platforms:[])
        .find(x => x.id === select.value && !x.hidden &&
          (window.ARKConnector?.admin || x.enabled));

      if (!p) {
        throw Error(
          "Không tìm thấy nền tảng."
        );
      }

      status.textContent = guideText(p);

      const ready =
        p.enabled &&
        p.configured &&
        p.supported;

      notify(
        ready
          ? "Cấu hình đã sẵn sàng cho đăng nhập OAuth."
          : "Còn thiếu bước thiết lập; xem chi tiết trong trợ lý.",
        ready ? "ok" : "warn"
      );

    } catch (error) {
      notify(
        "Kiểm tra thất bại: " + error.message,
        "err"
      );
    }
  };

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);

      notify(
        "Đã sao chép hướng dẫn.",
        "ok"
      );

      return true;
    } catch {
      notify(
        "Trình duyệt chặn clipboard. " +
        "Hãy chọn và sao chép nội dung trong hộp hướng dẫn.",
        "warn"
      );

      return false;
    }
  }

  $("arkGuideCopy").onclick = () => {
    copy(status.textContent);
  };

  // =====================================================
  // AI SETUP - ADMIN
  // =====================================================

  $("arkGuideAI").onclick = () => {
    const p = selected();

    if (!currentAdmin() || !p) {
      return notify(
        "Chỉ Admin được tạo cấu hình AI.",
        "warn"
      );
    }

    guide.close();

    $("aiPlatform")?.click();

    if ($("aiPrompt")) {
      $("aiPrompt").value = (
        `Hỗ trợ kiểm tra và soạn bản nháp OAuth2 cho ` +
        `${p.name} (${p.id}). ` +
        `Tác vụ chỉ đọc an toàn, theo tài liệu API chính thức; ` +
        `nêu scope tối thiểu, auth URL, token URL, API base, ` +
        `PKCE, lưu ý và thao tác cần kiểm tra. ` +
        `KHÔNG tạo secret, KHÔNG tự bật nền tảng.`
      );
    }

    notify(
      "Đã mở AI Setup. Kiểm tra yêu cầu rồi bấm Tạo bản nháp.",
      "info",
      6500
    );
  };

  // =====================================================
  // NHỜ AGENT CHAT HỖ TRỢ KẾT NỐI
  // =====================================================

  $("arkGuideChat").onclick = async () => {
    const p = selected();

    if (!p) {
      return notify(
        "Chưa chọn nền tảng.",
        "warn"
      );
    }

    const prompt = (
      `Hãy giúp tôi kết nối ${p.name} (${p.id}) ` +
      `vào ARK AI Connector V4. ` +
      `Dựa trên tình trạng sau, hướng dẫn từng bước ` +
      `đăng ký OAuth App, redirect URI, biến Secret ` +
      `trên Cloudflare, bật dịch vụ, tự đăng nhập ` +
      `và kiểm tra quyền. ` +
      `Không yêu cầu tôi dán Client Secret.\n\n` +
      guideText(p)
    );

    if (
      embedded &&
      embed === "index" &&
      window.parent !== window
    ) {
      window.parent.postMessage({
        type: "ARK_CONNECTION_CHAT_ASSIST",
        prompt
      }, same);

      notify(
        "Đã chuyển hướng dẫn sang Chat.",
        "ok"
      );
    }

    else if (await copy(prompt)) {
      notify(
        "Mở Chat trên ARK AI và dán prompt để nhận hỗ trợ AI.",
        "info",
        7000
      );
    }
  };

  // =====================================================
  // NÚT AI TRÊN MỖI THẺ NỀN TẢNG
  // =====================================================

  function addCardHelp() {
    const names = new Map(
      platforms().map(p => [p.name, p])
    );

    for (
      const card of document.querySelectorAll(
        "#platforms .platform"
      )
    ) {
      if (card.querySelector(".ark-help-card")) {
        continue;
      }

      const p = names.get(
        card.querySelector("h3")?.textContent
      );

      if (!p) continue;

      const acts = card.querySelector(
        ":scope > .row"
      );

      if (!acts) continue;

      const btn = document.createElement("button");

      btn.type = "button";
      btn.className = "ghost ark-help-card";
      btn.textContent = "✧ AI trợ giúp";

      btn.addEventListener(
        "click",
        () => openGuide(p.id)
      );

      acts.append(btn);
    }
  }

  const grid = $("platforms");

  if (grid) {
    new MutationObserver(addCardHelp)
      .observe(grid, { childList: true });

    addCardHelp();
  }

  // =====================================================
  // BỔ SUNG TOAST CHO CÁC TƯƠNG TÁC CÒN THIẾU
  // =====================================================

  // ARK_CONNECTION_TOAST_NOISE_REDUCTION_V3: các điều hướng, bộ lọc, đóng hộp thoại không phát toast.

  // Toast cho phần ghép Figma vốn chỉ hiện dòng chữ.
  const pairResult = $("arkFigmaResult");

  if (pairResult) {
    let previous = pairResult.textContent;

    new MutationObserver(() => {
      const next = pairResult.textContent;

      if (next === previous) return;
      previous = next;

      if (/^Lỗi:/i.test(next)) {
        notify(next, "err", 7000);
      }

      else if (/Đã ghép/i.test(next)) {
        notify(next, "ok", 5800);
      }
    }).observe(
      pairResult,
      {
        childList: true,
        characterData: true,
        subtree: true
      }
    );

    $("arkFigmaPair")?.addEventListener(
      "click",
      () => notify(
        "Đang kiểm tra mã ghép Figma…",
        "run",
        2600
      )
    );
  }

  window.addEventListener("error", event => {
    if (
      event.message &&
      event.message !== "Script error."
    ) {
      notify(
        "Lỗi giao diện kết nối: " + event.message,
        "err",
        7000
      );
    }
  });

  window.addEventListener(
    "unhandledrejection",
    event => {
      if (event.reason?.message) {
        notify(
          "Lỗi kết nối: " + event.reason.message,
          "err",
          7000
        );
      }
    }
  );
})();

// ARK_CONNECTIONS_V59_ARRAY
