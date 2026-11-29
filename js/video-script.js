// Xuất / nhập kịch bản video.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ---------- Xuất / nhập kịch bản video ----------
  $("expJson").addEventListener("click", () => {
    if (script) saveBlob(new Blob([JSON.stringify(script, null, 2)], { type: "application/json" }), `kich-ban-${Date.now()}.json`);
  });

  $("impJson").addEventListener("click", () => $("impFile").click());

  $("impFile").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data.scenes) || !data.scenes.length) throw new Error("File không có cảnh nào");
      stop();
      loadScript(data, $("aspect").value);
      setStatus("Đã mở kịch bản từ file.");
    } catch (err) {
      setStatus("Không đọc được file: " + err.message, true);
    }
  });
