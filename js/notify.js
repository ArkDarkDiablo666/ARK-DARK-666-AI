// Popup thông báo (Toast) và hiệu ứng trạng thái.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  // Nhớ mã truy cập (nếu có) trong localStorage

  // ---------- Popup thông báo (thay cho dòng chữ trạng thái): viền màu chạy, hiệu ứng vào/ra, đồng hồ đếm giây ----------
  const Toast = (() => {
    const host = document.createElement("div");
    host.id = "toasts";
    document.body.appendChild(host);
    const mk = (name) => ({ name, el: null, kind: "", busy: false, last: "", t0: 0, tm: 0, fin: 0 });
    const ch = { main: mk("main"), film: mk("film"), misc: mk("misc") };
    const LABEL = { progress: "Đang xử lý", ok: "Hoàn tất", err: "Có lỗi", info: "Thông báo", warn: "Lưu ý" };
    const ICON = {
      progress: '<span class="sp"></span>',
      ok: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--c1)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" stroke-opacity=".35"/><path class="dr" d="M7 12.5l3.2 3.2L17 9"/></svg>',
      err: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--c1)" stroke-width="3" stroke-linecap="round"><circle cx="12" cy="12" r="10" stroke-opacity=".35"/><path d="M12 7v6.5M12 16.8v.1"/></svg>',
      info: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--c1)" stroke-width="3" stroke-linecap="round"><circle cx="12" cy="12" r="10" stroke-opacity=".35"/><path d="M12 11v6M12 7.4v.1"/></svg>',
      warn: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--c1)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 22 20.5H2z" stroke-opacity=".45"/><path d="M12 10v4.5M12 17.6v.1"/></svg>',
    };
    const DONE = /^(xong|đã |hoàn|dừng|tạo xong)/i;
    const mmss = (ms) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
    function close(s) {
      if (!s) return;
      const el = s.el;
      if (!el) return;
      s.el = null; s.kind = ""; clearTimeout(s.tm);
      el.classList.add("out");
      setTimeout(() => el.remove(), 320);
    }
    // Đặt hẹn đóng và chạy lại thanh đếm ngược
    function arm(s, ms) {
      if (!s || !s.el) return;
      clearTimeout(s.tm);
      s.el._bar = { t0: performance.now(), ms, mode: "count", paused: 0 };
      s.tm = setTimeout(() => close(s), ms);
    }
    // Thêm dấu chấm câu cuối thông báo nếu chưa có
    const punct = (m) => { m = String(m).trim(); return m && !/[.!?…:]$/.test(m) ? m + "." : m; };
    function restartBar(s, ms) {
      s.el._bar = { t0: performance.now(), ms: ms || (s.el._bar && s.el._bar.ms) || 60000, mode: "run", paused: 0 };
    }
    function render(s, kind, msg) {
      if (!s) return;
      msg = punct(msg);
      if (!s.el) {
        const el = document.createElement("div");
        el.innerHTML = '<span class="ti"></span><div class="tb"><div class="tk"></div><div class="tm"></div></div><span class="tt"></span><button class="tx" type="button" aria-label="Đóng">×</button><i class="tbar"></i>';
        el.querySelector(".tx").addEventListener("click", () => close(s));
        el.addEventListener("mouseenter", () => { if (s.kind !== "progress") { clearTimeout(s.tm); if (el._bar) el._bar.paused = performance.now(); } });
        el.addEventListener("mouseleave", () => { if (s.kind !== "progress" && s.el === el) arm(s, 1800); });
        s.el = el; s.kind = "";
        host.appendChild(el);
      }
      const el = s.el, changed = s.kind !== kind;
      s.kind = kind;
      el.className = "toast " + (kind === "progress" ? "run" : kind);   // "progress" đã là class của thanh tiến trình cũ trong trang nên dùng tên khác
      el.setAttribute("role", kind === "err" ? "alert" : "status");
      if (changed) { el.querySelector(".ti").innerHTML = ICON[kind]; el.querySelector(".tk").textContent = LABEL[kind]; if (kind === "progress") restartBar(s, 60000); }
      el.querySelector(".tm").textContent = String(msg).slice(0, 600);
      if (kind === "progress") {
        const rg = /(\d+)\s*[–-]\s*(\d+)\s*giây/.exec(msg);   // vd "20–60 giây": thanh màu đếm ngược theo mốc lớn nhất
        if (rg && el._bar) el._bar.ms = Number(rg[2]) * 1000;
        clearTimeout(s.tm);
        if (!s.busy) s.tm = setTimeout(() => close(s), 60000);   // báo tiến độ lẻ (không có tác vụ nền) tự tắt nếu không có tin mới
      } else arm(s, kind === "err" ? 9000 : Math.min(8000, 4200 + String(msg).length * 25));
    }
    function finalize(s) {
      s.fin = 0;
      if (!s.el || s.busy || s.kind !== "progress") return;
      render(s, "ok", DONE.test(s.last) ? s.last : (Toast.doneMsg ? Toast.doneMsg(s.name) : "Đã xử lý xong"));   // nhãn đã ghi "Hoàn tất" nên nội dung nói rõ việc gì đã xong
    }
    let frameId=0,lastClock=0,lastPaint=0;
    function scheduleToastFrame(){if(!frameId&&host.childElementCount&&!document.hidden)frameId=requestAnimationFrame(frame);}
    function frame(now){frameId=0;if(!host.childElementCount||document.hidden)return;
      if(now-lastClock>=1000){lastClock=now;for(const s of Object.values(ch))if(s.busy&&s.el&&s.kind==='progress')s.el.querySelector('.tt').textContent=mmss(Date.now()-s.t0);}
      const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if(now-lastPaint>=(reduced?250:32)){lastPaint=now;
      for (const el of host.children) {
        const err = el.classList.contains("err");
        if(!reduced)el.style.setProperty("--ang", ((now / (err ? 1400 : 2600)) % 1 * 360).toFixed(1) + "deg");
        const sp = el.querySelector(".sp");
        if (sp && !reduced) sp.style.transform = "rotate(" + ((now / 800) % 1 * 360).toFixed(1) + "deg)";
        const b = el._bar, bar = el.querySelector(".tbar");
        if (b && bar) {
          const p = Math.min(1, Math.max(0, ((b.paused || now) - b.t0) / b.ms));
          const run = b.mode === "run";
          bar.style.transform = "scaleX(" + (run ? 1 - p * 0.97 : 1 - p).toFixed(4) + ")";
          bar.style.opacity = run ? (0.775 + 0.225 * Math.cos(now / 1400 * 2 * Math.PI)).toFixed(3) : "1";
        }
      }
      }
      scheduleToastFrame();
    }
    new MutationObserver(scheduleToastFrame).observe(host,{childList:true});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&frameId){cancelAnimationFrame(frameId);frameId=0;}else scheduleToastFrame();});
    let openAsk = null;   // hộp xác nhận đang mở (nếu có)
    return {
      // Thông báo độc lập (xếp chồng): kind = ok | err | info | warn
      notify(msg, kind = "ok") {
        kind = ["ok", "err", "info", "warn"].includes(kind) ? kind : "info";
        msg = String(msg || "").trim();
        if (!msg) return;
        // ARK_TOAST_DEDUPE_V11: chống notify success/info lặp cùng nội dung.
        // Không chặn lỗi, cảnh báo, tiến trình, hộp xác nhận.
        if (kind === "ok" || kind === "info") {
          const key = kind + ":" + msg.replace(/\s+/g," ").toLowerCase();
          const now = Date.now();
          const last = Toast._recent.get(key) || 0;
          if (now - last < 1600) return;
          Toast._recent.set(key,now);
          if (Toast._recent.size > 80) {
            for (const [k,t] of Toast._recent) if (now-t>8000) Toast._recent.delete(k);
          }
        }
        render(mk(), kind, msg);
        while (host.children.length > 5) {   // bỏ thông báo cũ nhất, nhưng không bao giờ xoá hộp xác nhận đang mở
          const old = [...host.children].find((x) => !x.classList.contains("ask"));
          if (!old) break;
          old.remove();
        }
      },
      // Hỏi xác nhận / nhập tên ngay trong popup bên phải. Trả về Promise: true/false (hoặc chuỗi/null khi input).
      ask(msg, { ok = "Đồng ý", danger = false, input = false, def = "" } = {}) {
        // Chỉ mở một hộp xác nhận tại một thời điểm: nhấn lần hai khi đang hỏi thì không hỏi lại,
        // và tránh việc nhiều hộp cùng nhận phím Enter/Esc làm xoá nhiều mục một lúc.
        if (openAsk && openAsk.isConnected) { openAsk.querySelector(".dlg-ok").focus(); return Promise.resolve(input ? null : false); }   // hộp cũ vẫn đang hiện: chỉ đưa focus về đó, không thêm thông báo
        openAsk = null;
        return new Promise((resolve) => {
          const prev = document.activeElement, el = document.createElement("div");
          el.className = "toast ask " + (danger ? "danger" : "warn");
          el.setAttribute("role", "alertdialog");
          el.innerHTML = '<span class="ti"></span><div class="tb"><div class="tk"></div><div class="tm"></div><input class="dlg-i" type="text" maxlength="80" hidden><div class="dlg-b"><button type="button" class="ghost dlg-c">Huỷ</button><button type="button" class="primary dlg-ok"></button></div></div><button class="tx" type="button" aria-label="Đóng">×</button><i class="tbar"></i>';
          el.querySelector(".ti").innerHTML = ICON.warn;
          el.querySelector(".tk").textContent = input ? "Đổi tên" : danger ? "Xác nhận xoá" : "Xác nhận";
          el.querySelector(".tm").textContent = punct(msg);
          const inp = el.querySelector(".dlg-i"), okb = el.querySelector(".dlg-ok"), cb = el.querySelector(".dlg-c");
          okb.textContent = ok;
          if (input) { inp.hidden = false; inp.value = def; }
          const done = (v) => {
            document.removeEventListener("keydown", key, true);
            if (openAsk === el) openAsk = null;
            el.classList.add("out"); setTimeout(() => el.remove(), 320);
            try { prev && prev.focus && prev.focus(); } catch {}
            resolve(v);
          };
          const yes = () => done(input ? inp.value : true), no = () => done(input ? null : false);
          const key = (e) => {
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); no(); }
            else if (e.key === "Enter" && document.activeElement !== cb && document.activeElement !== el.querySelector(".tx")) { e.preventDefault(); e.stopPropagation(); yes(); }
          };
          document.addEventListener("keydown", key, true);
          cb.addEventListener("click", no); el.querySelector(".tx").addEventListener("click", no); okb.addEventListener("click", yes);
          host.appendChild(el); openAsk = el;
          (input ? inp : okb).focus(); if (input) inp.select();
        });
      },
      status(c, msg, isErr) {
        const s = ch[c] || ch.misc;
        msg = String(msg || "").trim();
        if (!msg) return;
        s.last = msg;
        if (isErr) { clearTimeout(s.fin); s.fin = 0; render(s, "err", msg); return; }
        if (/^Đã (?:tạm dừng|dừng|hủy|huỷ)\b/u.test(msg)) { clearTimeout(s.fin); s.fin = 0; render(s, "info", msg); return; }
        if (s.fin) { clearTimeout(s.fin); s.fin = 0; render(s, "ok", msg); return; }   // kết quả đến ngay sau khi tác vụ kết thúc
        render(s, s.busy || /(…|\.\.\.)\s*$/.test(msg) ? "progress" : "ok", msg);
      },
      busy(c, b) {
        const s = ch[c] || ch.misc;
        clearTimeout(s.fin); s.fin = 0;
        if (b) {
          s.busy = true; s.t0 = Date.now(); s.last = "";
          if (s.kind !== "progress") render(s, "progress", "Đang xử lý…");
          else restartBar(s, 60000);
          s.el.querySelector(".tt").textContent = "00:00";
        } else {
          s.busy = false;
          s.fin = setTimeout(() => finalize(s), 250);   // chờ xem có tin kết quả đến ngay sau không
        }
      },
    };
  })();

  // ARK_TOAST_DEDUPE_V11: bộ nhớ chống trùng, không lưu vào LocalStorage.
  Toast._recent = new Map();

  // Xác nhận / nhập tên: dùng popup bên phải (cùng kiểu với các thông báo khác)
  const Dlg = { confirm: (msg, o = {}) => Toast.ask(msg, o), text: (msg, def) => Toast.ask(msg, { input: true, def, ok: "Lưu" }) };

  // Nội dung popup khi tác vụ kết thúc mà không có câu kết quả riêng: nói rõ việc đã xong theo tab đang mở
  Toast.doneMsg = (c) => c === "film" ? "Đã xong thao tác trong tab Phim" : ({ chat: "AI đã trả lời xong", image: "Đã vẽ xong ảnh", video: "Đã dựng xong video", code: "Đã viết xong code" })[mode] || "Đã xử lý xong";

  // Báo lỗi chưa được xử lý và mất/có lại mạng, để không còn chỗ lỗi im lặng
  (() => {
    let last = "", at = 0;
    const once = (m, kind) => { const n = Date.now(); if (m === last && n - at < 4000) return; last = m; at = n; Toast.notify(m, kind); };
    window.addEventListener("unhandledrejection", (e) => {
      const r = e.reason; if (!r || r.name === "AbortError" || r.aiToasted) return;
      const m = String(r.message || r).trim(); if (m) once("Có lỗi: " + m.slice(0, 200), "err");
    });
    window.addEventListener("offline", () => once("Mất kết nối mạng, các thao tác gọi AI sẽ lỗi cho tới khi có mạng lại.", "warn"));
    window.addEventListener("online", () => once("Đã có mạng trở lại.", "ok"));
  })();

  const PAUSE_MSG = "Đã tạm dừng.";

  const setStatus = (msg, isErr) => {
    if (msg === PAUSE_MSG) isErr = false;
    $("status").textContent = msg || "";
    $("status").classList.toggle("error", !!isErr);
    Toast.status("main", msg, isErr);
  };

  const fmt = (s) => s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  const ease = (t) => 1 - Math.pow(1 - t, 3);
