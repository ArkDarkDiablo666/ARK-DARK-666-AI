// Hiệu ứng .enter cho tin nhắn/thẻ ảnh mới thêm.
/* Gắn class .enter cho tin nhắn/thẻ ảnh mới thêm lẻ (<=2 nút); vẽ lại cả danh sách thì bỏ qua để không nháy */
(function () {
  function watch(id) {
    var el = document.getElementById(id); if (!el) return;
    new MutationObserver(function (ms) {
      var add = []; ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) add.push(n); }); });
      if (add.length && add.length <= 2) add.forEach(function (n) { n.classList.add("enter"); n.addEventListener("animationend", function () { n.classList.remove("enter"); }, { once: true }); });
    }).observe(el, { childList: true });
  }
  watch("chatLog"); watch("imgGrid");
})();
