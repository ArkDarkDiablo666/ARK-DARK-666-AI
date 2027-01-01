// Menu chế độ trên màn hình hẹp và đổi nhãn theo tab.
(function () {
  var top = document.querySelector(".top"), btn = document.getElementById("modeMenu"), box = document.getElementById("modesBox"), label = document.getElementById("modeLabel");
  if (!top || !btn || !box) return;
  var NAMES = { chat: "Chat", image: "Ảnh", video: "Video", code: "Code", film: "Phim", documents:"Tài liệu", data:"Dữ liệu", marketing:"Marketing", audio:"Âm thanh", research:"Research", library:"Thư viện", connections:"Kết nối" };
  function sync() { label.textContent = NAMES[document.documentElement.dataset.ark80Tab || document.documentElement.dataset.mode] || "Menu"; }
  function setOpen(o) { top.classList.toggle("menu-open", o); btn.setAttribute("aria-expanded", o ? "true" : "false"); }
  btn.addEventListener("click", function (e) { e.stopPropagation(); setOpen(!top.classList.contains("menu-open")); });
  box.addEventListener("click", function (e) { if (e.target.closest(".mode")) setOpen(false); });
  document.addEventListener("click", function (e) { if (!top.contains(e.target)) setOpen(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });
  window.addEventListener("resize", function () { if (window.innerWidth > 900) setOpen(false); });
  function swap() { ["heading", "lead", "promptLabel"].forEach(function (id) { var el = document.getElementById(id); if (!el) return; el.classList.remove("swap"); void el.offsetWidth; el.classList.add("swap"); }); }
  new MutationObserver(function () { sync(); swap(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode","data-ark80-tab"] });
  sync();
})();
