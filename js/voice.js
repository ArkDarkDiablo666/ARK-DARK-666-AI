// Nhập bằng giọng nói.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // ----- Nhập bằng giọng nói (Web Speech API, tiếng Việt) -----
  (() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition, b = $("mic"), st = $("micSt");
    if (!SR) { b.hidden = true; return; }
    let rec = null, base = "";
    const off = () => { b.setAttribute("aria-pressed", "false"); b.textContent = "🎤 Nói để nhập"; st.textContent = ""; rec = null; };
    b.addEventListener("click", () => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = "vi-VN"; rec.continuous = true; rec.interimResults = true;
      base = $("prompt").value ? $("prompt").value.replace(/\s+$/, "") + " " : "";
      rec.onresult = (e) => { let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; $("prompt").value = base + t; };
      rec.onerror = (e) => { st.textContent = e.error === "not-allowed" ? "Chưa cho phép micro." : "Lỗi mic: " + e.error; };
      rec.onend = off;
      try { rec.start(); b.setAttribute("aria-pressed", "true"); b.textContent = "⏹ Dừng"; st.textContent = "Đang nghe…"; Toast.notify("Đang nghe, hãy nói…", "info"); } catch { off(); }
    });
  })();
