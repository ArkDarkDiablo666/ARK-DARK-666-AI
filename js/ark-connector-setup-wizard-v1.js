/* ARK CONNECTOR SETUP WIZARD V1 - Admin-only, no writes and no browser-side secrets */
(() => {
  "use strict";
  if (window.ARKConnectorSetupWizardV1) return;
  const qs = new URLSearchParams(location.search);
  if (qs.get("embed") !== "admin") return;
  const $ = id => document.getElementById(id);
  const make = (tag, cls = "", content = null) => {
    const el = document.createElement(tag); if (cls) el.className = cls;
    if (content !== null) el.textContent = String(content); return el;
  };
  const STEPS = ["Tổng quan", "Đăng ký OAuth", "Cloudflare Secrets", "Adapter & API", "Kiểm tra thực tế"];
  const state = { list: [], selected: "", step: 0, filter: "", loaded: false, checking: false, live: new Map() };
  const notify = (message, type = "info") => {
    if (typeof window.ARKConnNotify === "function") window.ARKConnNotify(message, type);
    else if (typeof window.ARKConnToast === "function") window.ARKConnToast(message, type);
    else console.log("[ARK connector wizard]", message);
  };
  function btn(label, onClick, primary = false) {
    const b = make("button", "csw-btn" + (primary ? " primary" : ""), label);
    b.type = "button"; if (onClick) b.addEventListener("click", onClick); return b;
  }
  const dot = kind => make("span", "csw-dot " + kind);
  const tile = (title, value, kind) => {
    const t = make("div", "csw-tile"); const head = make("small", "", title);
    const body = make("strong"); body.append(dot(kind), document.createTextNode(value)); t.append(head, body); return t;
  };
  const para = (content, cls = "csw-line") => make("p", cls, content);
  const labelValue = (parent, label, value) => {
    parent.append(make("div", "csw-label", label), make("div", "csw-value", value || "Chưa cấu hình"));
  };
  const selected = () => state.list.find(p => p.id === state.selected) || null;
  const group = key => key && key.id ? key.id : "";
  function safeHref(url) {
    try { const u = new URL(url); return u.protocol === "https:" ? u.href : ""; } catch { return ""; }
  }
  function externalLink(parent, url, label) {
    const href = safeHref(url); if (!href) return;
    const a = make("a", "", label); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; parent.append(a);
  }
  function copy(text) {
    navigator.clipboard.writeText(String(text)).then(() => notify("Đã sao chép nội dung.", "ok"))
      .catch(() => notify("Không sao chép được; hãy chọn nội dung thủ công.", "warn"));
  }
  const rows = () => {
    const q = state.filter.toLocaleLowerCase("vi").trim();
    return state.list.filter(p => !q || [p.name, p.id, p.category, p.family]
      .join(" ").toLocaleLowerCase("vi").includes(q));
  };
  function renderList() {
    const box = $("arkCswList"); if (!box) return;
    box.replaceChildren();
    for (const p of rows()) {
      const b = make("button", "csw-item"); b.type = "button";
      b.setAttribute("aria-selected", String(p.id === state.selected));
      b.append(make("span", "", p.name), make("small", "", p.id + " · " +
        (p.adapter.declared ? (p.oauthConfigured ? "Có cấu hình OAuth" : "Cần Secrets") : "Chưa có adapter")));
      b.onclick = () => { state.selected = p.id; renderList(); renderBody(); }; box.append(b);
    }
    if (!box.children.length) box.append(para("Không tìm thấy nền tảng phù hợp."));
  }
  function banner(parent, text) { parent.append(para(text)); }
  function actions(parent, ...controls) { const row = make("div", "csw-actions"); row.append(...controls); parent.append(row); }
  function counts(parent) {
    const summary = make("div", "csw-summary");
    const N = state.list.length;
    summary.append(
      tile("Trong danh mục", N + " nền tảng", "good"),
      tile("OAuth đã cấu hình", state.list.filter(p => p.oauthConfigured).length + "/" + N, "good"),
      tile("Có adapter khai báo", state.list.filter(p => p.adapter.declared).length + "/" + N, "warn"),
      tile("Đã thử API phiên này", [...state.live.values()].filter(v => v === "passed").length + "/" + N, "warn")
    ); parent.append(summary);
  }
  function stageZero(parent, p) {
    counts(parent);
    const summary = make("div", "csw-summary");
    const live = state.live.get(p.id);
    summary.append(
      tile("1. Danh mục", "Đã khai báo", "good"),
      tile("2. OAuth", p.oauthConfigured ? "Đủ cấu hình cơ bản" : "Chưa đủ", p.oauthConfigured ? "good" : "missing"),
      tile("3. Adapter", p.adapter.declared ? "Đã khai báo" : "Chưa có", p.adapter.declared ? "good" : "missing"),
      tile("4. Kết nối", live === "passed" ? "Đã thử đọc thành công" : live === "failed" ? "Thử đọc thất bại" : p.hasStoredConnection ? "Có bản ghi, chưa thử" : "Chưa kiểm tra", live === "passed" ? "good" : "warn")
    ); parent.append(summary);
    banner(parent, "Bật trong Admin: " + (p.enabled ? "Có" : "Không") + " · Ẩn khỏi người dùng: " + (p.hidden ? "Có" : "Không"));
    banner(parent, "Trạng thái 'có adapter' chỉ xác nhận mã cấu hình. 'Có bản ghi kết nối' không chứng minh token còn hợp lệ.");
    if (p.note) banner(parent, "Lưu ý: " + p.note);
  }
  function stageOAuth(parent, p) {
    banner(parent, "Tạo ứng dụng OAuth trên trang chính thức của nhà cung cấp và đăng ký Redirect URI đúng với adapter.");
    const c = make("div", "csw-actions");
    externalLink(c, p.docsUrl, "Mở trang Developer / OAuth App"); parent.append(c);
    if (!p.docsUrl) banner(parent, "Chưa có liên kết Developer đã xác minh cho nền tảng này; hãy đối chiếu tài liệu chính thức.");
    labelValue(parent, "Redirect URI (sao chép nguyên văn)", p.redirectUri);
    actions(parent, btn("Sao chép Redirect URI", () => copy(p.redirectUri)));
    labelValue(parent, "Authorization URL", p.authUrl);
    labelValue(parent, "Token URL", p.tokenUrl);
    labelValue(parent, "API Base", p.apiBase);
    labelValue(parent, "Scopes đang cấu hình", p.scopes || "Chưa khai báo hoặc nhà cung cấp có cơ chế riêng");
    if (/gmail\.send|file_comments:write|\/auth\/documents(?:\s|$)/i.test(p.scopes || "")) banner(parent, "Các scopes có thể bao gồm quyền ghi. Chỉ yêu cầu những quyền thực sự cần thiết và giữ thao tác ghi phía ARK AI trong quy trình phê duyệt.");
    banner(parent, "Không tự cấp thêm scopes hay đăng ký OAuth App. Đối với Google, một OAuth Web Client có thể dùng chung, nhưng các scopes/API phải được phép riêng.");
  }
  function stageSecrets(parent, p) {
    const ids = p.credentials.id || [], secrets = p.credentials.secret || [];
    banner(parent, "Các trạng thái sau được kiểm tra ở Pages Functions thông qua env. Trình duyệt không nhận giá trị Client Secret và cũng không biết biến đã bật Encrypt hay chưa.");
    for (const entry of [
      { names: ids, label: "Client ID" , present: p.credentials.idPresent },
      { names: secrets, label: "Client Secret", present: p.credentials.secretPresent }
    ]) {
      labelValue(parent, entry.label + " · " + (entry.present ? "Có giá trị" : "Thiếu"), entry.names.join(" hoặc "));
      const key = entry.names[0];
      const command = `npx wrangler pages secret put ${key} --project-name ark-dark-666-ai`;
      actions(parent, btn("Copy tên biến", () => copy(key)), btn("Copy lệnh Wrangler", () => copy(command)));
    }
    labelValue(parent, "Khóa mã hóa CONNECT_ENCRYPTION_KEY · " + (p.credentials.encryptionFormatValid ? "Hợp lệ (32 bytes)" : p.credentials.encryptionPresent ? "Sai định dạng/độ dài" : "Thiếu"), "CONNECT_ENCRYPTION_KEY");
    actions(parent, btn("Copy tên khóa mã hóa", () => copy("CONNECT_ENCRYPTION_KEY")));
    const links = make("div", "csw-actions"); externalLink(links, "https://dash.cloudflare.com/", "Cloudflare → Workers & Pages → Settings → Variables and Secrets"); parent.append(links);
    banner(parent, "Chọn Production và Encrypt cho Secret. Sau khi cập nhật Secret, deploy lại ứng dụng. Không gửi Secret lên Chat hay nhập vào ô cấu hình trình duyệt. KHÔNG tạo lại khóa CONNECT_ENCRYPTION_KEY đã sử dụng để mã hóa token cũ.");
    if (p.family === "Google") banner(parent, "Nhóm Google dùng GOOGLE_CONNECT_CLIENT_ID và GOOGLE_CONNECT_CLIENT_SECRET trong adapter mới; các nền tảng chưa có adapter vẫn chưa thể dùng chỉ nhờ cặp Secret này.");
  }
  function goToCard(p) {
    const modal = $("arkCswDialog"); modal.close();
    const input = $("search"), selector = $("filter");
    if (selector) { selector.value = p.hidden ? "hidden" : ""; selector.dispatchEvent(new Event("change", { bubbles: true })); }
    if (input) { input.value = p.id; input.dispatchEvent(new Event("input", { bubbles: true })); }
    $("platforms")?.scrollIntoView({ behavior: "smooth", block: "center" });
    notify("Đã lọc tới " + p.name + ". Chọn Thiết lập trên thẻ để sửa manifest.", "info");
  }
  function stageAdapter(parent, p) {
    labelValue(parent, "Loại tích hợp / Nguồn", p.integration + " / " + p.source + " / " + p.status);
    banner(parent, p.adapter.reason);
    labelValue(parent, "Thao tác API đọc hiện có", p.operations.length ? p.operations.map(op => op.id + " · " + op.label + " (" + op.method + ")").join("\n") : "Chưa có thao tác đọc được khai báo");
    banner(parent, "Các nền tảng trong catalog chưa chắc có adapter. Không tự bật hoặc duyệt manifest AI trước khi xác minh URL, scopes và an toàn của từng thao tác.");
    actions(parent, btn("Đi tới thẻ nền tảng / Thiết lập", () => goToCard(p), true));
  }
  async function refresh() {
    if (state.checking) return; state.checking = true;
    try {
      const r = await fetch("/api/admin/connector-setup", { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !Array.isArray(data.platforms)) throw new Error(data.error || "HTTP " + r.status);
      state.list = data.platforms;
      // A previous test cannot certify a changed OAuth configuration or token.
      state.live.clear();
      if (!state.list.some(p => p.id === state.selected)) state.selected = state.list[0]?.id || "";
      state.loaded = true;
      renderList(); renderBody();
      $("arkCswCount").textContent = state.list.length + " nền tảng · báo cáo chỉ đọc";
      return true;
    } catch (e) {
      $("arkCswCount").textContent = "Không tải được cấu hình";
      notify("Không tải được trạng thái connector: " + e.message, "err");
      return false;
    } finally { state.checking = false; }
  }
  async function tryRead(p) {
    if (!p.adapter.declared || !p.oauthConfigured) return notify("Chưa đủ adapter/OAuth để thử API thực tế.", "warn");
    if (!p.hasStoredConnection) return notify("Admin chưa kết nối tài khoản OAuth riêng với nền tảng này.", "warn");
    const raw = {};
    const op = p.integration === "oauth2" ? p.operations[0] : null;
    const fields = $("arkCswParams");
    for (const input of fields?.querySelectorAll("[data-param]") || []) {
      if (!input.value.trim()) return notify("Cần nhập " + input.dataset.param + " trước khi thử.", "warn");
      raw[input.dataset.param] = input.value.trim();
    }
    notify("Đang kiểm tra API đọc của " + p.name + "…", "run");
    try {
      const response = await fetch("/api/admin/connector-setup", { method: "POST", credentials: "same-origin",
        cache: "no-store", headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: p.id, operation: op?.id || "", params: raw }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || "HTTP " + response.status);
      state.live.set(p.id, "passed");
      notify("API đọc đã phản hồi thành công cho " + p.name, "ok");
    } catch (e) { state.live.set(p.id, "failed"); notify("Không đọc thử được: " + e.message, "err"); }
    renderBody();
  }

  function stageVerify(parent, p) {
    banner(parent, "Bước 1: Kiểm tra cục bộ cấu hình OAuth/adapter và sự hiện diện của biến Cloudflare. Không gọi ra nhà cung cấp.");
    actions(parent, btn("Làm mới trạng thái cấu hình", () => { refresh().then(ok => { if (ok) notify("Đã kiểm tra lại cấu hình server.", "ok"); }); }, true));
    banner(parent, "Bước 2: Tài khoản Admin tự kết nối OAuth (không truy cập tài khoản của user khác). Bước 3: Thử API đọc thông qua cookie Admin; backend chỉ trả trạng thái, không trả nội dung đọc.");
    labelValue(parent, "Tình trạng xác thực", p.hasStoredConnection ? "Có bản ghi token cho tài khoản Admin; chưa xác minh còn hiệu lực" : "Chưa có bản ghi kết nối cho tài khoản Admin");
    const paramsBox = make("div", "csw-actions"); paramsBox.id = "arkCswParams";
    const op = p.integration === "oauth2" ? p.operations[0] : null;
    const paramNames = p.integration === "native" && p.id === "figma"
      ? ["fileKey"] : (op?.params || []);
    for (const name of paramNames) {
      const wrap = make("label", "csw-line", name + ": ");
      const input = make("input"); input.type = "text"; input.dataset.param = name;
      input.maxLength = 300; input.placeholder = "Giá trị " + name;
      wrap.append(input); paramsBox.append(wrap);
    }
    if (paramNames.length) parent.append(paramsBox);
    const live = state.live.get(p.id);
    labelValue(parent, "Kết quả thử trong phiên này", live === "passed" ? "Đọc thành công (không lưu trạng thái vào D1)" : live === "failed" ? "Lần thử gần nhất thất bại" : "Chưa có lần thử API thành công");
    actions(parent, btn("Kiểm tra kết nối thật (chỉ đọc)", () => tryRead(p), true), btn("Tới nền tảng để kết nối", () => goToCard(p)));
    banner(parent, "Nút này chỉ thử token của tài khoản Admin đã kết nối. Không gửi dữ liệu đọc về trình duyệt. Nếu chưa có adapter/API đọc, không thể kết luận kết nối hoạt động.");
  }
  function renderBody() {
    const p = selected(), body = $("arkCswBody"); if (!body) return;
    body.replaceChildren();
    const steps = $("arkCswSteps"); steps.replaceChildren();
    STEPS.forEach((title, i) => {
      const button = btn((i + 1) + ". " + title, () => { state.step = i; renderBody(); });
      button.className = "csw-step"; button.setAttribute("aria-current", String(i === state.step)); steps.append(button);
    });
    if (!p) { body.append(para("Chưa tải được dữ liệu danh mục; hãy kiểm tra phiên Admin và D1.")); return; }
    body.append(make("h2", "", p.name), para(p.category + " · " + p.id + " · " + p.family));
    [stageZero, stageOAuth, stageSecrets, stageAdapter, stageVerify][state.step](body, p);
    $("arkCswPrev").disabled = state.step === 0;
    $("arkCswNext").disabled = state.step === STEPS.length - 1;
    $("arkCswNext").textContent = state.step === STEPS.length - 1 ? "Hoàn thành" : "Bước tiếp";
  }
  function init() {
    if ($("arkCswDialog")) return;
    const hero = document.querySelector("section.hero .row"); if (!hero) return;
    const trigger = btn("Thiết lập OAuth / Adapter", () => { $("arkCswDialog").showModal(); refresh(); });
    trigger.id = "arkCswOpen"; trigger.hidden = true; hero.prepend(trigger);
    const dialog = make("dialog"); dialog.id = "arkCswDialog";
    const top = make("div", "csw-top");
    const heading = make("div"); heading.append(make("h2", "csw-title", "Hướng dẫn cấu hình kết nối"), make("p", "csw-subtitle", "5 bước · danh mục thực · không hiển thị Secret và không tự bật nền tảng"));
    const close = btn("Đóng ✕", () => dialog.close()); top.append(heading, close);
    const layout = make("div", "csw-layout"); const aside = make("aside", "csw-aside");
    const search = make("input", "csw-search"); search.id = "arkCswSearch"; search.type = "search"; search.placeholder = "Tìm trong các nền tảng…";
    search.oninput = () => { state.filter = search.value; renderList(); };
    const list = make("div", "csw-list"); list.id = "arkCswList"; aside.append(search, list);
    const main = make("div", "csw-main"); const steps = make("div", "csw-steps"); steps.id = "arkCswSteps";
    const body = make("div", "csw-body"); body.id = "arkCswBody";
    const footer = make("div", "csw-footer");
    const summary = make("small", "csw-msg", "Đang kiểm tra quyền Admin…"); summary.id = "arkCswCount";
    const navigation = make("div", "csw-actions");
    const prev = btn("Bước trước", () => { state.step = Math.max(0, state.step - 1); renderBody(); }); prev.id = "arkCswPrev";
    const next = btn("Bước tiếp", () => { state.step = Math.min(STEPS.length - 1, state.step + 1); renderBody(); }, true); next.id = "arkCswNext";
    navigation.append(prev, next); footer.append(summary, navigation);
    main.append(steps, body, footer); layout.append(aside, main); dialog.append(top, layout); document.body.append(dialog);
    const enable = () => { trigger.hidden = !window.ARKConnector?.admin; };
    window.addEventListener("ark:catalog", enable);
    enable();
    // Show control only when server verifies Admin cookie, not on localStorage/UI flags alone.
    fetch("/api/admin/connector-setup?probe=1", { credentials: "same-origin", cache: "no-store" }).then(r => {
      trigger.hidden = !r.ok;
    }).catch(() => { trigger.hidden = true; });
    window.ARKConnectorSetupWizardV1 = { open: () => { dialog.showModal(); return refresh(); }, refresh };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true }); else init();
})();
