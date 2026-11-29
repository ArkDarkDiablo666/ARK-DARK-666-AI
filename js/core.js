// Trạng thái chung, hằng số, hàm tiện ích, phần tử DOM dùng nhiều nơi.
// Script thường (không module): dùng chung phạm vi toàn cục với các file js/ khác, nạp theo đúng thứ tự trong index.html.

  const $ = (id) => document.getElementById(id);

  const cv = $("cv"), ctx = cv.getContext("2d");

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  function parseAsp(v) {
    const m = String(v || "").trim().toLowerCase().match(/^(\d+(?:[.,]\d+)?)\s*([:x×*\/])\s*(\d+(?:[.,]\d+)?)/);
    if (!m) return null;
    const w = parseFloat(m[1].replace(",", ".")), h = parseFloat(m[3].replace(",", "."));
    if (!(w > 0 && h > 0) || w / h < 0.2 || w / h > 5) return null;
    return { w, h, px: !":/".includes(m[2]) && w >= 100 && h >= 100 };
  }

  function normAspect(v) {
    const a = parseAsp(v);
    if (!a) return "";
    if (a.px) { const W = Math.round(a.w), H = Math.round(a.h), g = gcd(W, H); return `${W / g}:${H / g}`; }
    return `${+a.w.toFixed(2)}:${+a.h.toFixed(2)}`;
  }

  function sizeOf(v) {
    const a = parseAsp(v) || { w: 16, h: 9, px: false };
    const rs = Math.min(1440, Number($("vres") && $("vres").value) || 0);   // độ phân giải đã chọn (cạnh ngắn), 0 = tự động
    const k = a.px ? Math.min(1, 2560 / Math.max(a.w, a.h)) : rs ? Math.max(240, rs) / Math.min(a.w, a.h) : 1280 / Math.max(a.w, a.h);
    return [2 * Math.round((a.w * k) / 2), 2 * Math.round((a.h * k) / 2)];
  }

  let script = null, total = 0, raf = 0, playing = false, startedAt = 0, offset = 0, recorder = null;
