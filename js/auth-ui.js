// Đăng nhập Google (OAuth) và bật/tắt tab do admin quyết định.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Đăng nhập Google (OAuth). Nút của mình mở cửa sổ Google trực tiếp, không phụ thuộc iframe -----
  // Thay __GOOGLE_CLIENT_ID__ bằng Client ID trong Google Cloud Console.
  // Khi REQUIRE_LOGIN=1 (đọc từ /api/settings), người chưa đăng nhập bấm gửi sẽ được chuyển tới màn hình đăng nhập.
  const GOOGLE_CLIENT_ID = "448151722978-3nugobnvs31ha8b3qhpupqq325eh8lpc.apps.googleusercontent.com";

  const G_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>';

  let requireLoginOn = false, gInit = false, tokenClient = null;

  const gUser = () => {
    // ARK_ADMIN_SUITE_FIX_20261201
    if(window.ARKSuiteSession)return window.ARKSuiteSession.user;
    try {
      if (Date.now() > Number(localStorage.getItem("ptv_gexp") || 0)) return null;   // phiên đã hết hạn
      return JSON.parse(localStorage.getItem("ptv_guser") || "null");
    } catch { return null; }
  };

  const hasLogin = () => (window.ARKSuiteSession ? !!window.ARKSuiteSession.user : (!!localStorage.getItem("ptv_gid") && !!gUser()));

  const clearLogin = () => { ["ptv_gid", "ptv_gexp", "ptv_guser"].forEach((k) => localStorage.removeItem(k)); };

  function closeLogin() { $("loginOv").hidden = true; }

  function openLogin(msg) {
    if(window.ARKSuiteSession){window.ARKSuiteSession.refresh().then(u=>{if(!u)window.ARKSuiteSession.warn();});return;}
    const text = msg || "Dùng tài khoản Google để gửi câu hỏi và tạo nội dung.";
    $("loginOvMsg").textContent = text;
    if ($("loginOv").hidden) Toast.notify(text, "warn");   // hộp đã mở thì chỉ cập nhật chữ, không bắn thêm toast trùng
    $("loginOv").hidden = false;
    const box = $("gLoginBtn"); box.textContent = "";
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "lg-fake";
    btn.innerHTML = G_SVG + "<span>Đăng nhập bằng Google</span>";
    btn.addEventListener("click", startGoogleLogin);
    box.appendChild(btn);
  }

  function startGoogleLogin() {
    if (!tokenClient) {
      Toast.notify(GOOGLE_CLIENT_ID.startsWith("__") ? "Chưa cấu hình đăng nhập Google (thiếu GOOGLE_CLIENT_ID)." : "Dịch vụ đăng nhập Google chưa sẵn sàng, thử lại sau vài giây.", "err");
      return;
    }
    Toast.notify("Đang mở cửa sổ đăng nhập Google…", "info");
    /* ARK_BUNDLE_LOGIN_V11 */((/ARKWebViewV(\d+)\/(?:admin|user)/.test(navigator.userAgent))?{requestAccessToken:()=>location.assign('/ark-app-start-v'+navigator.userAgent.match(/ARKWebViewV(\d+)\//)[1])}:tokenClient).requestAccessToken({ prompt: "select_account" });
  }

  async function onGoogleToken(resp) {
    if (!resp || resp.error) {
      Toast.notify("Đăng nhập chưa hoàn tất" + (resp && resp.error ? " (" + resp.error + ")" : "") + ", vui lòng thử lại.", "err");
      return;
    }
    Toast.notify("Đang xác thực tài khoản Google…", "info");
    try {
      const r = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: "Bearer " + resp.access_token } });
      if (!r.ok) throw new Error("userinfo");
      const p = await r.json();
      localStorage.setItem("ptv_gid", resp.access_token);
      localStorage.setItem("ptv_gexp", String(Date.now() + (Number(resp.expires_in) || 3600) * 1000));
      localStorage.setItem("ptv_guser", JSON.stringify({ email: p.email, name: p.name || p.email, picture: p.picture || "" })); // ARK_MEMORY_LOGIN_EVENT_V13
      window.dispatchEvent(new Event("ark:login"));
      closeLogin(); renderAcct();
      Toast.notify(`Đăng nhập thành công: ${p.name || p.email}`, "ok");
    } catch {
      Toast.notify("Không xác thực được tài khoản Google, vui lòng thử lại.", "err");
    }
  }

  const signOutGoogle = () => { clearLogin(); window.dispatchEvent(new Event("ark:logout")); renderAcct(); Toast.notify("Đã đăng xuất.", "info"); };

  function onAuthExpired() {
    if(window.ARKSuiteSession){window.ARKSuiteSession.expired();return;}
    clearLogin(); renderAcct();
    openLogin("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  }

  // Lệnh tạo nội dung đi qua đây: chặn khi chưa đăng nhập, xử lý khi phiên hết hạn
  async function fetchGen(url, init) {
    if(window.ARKSuiteSession && !await window.ARKSuiteSession.refresh())throw new Error(window.ARKSuiteSession.warn());
    if (requireLoginOn && !hasLogin()) {
      openLogin("Vui lòng đăng nhập Google để gửi câu hỏi và tạo nội dung.");
      throw new Error("Cần đăng nhập Google để tiếp tục.");
    }
    const r = await fetch(url, init);
    if (r.status === 401 && requireLoginOn) { onAuthExpired(); throw new Error("Phiên đăng nhập đã hết hạn."); }
    return r;
  }

  function renderAcct() {
    const box = $("acct");
    if (!box) return;
    box.textContent = "";
    const u = gUser();
    if (u) {
      const chip = document.createElement("div"); chip.className = "chip";
      const av = document.createElement("span"); av.className = "av"; av.textContent = (u.name || u.email || "?").trim().charAt(0).toUpperCase();
      const who = document.createElement("span"); who.className = "who"; who.textContent = u.name; who.title = u.email;
      const out = document.createElement("button"); out.type = "button"; out.className = "out"; out.textContent = "Đăng xuất";
      out.addEventListener("click", signOutGoogle);
      chip.append(av, who, out);
      box.appendChild(chip);
    } else {
      const wrap = document.createElement("button"); wrap.type = "button"; wrap.className = "gwrap";
      wrap.innerHTML = G_SVG.replace('width="18" height="18"', 'width="16" height="16"') + "<span>Đăng nhập</span>";
      wrap.addEventListener("click", () => (gInit ? startGoogleLogin() : openLogin()));
      box.appendChild(wrap);
    }
  }

  const initGoogle = () => {
    if (GOOGLE_CLIENT_ID.startsWith("__")) return;
    if (!window.google || !google.accounts || !google.accounts.oauth2) return setTimeout(initGoogle, 300);
    tokenClient = google.accounts.oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: "openid email profile", callback: onGoogleToken });
    gInit = true;
    renderAcct();
  };

  renderAcct();   // nút hiện ngay; Google tải xong thì nút dùng được

  initGoogle();

  $("loginLater").addEventListener("click", closeLogin);

  $("loginOv").addEventListener("click", (e) => { if (e.target.id === "loginOv") closeLogin(); });

  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("loginOv").hidden) closeLogin(); });

  // ----- Bật/tắt tab do admin quyết định: đọc từ máy chủ, áp dụng cho mọi người dùng -----
  const TAB_KEYS = ["chat", "image", "video", "code", "film"];

  const TAB_BTN = { chat: "mChat", image: "mImage", video: "mVideo", code: "mCode", film: "mFilm" };

  // ARK_PUBLIC_TABS_V15_20261117
  let tabPref = {chat:true,image:true,video:false,code:true,film:false};

  // ARK_ADMIN_REAL_MODE_V3_20261117: only the server-confirmed iframe skips User tab visibility.
  // Even if an admin cookie exists, the normal Index page follows User settings.
  // Admin bypass is allowed only in an explicit, server-verified same-origin iframe.
  const tabOn = (k) => {
    let iframe=false;
    try{iframe=window.parent!==window&&new URLSearchParams(location.search).get('ark_admin_embed')==='1'&&window.parent.location.origin===location.origin;}catch(_){iframe=false;}
    if(iframe&&document.documentElement.dataset.arkAdminSessionVerified==='1')return true;
    const policy=window.ARKUserTabPolicyV2;
    const policyAllows=!policy||!policy.loaded||policy.tabs?.[k]!==false;
    return !!tabPref[k]&&policyAllows;
  };

  const visibleTabs = () => TAB_KEYS.filter(tabOn);

  const applyTabs = () => {
    TAB_KEYS.forEach((k) => { $(TAB_BTN[k]).hidden = !tabOn(k); });
    const policy=window.ARKUserTabPolicyV2;
    const extra=['connections','documents','data','marketing','audio','research','library'].filter(k=>policy?.tabs?.[k]===true);
    $("modeMenu").hidden = visibleTabs().length+extra.length <= 1;
  };

  applyTabs();

  // The legacy auth-ui preferences are separate from ark-user-tabs-policy-v2.
  // Recompute them after a real server-side Admin confirmation.
  document.addEventListener('ark-admin-embed-ready', () => applyTabs());
  document.addEventListener('ark-user-tabs-updated', () => applyTabs());
  document.addEventListener('ark-admin-embed-denied', () => {
    applyTabs();
    if (!tabOn(mode)) setMode(visibleTabs()[0] || 'chat');
  });

  fetch("/api/settings", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && d.tabs) tabPref = { ...tabPref, ...d.tabs };
      requireLoginOn = !!(d && d.requireLogin);
      if (!visibleTabs().length) tabPref.chat = true;   // luôn còn ít nhất một tab
      applyTabs();
      if (!tabOn(mode)) setMode(visibleTabs()[0]);
    })
    .catch(() => {});

  let startTab = "chat";

  try { const t = localStorage.getItem("ptv_tab"); if (["chat", "image", "video", "code", "film"].includes(t)) startTab = t; } catch {}

  setMode(startTab);

/* ARK_WEBVIEW_V6 */

/* ARK_WEBVIEW_V7 */

/* ARK_WEBVIEW_V9 */
