// Chế độ & điều phối, tự nhận biết tin nhắn thuộc tab nào.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Chế độ & điều phối -----
  const TASK_NAME = { chat: "Chat", image: "Ảnh", video: "Video", code: "Code" };

  let loadSeq = 0, modelsReady = Promise.resolve();

  const hint = { chat: ["Trò chuyện với ARK Agent", "Hỏi đáp, phân tích file và đọc ảnh chụp màn hình. Cuộc trò chuyện tự lưu ngay trong trình duyệt của bạn.", "Tin nhắn", "Ví dụ: Đọc ảnh chụp màn hình này và cho biết lỗi gì."], image: ["Bạn muốn tạo ảnh gì?", "Mô tả ý tưởng, AI tạo ảnh bằng model tạo ảnh (hoặc vẽ vector SVG nếu bạn chọn model chat). Mô tả nhiều ảnh thì tạo đủ cả bộ, tải từng ảnh hoặc cả ZIP.", "Mô tả ảnh", "Ví dụ: Logo quán cà phê Mộc, phong cách 3D bóng bẩy, nền gradient ấm."] };

  const base = setMode;

  setMode = function (m) {
    if (m === "chat" || m === "image") { base("video"); stop(); }
    else base(m);
    ALL.forEach((n) => $("m" + n).classList.toggle("active", n.toLowerCase() === m));
    ["chat", "image"].forEach((k) => { $(k + "Opts").hidden = m !== k; $(k + "Pane").hidden = m !== k; });
    if (m === "chat" || m === "image") {
      $("videoOpts").hidden = $("vstyleBox").hidden = true; $("videoPane").hidden = true; $("codeOpts").hidden = true;
      $("chipsVideo").hidden = $("chipsCode").hidden = true;
      [$("heading").textContent, $("lead").textContent, $("promptLabel").textContent, $("prompt").placeholder] = hint[m];
      $("gen").textContent = m === "chat" ? "Gửi" : "Tạo ảnh";
    } else $("vstyleBox").hidden = m !== "video";
    mode = m;
    modelsReady = loadModels(m);
  };

  // ----- Tự nhận biết tin nhắn thuộc tab nào: hỏi đáp thì trả lời bằng chat, yêu cầu tạo ảnh/video/phim/code thì chuyển tab và làm luôn -----

  // ARK_FIGMA_EXISTING_TASK_ROUTER_V1

  const ARK_FIGMA_DOC_LINK =
    /https:\/\/(?:www\.)?figma\.com\/(?:design|file|board)\/[A-Za-z0-9_-]{8,120}/i;

  const ARK_FIGMA_EDIT_VERBS =
    /đọc|xem|sửa|chỉnh|đổi|thay|tìm|kiểm tra|phân tích|so sánh|liệt kê|xoá|xóa|layer|node|frame|component|sidebar|inspect|modify|update|edit/i;

  const ARK_FIGMA_NEW_SITE =
    /(?:tạo|thiết kế|dựng|xây)\s+(?:(?:một|bản|mẫu|các)\s+)?(?:giao diện|website|trang web|landing\s*page|mockup)\s+mới/i;

  function isFigmaExistingTask(input) {
    const text = String(input || "").trim();

    if (!text) return false;

    const hasLink = ARK_FIGMA_DOC_LINK.test(text);

    const mentionsFigma =
      /\bfigma\b/i.test(text);

    const edit =
      ARK_FIGMA_EDIT_VERBS.test(text);

    // Co link file: uu tien doc/sua file cu.
    if (hasLink) {
      return edit || !ARK_FIGMA_NEW_SITE.test(text);
    }

    // Yeu cau sua Figma da ket noi.
    if (
      mentionsFigma &&
      edit &&
      !ARK_FIGMA_NEW_SITE.test(text)
    ) {
      return true;
    }

    // Vi du: "Chinh sidebar thu 2".
    if (
      /\b(?:sidebar|side[ -]?bar|layer|component)\b/i.test(text) &&
      /sửa|chỉnh|đổi|thay|move|resize|edit/i.test(text) &&
      !ARK_FIGMA_NEW_SITE.test(text)
    ) {
      return true;
    }

    return false;
  }

  const CAT = {
    image: /\bvẽ\b|giao diện|mockup|wireframe|figma|ảnh|hình ảnh|logo|poster|banner|icon|minh h[oọ]a|tranh|avatar|sticker|\bdraw\b|image|illustration/i,
    video: /video|clip|motion|hoạt hình|\bintro\b|\breel|tiktok|shorts|animation/i,
    film: /phim|kịch bản|cảnh quay|storyboard|cốt truyện|movie|\bfilm\b/i,
    code: /\bcode\b|lập trình|script|\bhàm\b|function|\bapi\b|backend|frontend|python|solidity|smart ?contract|hợp đồng thông minh|\berc-?20\b|\berc-?721\b|\bdapp\b|hardhat|foundry|javascript|typescript|\bhtml\b|\bcss\b|react|\bsql\b|bash|powershell|\bjava\b|c#|golang|rust|\bphp\b|ứng dụng|website|trang web|landing|\bapp\b|thuật toán|debug|\bbug\b/i,
  };

  const QRE = /\?\s*$|^(làm sao|làm thế nào|tại sao|vì sao|là gì|như thế nào|giải thích|what|how|why|can you)/i;

  // Nhờ gợi ý / đề xuất / ra thêm đề (dù đề mẫu là lập trình) thì là CHAT, không phải Code. Chỉ xét dòng cuối (câu ra lệnh),
  // vì đề mẫu dán phía trên có thể chứa chữ "gợi ý", "viết chương trình", "python"... làm nhầm. Không chắc thì để AI quyết định.
  const SUGGEST = /gợi ý|đề xuất|ý tưởng|brainstorm|liệt kê|tư vấn|nghĩ (thêm|giúp)|ra (thêm )?đề|(đề|bài|đề tài) (tương tự|khác|mới)|thêm \d+ (đề|bài)|cho (tôi )?(vài|một số|\d+) (đề|ý|bài)/i;

  const BUILD = /(viết|tạo|làm|xây dựng|sinh|giải|code|lập trình)[^\n]{0,60}(code|file|chương trình|ứng dụng|\bapp\b|website|script|\bapi\b|smart ?contract|hợp đồng thông minh|\bdapp\b|\berc-?\d+\b|bằng (python|java|c#|javascript|php|go))|mỗi[^\n]{0,30}(1|một)\s*file|file riêng|từng file|tách (riêng|file|từng)|sửa lỗi|\bfix\b/i;

  const DELFILE = /(xóa|xoá|bỏ|dọn|loại bỏ|gỡ|delete|remove|clean ?up)[^\n]{0,40}(file|tệp|thư mục|folder)|(file|tệp)[^\n]{0,30}(thừa|không cần|không dùng|dư)|dọn (dự án|project|code)/i;

  let routing = false;

  async function routeIntent(prompt) {
    if (isFigmaExistingTask(prompt)) return "chat";
    const deliverable = await window.ARKChatImages?.plan(prompt, { history: conv.sides[0].h });
    if (deliverable?.intent) return deliverable.intent;
    const last = (prompt.trim().split(/\n+/).pop() || "").slice(-300);   // dòng cuối = câu ra lệnh; đề mẫu ở các dòng trên không làm nhiễu
    if (DELFILE.test(last) && !SUGGEST.test(last) && (files.length || projects.some((p) => p.files && p.files.length))) return "code";   // lệnh xóa file chỉ tab Code làm được
    if (SUGGEST.test(last) && !BUILD.test(last)) return "chat";   // khỏi hỏi AI, khỏi chuyển tab
    const cats = Object.keys(CAT).filter((k) => CAT[k].test(prompt)), q = QRE.test(prompt);
    if (!q) {
      if (mode === "chat" && !cats.length) return "chat";                              // tin nhắn thường ở tab Chat: khỏi hỏi AI
      if (mode !== "chat" && cats.length && cats.every((c) => c === mode)) return mode; // đúng chức năng của tab hiện tại
    }
    setStatus("AI đang xác định yêu cầu…");
    try {
      const d = await Promise.race([post({ mode: "route", prompt, current: mode, names: attach.map((a) => a.name), history: conv.sides[0].h.slice(-16).map(message => ({ role: message.role, text: message.text })) }), new Promise((_, no) => setTimeout(() => no(new Error("route timeout")), 8000))]);
      return d && typeof d === "object" && typeof d.intent === "string" && ["chat", "image", "video", "film", "code"].includes(d.intent) ? d.intent : mode;
    } catch { return mode; }
  }

  async function runFilmFromPrompt(prompt) {
    await fModelsP;
    $("fPicIdea").value = prompt; $("fIdea").value = prompt;
    await fPicsNew();
    if (film.pics.length && film.pics.every((p) => p.img)) {
      await fScript();
      if (film.shots.length) Toast.notify("Đã tạo ảnh và kịch bản. Bấm “Tạo phim” ở khung 3 để dựng video.", "info");
    }
  }

  async function dispatch() {
    if (routing) return;
    const prompt = $("prompt").value.trim();
    if (requireLoginOn && !hasLogin()) { openLogin("Vui lòng đăng nhập Google để gửi câu hỏi và tạo nội dung."); return; }   // chặn sớm: một thông báo duy nhất
    if (mode === "chat" && typeof window.ARKChatImages?.plan !== "function") { setStatus("Chat chưa tải đủ bộ xử lý yêu cầu. Hãy tải lại trang rồi gửi lại; chưa gọi model.", true); return; }

    // ARK_FIGMA_EXISTING_TASK_DISPATCH_V1

    const figmaExistingTask =
      isFigmaExistingTask(prompt);

    if (
      figmaExistingTask &&
      mode !== "chat"
    ) {
      setMode("chat");

      Toast.notify(
        "Đã chuyển sang Chat/Agent để sửa file Figma hiện có, không tạo giao diện mới.",
        "info"
      );

      await modelsReady;
    }

    if (
      figmaExistingTask &&
      $("webOn") &&
      !$("webOn").checked
    ) {
      Toast.notify(
        "Hãy bật công cụ/Web trong Chat để Agent có thể dùng figma_read và figma_edit.",
        "warn"
      );

      $("webOn").focus();
      return;
    }

    let target = mode;
    if (prompt && mode === "chat" && !figmaExistingTask) {   // chỉ tự định tuyến từ tab Chat; đang ở Code/Ảnh/Video thì giữ đúng tab người dùng đã chọn
      routing = true; $("gen").disabled = true;
      try { target = await routeIntent(prompt); } catch { target = mode; } finally { routing = false; $("gen").disabled = false; }
    }
    let deliverable = null;
    try { deliverable = prompt ? await window.ARKChatImages?.plan(prompt, { history: conv.sides[0].h }) : null; }
    catch { setStatus("Chưa tải được bộ nhận dạng yêu cầu. Hãy tải lại trang rồi gửi lại.", true); return; }
    // Ảnh và bài viết có ảnh được thực hiện tại Chat, cùng lịch sử và gói tải về.
    const inlineImage = mode === "chat" && target === "image" && !deliverable?.ui;
    if (inlineImage) target = "chat";
    if (target !== mode) {
      setMode(target);
      Toast.notify(target === "chat" ? "Đã chuyển sang tab Chat để trả lời" : `Đã chuyển sang tab ${target === "film" ? "Phim" : TASK_NAME[target]} để thực hiện`, "info");
      await modelsReady;
    }
    if (target === "image" && deliverable?.ui && $("imgKind").value !== "ui") {
      await window.__setKind("ui");
      Toast.notify("Đã chuyển sang chế độ thiết kế giao diện", "info");
    }
    if (target === "image" && deliverable?.image && $("imgKind").value === "ui") await window.__setKind("img");
    if (target === "film") return runFilmFromPrompt(prompt);
    if (window.__histDetach) window.__histDetach(target);
    if (target === "chat") genChat({ imageRequested: inlineImage });
    else ({ image: genImage, code: genCode, video: genVideo })[target]();
    // Các hàm gen* đã đọc prompt ngay dòng đầu (trước await) nên xoá ô nhập ở đây là an toàn; prompt vẫn được lưu trong lịch sử
    if (prompt && target !== "chat" && target !== "film") { lastPrompt[target] = prompt; $("prompt").value = ""; }
  }

  ALL.forEach((n) => $("m" + n).addEventListener("click", () => setMode(n.toLowerCase())));

  // ↻ Tạo lại: chạy lại yêu cầu gần nhất của tab hiện tại (Chat: hỏi lại câu cuối; Ảnh/Video/Code: dùng lại đúng yêu cầu cũ)
  $("regenBtn").addEventListener("click", () => {
    if ($("workspace").classList.contains("busy")) return;
    if (mode === "chat") {
      const h = conv.sides[0].h; let i = h.length - 1; while (i >= 0 && h[i].role !== "user") i--;
      if (i < 0) return Toast.notify("Chưa có câu hỏi nào để trả lời lại.", "info");
      return chatRewind(i, true);
    }
    const p = (lastPrompt[mode] || $("prompt").value.trim() || "").trim();
    if (!p) return Toast.notify("Chưa có yêu cầu nào để tạo lại. Hãy nhập yêu cầu rồi bấm tạo.", "info");
    $("prompt").value = p; $("gen").click();
  });
