// Chế độ sáng/tối, gợi ý, phím tắt, trạng thái bận.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ---------- Giao diện: chế độ sáng/tối, gợi ý, phím tắt ----------
  const COPY = {
    video: ["Bạn muốn dựng video gì?", "Mô tả ý tưởng, AI dựng thành video. Chọn model tạo ra video, hoặc dựng chuyển động ngay trong trình duyệt.", "Mô tả video"],
    code: ["Bạn cần viết code gì?", "AI viết code theo đúng cách chia file bạn muốn. Xem trước, sao chép hoặc tải về dạng ZIP.", "Yêu cầu"],
  };

  function revealWork() {
    if (matchMedia("(max-width: 900px)").matches) $("workspace").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  let runCtl = null;   // điều khiển cho lượt đang làm; bấm tạm dừng sẽ huỷ yêu cầu đang chạy

  function setBusy(b) {
    runCtl = b ? new AbortController() : null;
    if ($("regenBtn")) $("regenBtn").hidden = b;
    $("pauseBtn").hidden = !b; $("pauseBtn").disabled = false; $("pauseBtn").textContent = "⏸ Tạm dừng";
    $("gen").disabled = b;
    $("gen").classList.toggle("loading", b);
    $("workspace").classList.toggle("busy", b);
    Toast.busy("main", b);
  }

  function flash(btn, text) {
    const l = btn.querySelector(".lbl");
    const old = l.textContent;
    l.textContent = text; // ARK_TOAST_V11: nhãn nút, KHÔNG phát thêm toast
    setTimeout(() => (l.textContent = old), 1500);
  }

  function seek(t) {
    const was = playing;
    if (was) stop();
    offset = clamp(t, 0, total);
    draw(offset);
    if (was) start();
  }

  $("theme").addEventListener("click", () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    const next = dark ? "light" : "dark";
    const applyTheme = () => { root.dataset.theme = next; };
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.add("vt"); document.startViewTransition(applyTheme).finished.finally(() => root.classList.remove("vt"));
    } else applyTheme();
    try { localStorage.setItem("ptv_theme", next); } catch {}
    Toast.notify(next === "dark" ? "Đã chuyển sang giao diện tối" : "Đã chuyển sang giao diện sáng", "info");
  });

  document.querySelectorAll(".chip").forEach((b) =>
    b.addEventListener("click", () => { $("prompt").value = b.dataset.text; $("prompt").focus(); })
  );

  $("prompt").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); $("gen").click(); }   // Enter = gửi, Shift+Enter = xuống dòng
  });

  // Vẽ lại khung hình khi font đã tải xong (canvas cần font để vẽ chữ đúng)
  if (document.fonts) document.fonts.ready.then(() => { if (script && !playing) draw(offset); });
