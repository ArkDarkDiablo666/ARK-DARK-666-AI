(() => {
  const section = document.createElement(
    "section"
  );

  section.className = "card";
  section.style.marginTop = "18px";

  section.innerHTML = `
    <h2>Chỉnh sửa trực tiếp bằng Figma Plugin</h2>

    <p class="msg">
      Mở file thiết kế trong Figma và chạy
      ARK AI Figma Editor để lấy mã ghép.
    </p>

    <div class="row" style="margin-top:10px">
      <input
        id="arkFigmaPin"
        placeholder="Mã ghép 12 ký tự"
        maxlength="12"
        style="flex:1;min-width:150px"
      >

      <input
        id="arkFigmaLink"
        placeholder="https://www.figma.com/design/..."
        style="flex:3;min-width:240px"
      >

      <button id="arkFigmaPair" type="button">
        Ghép file Figma
      </button>
    </div>

    <p
      id="arkFigmaResult"
      class="msg"
      style="margin-top:9px"
      role="status"
    ></p>
  `;

  const container =
    document.querySelector(".wrap") ||
    document.body;

  container.append(section);

  const $ = id =>
    document.getElementById(id);

  $("arkFigmaPair").onclick = async () => {
    const button = $("arkFigmaPair");
    button.disabled = true;

    try {
      const token = window.ARKConnGetToken?.() || ""; // ARK_FIGMA_BRIDGE_SCOPED_V8

      if (!token) {
        throw Error(
          "Hãy đăng nhập ARK AI trước."
        );
      }

      const response = await fetch(
        "/api/figma-bridge",
        {
          method: "POST",

          headers: {
            "content-type": "application/json",
            "x-google-id": token
          },

          body: JSON.stringify({
            op: "claim",
            code: $("arkFigmaPin").value.trim(),
            url: $("arkFigmaLink").value.trim()
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw Error(
          result.error ||
          "HTTP " + response.status
        );
      }

      $("arkFigmaResult").textContent =
        "Đã ghép tài khoản và file. " +
        "Giữ plugin mở trong Figma, " +
        "sau đó gửi lệnh chỉnh sửa trong Chat.";

    } catch (error) {
      $("arkFigmaResult").textContent =
        "Lỗi: " + error.message;
    } finally {
      button.disabled = false;
    }
  };
})();
