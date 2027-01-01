// Tác vụ WEBSITE nhiều trang: lập kế hoạch, dựng từng trang, quy tắc SEO.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

import { json, cleanCodeFiles } from "./common.js";
import { callClaude } from "./client.js";
import { generateCode } from "./code.js";
import { designResearch } from "./research.js";
import { withAgentPersona } from "./context.js";
import { classifyDeliverable } from "./deliverable-intent.js";

// Đoán tin nhắn thuộc chức năng nào để giao diện tự chuyển tab: chat | image | video | film | code.
// Lỗi hoặc không chắc thì trả intent rỗng (giao diện giữ nguyên tab hiện tại), không báo lỗi cho người dùng.

// ===== WEBSITE NHIỀU TRANG (v2) =====
// site-plan: AI nhận dạng loại website, đề xuất trang kèm từ khoá SEO.
// site-build step=shared: CSS/JS dùng chung theo bảng màu đã chọn.
// site-build step=page: từng trang HTML theo bố cục chuẩn SEO.
// site-build step=seo: robots.txt và sitemap.xml.

const SITE_TYPES_HINT = `Nhận dạng loại website từ yêu cầu (có thể kết hợp nhiều loại) và đề xuất trang phù hợp:
- Doanh nghiệp / dịch vụ: Trang chủ, Giới thiệu, Dịch vụ, Quy trình, Dự án tiêu biểu, Bảng giá, Đội ngũ, Tin tức, Câu hỏi thường gặp, Liên hệ.
- Thương mại điện tử / cửa hàng: Trang chủ, Danh mục sản phẩm, Chi tiết sản phẩm, Khuyến mãi, Giỏ hàng, Thanh toán, Tài khoản, Đăng nhập, Đăng ký, Chính sách đổi trả, Chính sách bảo hành, Hướng dẫn mua hàng.
- Tin tức / blog / tạp chí: Trang chủ, Danh mục bài viết, Bài viết chi tiết, Giới thiệu tác giả, Tìm kiếm, Đăng ký nhận tin.
- Landing page / chiến dịch: Trang chủ (một trang duy nhất có đủ lợi ích, bằng chứng xã hội, CTA, FAQ).
- Nhà hàng / F&B / quán cà phê: Trang chủ, Thực đơn, Đặt bàn, Câu chuyện thương hiệu, Tuyển dụng, Liên hệ, Bản đồ.
- Bất động sản: Trang chủ, Danh sách dự án, Chi tiết dự án, Tư vấn, Đăng tin, Liên hệ.
- Giáo dục / khoá học: Trang chủ, Khoá học, Chi tiết khoá học, Giảng viên, Lịch khai giảng, Đăng ký, Blog.
- Y tế / phòng khám / spa: Trang chủ, Dịch vụ, Bác sĩ, Bảng giá, Đặt lịch, Câu hỏi thường gặp, Liên hệ.
- Du lịch / khách sạn / sự kiện: Trang chủ, Tour hoặc phòng, Chi tiết, Đặt chỗ, Ưu đãi, Thư viện ảnh, Liên hệ.
- Cá nhân / portfolio / freelancer: Trang chủ, Giới thiệu, Dự án, Dịch vụ, Blog, Liên hệ.
- Ứng dụng / SaaS: Trang chủ, Tính năng, Bảng giá, Tài liệu, Đăng nhập, Đăng ký, Liên hệ, Chính sách bảo mật.
- Tổ chức phi lợi nhuận / cộng đồng: Trang chủ, Sứ mệnh, Hoạt động, Quyên góp, Tin tức, Tình nguyện viên, Liên hệ.
- Gaming / PC / linh kiện: Trang chủ, Danh mục, Chi tiết sản phẩm, Xây dựng cấu hình, Khuyến mãi, Bảo hành, Liên hệ.
Luôn có các trang pháp lý tối thiểu khi website có mua bán hoặc thu thập thông tin khách (Chính sách bảo mật, Điều khoản sử dụng).`;

const SITE_PLAN_SYSTEM = `Bạn là kiến trúc sư thông tin và chuyên gia SEO cho website. Từ yêu cầu của người dùng, nhận dạng loại website và đề xuất các trang CẦN THIẾT.
ĐẦU RA: CHỈ MỘT đối tượng JSON hợp lệ, không markdown, không giải thích, không comment.
{
  "name": "Tên website",
  "type": "loại website chính",
  "style": "mô tả phong cách, 1 câu",
  "palette": {"primary":"#hex","accent":"#hex","bg":"#hex","text":"#hex"},
  "font": "MỘT tên trong danh sách font bên dưới",
  "pages": [
    {"file":"index.html","title":"Trang chủ","purpose":"mục đích ngắn","h1":"tiêu đề H1 gợi ý","keywords":"từ khoá 1, từ khoá 2","metaDescription":"mô tả 140-160 ký tự","required":true}
  ]
}
${SITE_TYPES_HINT}
QUY TẮC:
- Đề xuất 5 đến 12 trang, sắp theo mức độ quan trọng. Trang đầu tiên luôn là index.html.
- file: tên HTML không dấu, chữ thường, nối bằng gạch ngang (ví dụ san-pham.html, lien-he.html).
- required: true cho trang tối thiểu cần có, false cho trang tuỳ chọn.
- keywords: 2 đến 4 cụm từ khoá tiếng Việt người dùng thật sự tìm kiếm.
- metaDescription: đúng 140 đến 160 ký tự, có lời kêu gọi hành động.
- Tiêu đề, purpose, h1 viết tiếng Việt có dấu.
- palette: nếu có ảnh đính kèm thì lấy màu từ ảnh; nếu không thì chọn bảng màu phù hợp loại website.
- Nếu yêu cầu mơ hồ, vẫn chọn loại gần nhất và ghi rõ trong "type".
- font: chỉ chọn MỘT trong: Inter, Be Vietnam Pro, Roboto, Open Sans, Montserrat, Nunito, Noto Sans, Lexend, Plus Jakarta Sans, Quicksand, Raleway, Work Sans, Source Sans 3, Playfair Display, Lora, Merriweather, Roboto Slab, Barlow (đều là Google Fonts miễn phí, có chữ tiếng Việt, dùng được trong Figma).`;

// Trộn 2 mã hex theo tỉ lệ (0..1), dùng để tự tính màu phụ/viền từ màu nền và chữ chính
function mixHex(a, b, t) {
  const pa = parseInt(String(a || "#000000").replace("#", ""), 16), pb = parseInt(String(b || "#ffffff").replace("#", ""), 16);
  const ch = (p, s) => (p >> s) & 255;
  const rgb = [0, 1, 2].map((i) => Math.round(ch(pa, 16 - i * 8) * (1 - t) + ch(pb, 16 - i * 8) * t));
  return "#" + rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
}

// Khối <head> cố định cho Tailwind: sinh sẵn bằng code (không qua AI) để mọi trang dùng ĐÚNG một bảng màu, không lệch nhau
function tailwindHeadSnippet(pal) {
  const primary = pal.primary || "#2563eb", accent = pal.accent || primary, bg = pal.bg || "#ffffff", text = pal.text || "#0f172a";
  const muted = mixHex(text, bg, 0.45);
  return `<script src="https://cdn.tailwindcss.com"></script>
<script>
  tailwind.config = {
    theme: {
      extend: {
        colors: {
          brand: { DEFAULT: "${primary}", accent: "${accent}", bg: "${bg}", text: "${text}", muted: "${muted}" }
        }
      }
    }
  };
</script>`;
}

// Khối <head> cố định cho Bootstrap 5 qua CDN, kèm biến màu Bootstrap ghi đè bằng bảng màu đã chọn
function bootstrapHeadSnippet(pal) {
  const primary = pal.primary || "#2563eb", accent = pal.accent || primary, bg = pal.bg || "#ffffff", text = pal.text || "#0f172a";
  return `<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
<link rel="stylesheet" href="css/style.css">
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js" defer></script>` +
    `
<!-- css/style.css PHẢI ghi đè biến Bootstrap: :root{ --bs-primary:${primary}; --bs-body-bg:${bg}; --bs-body-color:${text}; --bs-link-color:${accent}; } .btn-primary{ background:${primary}; border-color:${primary}; } -->`;
}

export function sanitizeSiteFile(name, i) {
  if (i === 0) return "index.html";
  let f = String(name || "").toLowerCase().trim().replace(/[^a-z0-9.\-\/]/g, "-").replace(/-+/g, "-").replace(/^[\/.-]+/, "");
  if (!f) f = "trang";
  if (!/\.html?$/.test(f)) f = f.replace(/\.+$/, "") + ".html";
  return f;
}

function cleanBaseUrl(u) {
  const s = String(u || "").trim();
  if (!s) return "";
  try {
    const x = new URL(s);
    if (x.protocol === "http:" || x.protocol === "https:") return x.origin;
  } catch {}
  return "";
}

async function planSiteCore({ prompt, stack, env, files }) {
  if (!prompt && !files.length) return json({ error: "Hãy nhập yêu cầu" }, 400);
  const r = await callClaude(env, {
    system: withAgentPersona(SITE_PLAN_SYSTEM, env),
    user: `Yêu cầu: ${prompt || "(xem ảnh đính kèm)"}` + (stack ? `\nCông nghệ: ${stack}` : ""),
    files, maxTokens: 6000,
  });
  if (r.error) return json({ error: "Lỗi từ AI", detail: r.error }, 502);
  const m = String(r.text || "").match(/\{[\s\S]*\}/);
  let plan;
  try { plan = JSON.parse(m ? m[0] : ""); }
  catch { return json({ error: "AI không trả về danh sách trang hợp lệ, hãy thử lại", detail: String(r.text || "").slice(0, 300) }, 502); }
  const list = Array.isArray(plan.pages) ? plan.pages.slice(0, 12) : [];
  const pages = list.map((p, i) => ({
    file: sanitizeSiteFile(p && p.file, i),
    title: String((p && p.title) || "").slice(0, 80),
    purpose: String((p && p.purpose) || "").slice(0, 200),
    h1: String((p && p.h1) || "").slice(0, 120),
    keywords: String((p && p.keywords) || "").slice(0, 200),
    metaDescription: String((p && p.metaDescription) || "").slice(0, 200),
    required: !!(p && p.required),
  })).filter((p) => p.title);
  if (!pages.length) return json({ error: "AI không đề xuất trang nào, hãy thử lại" }, 502);
  return json({
    name: String(plan.name || "Website").slice(0, 100),
    type: String(plan.type || "").slice(0, 120),
    style: String(plan.style || "").slice(0, 200),
    palette: plan.palette && typeof plan.palette === "object" ? plan.palette : {},
    font: String(plan.font || "system-ui").slice(0, 60),
    pages, usedModel: r.usedModel,
  });
}

// Chỉ nhận mã hex hợp lệ cho các thành phần màu đã biết (palette được chèn vào prompt nên không để chuỗi tuỳ ý lọt qua)
function cleanPalette(p) {
  const out = {};
  if (p && typeof p === "object") for (const k of ["primary", "accent", "bg", "surface", "text", "muted", "border", "headerBg", "footerBg", "onPrimary"]) {
    const v = String(p[k] || "").trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) out[k] = v;
  }
  return out;
}

export function cleanSite(s) {
  s = s || {};
  const cssOk = ["tailwind", "css", "bootstrap"];
  return {
    name: String(s.name || "Website").slice(0, 100),
    style: String(s.style || "").slice(0, 200),
    palette: cleanPalette(s.palette),
    font: String(s.font || "system-ui").replace(/[^A-Za-z0-9 ]/g, "").slice(0, 60) || "system-ui",
    cssFramework: cssOk.includes(s.cssFramework) ? s.cssFramework : "tailwind",
    pages: (Array.isArray(s.pages) ? s.pages : []).slice(0, 12).map((p) => ({
      file: String((p && p.file) || "").slice(0, 80),
      title: String((p && p.title) || "").slice(0, 80),
      purpose: String((p && p.purpose) || "").slice(0, 200),
      h1: String((p && p.h1) || "").slice(0, 120),
      keywords: String((p && p.keywords) || "").slice(0, 200),
      metaDescription: String((p && p.metaDescription) || "").slice(0, 200),
    })),
  };
}

// Quy tắc SEO và bố cục chuẩn Google, áp dụng cho từng trang HTML
function seoRules(baseUrl, hasDomain, fw) {
  const canon = hasDomain ? `<link rel="canonical" href="${baseUrl}/<tên-file>">.` : `Không có domain thật nên BỎ thẻ canonical và các URL tuyệt đối (og:url...); mọi liên kết nội bộ dùng đường dẫn tương đối.`;
  return `QUY TẮC SEO, HIỆU NĂNG VÀ KHẢ DỤNG CHUẨN GOOGLE (bắt buộc cho mọi trang HTML):

THẺ ĐẦU TRANG:
- <html lang="vi">, <meta charset="UTF-8">, <meta name="viewport" content="width=device-width, initial-scale=1">, <meta name="theme-color" content="<màu chủ đạo>">.
- <title> dài 50 đến 60 ký tự, chứa từ khoá chính, dạng "Từ khoá chính | Tên thương hiệu". Mỗi trang có title và description RIÊNG, không lặp giữa các trang.
- <meta name="description"> dài 140 đến 160 ký tự, mô tả đúng nội dung trang kèm lời kêu gọi hành động.
- ${canon}
- Open Graph đủ: og:title, og:description, og:type ("website" cho trang chủ, "article" cho bài viết, "product" cho sản phẩm), og:locale="vi_VN"${hasDomain ? ", og:url, og:image (dùng khối màu placeholder mô tả bằng alt nếu chưa có ảnh thật)" : ""}. Twitter Card: twitter:card="summary_large_image", twitter:title, twitter:description.

CẤU TRÚC NỘI DUNG:
- Đúng MỘT thẻ <h1> mỗi trang, chứa từ khoá chính, nằm trong <main>. Tiêu đề con dùng h2, h3 theo đúng thứ tự phân cấp, không nhảy cấp (không có h3 khi chưa có h2), không dùng heading chỉ để làm to chữ.
- Cấu trúc ngữ nghĩa bắt buộc: <header> chứa <nav aria-label="Chính">, <main> chứa các <section> có tiêu đề riêng, <footer> có địa chỉ/liên hệ nếu có. Có một liên kết "bỏ qua tới nội dung chính" (skip link) ẩn, hiện khi focus, trỏ tới #main, đặt ngay sau <body>.
- Mọi <img> có alt tiếng Việt mô tả đúng nội dung ảnh (không nhồi từ khoá vào alt), có width, height đúng tỉ lệ để tránh lệch bố cục khi tải (tránh layout shift), loading="lazy" trừ ảnh đầu trang (ảnh đầu trang dùng loading="eager").
- Liên kết nội bộ có chữ mô tả rõ nội dung đích, không dùng "bấm vào đây" hay "xem thêm" trơ trọi. Mỗi trang con có ít nhất 2 liên kết nội bộ trỏ tới trang liên quan khác trong website (điều hướng chéo, không chỉ qua navbar).
- Trang con có breadcrumb (thẻ <nav aria-label="Breadcrumb">, danh sách <ol>). Trang chủ không có breadcrumb.
- JSON-LD trong <script type="application/ld+json">: trang chủ dùng Organization hoặc Store/LocalBusiness (kèm address, telephone nếu có trong yêu cầu); trang sản phẩm dùng Product (kèm offers, priceCurrency "VND"); trang bài viết dùng Article; trang liên hệ dùng ContactPage; trang có danh sách câu hỏi dùng FAQPage; mọi trang con có thêm BreadcrumbList khớp breadcrumb hiển thị.
- Nội dung thật, cụ thể theo lĩnh vực, tối thiểu khoảng 300 chữ ở trang chính, không lorem ipsum, không nhồi từ khoá, câu văn tự nhiên.

KHẢ DỤNG VÀ TƯƠNG TÁC (ACCESSIBILITY):
- Tương phản chữ/nền tối thiểu 4.5:1 cho chữ thường, 3:1 cho chữ lớn (từ 24px). Không dùng màu để truyền đạt thông tin một mình (kèm chữ hoặc icon).
- Mọi phần tử bấm được (nút, link) có vùng chạm tối thiểu 44x44px, khoảng cách giữa hai vùng chạm liền kề tối thiểu 8px.
- Form có <label for> gắn đúng input, input bắt buộc có aria-required="true", thông báo lỗi gắn aria-describedby.
- Trạng thái :focus-visible rõ ràng (outline hoặc viền màu tương phản) cho mọi phần tử tương tác, không tắt outline khi không có thay thế.
- Nút mở/đóng (menu, accordion) có aria-expanded đúng trạng thái.

HIỆU NĂNG (CORE WEB VITALS):
- ${fw === "tailwind" ? "CSS tải qua CDN Tailwind (đã chỉ định ở trên), không viết thêm file CSS riêng." : fw === "bootstrap" ? "CSS tải qua CDN Bootstrap cộng một file ghi đè nhỏ (css/style.css), không viết lại CSS mà Bootstrap đã có." : "CSS nạp trong <head> bằng một file duy nhất (css/style.css)."} JS nạp cuối <body> với defer. Nếu dùng Google Fonts thì thêm <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>.
- Không dùng ảnh nền hay phần tử gây dịch chuyển bố cục khi tải xong; đặt kích thước cố định hoặc aspect-ratio cho mọi khối ảnh/video trước khi nội dung thật load.
- Không dùng nhiều hơn 2 font-family; không nạp font-weight không dùng tới.`;
}

export async function buildSiteStep({ step, site, page, shared, prompt, baseUrl, env, files }) {
  if (!site.pages.length) return json({ error: "Chưa chọn trang nào" }, 400);
  const base = cleanBaseUrl(baseUrl);
  const hasDomain = !!base;
  const fw = site.cssFramework || "tailwind";
  const fwLabel = fw === "tailwind" ? "Tailwind CSS (qua CDN)" : fw === "bootstrap" ? "Bootstrap 5 (qua CDN)" : "CSS thuần tự viết";
  const head = `Website: ${site.name}. Phong cách: ${site.style || "phù hợp loại website"}. Bảng màu: ${JSON.stringify(site.palette)}. Font: ${site.font}. Framework CSS: ${fwLabel}. ` +
    `Các trang của website (link phải trỏ đúng tên file): ${site.pages.map((p) => `${p.title} (${p.file})`).join("; ")}.`;
  const extra = prompt ? `\nYêu cầu bổ sung của người dùng: ${prompt}` : "";
  let p, codeFiles = [];

  if (step === "shared") {
    if (fw === "tailwind") {
      p = `${head}\nNhiệm vụ: viết TẦNG DÙNG CHUNG, CHỈ đúng 1 file: js/main.js.\n` +
        `Website dùng Tailwind CSS qua CDN (nạp trực tiếp ở từng trang, không viết css/style.css). ` +
        `js/main.js: JS thuần, không import/export, bật tắt menu hamburger trên mobile có aria-expanded, hiệu ứng nhẹ khi cuộn, tôn trọng prefers-reduced-motion. ` +
        `Không viết file HTML, không viết CSS.` + extra;
    } else if (fw === "bootstrap") {
      p = `${head}\nNhiệm vụ: viết TẦNG DÙNG CHUNG gồm đúng 2 file: css/style.css và js/main.js.\n` +
        `Website dùng Bootstrap 5 qua CDN làm nền. css/style.css CHỈ chứa: biến ghi đè màu Bootstrap (--bs-primary, --bs-body-bg, --bs-body-color, --bs-link-color theo đúng bảng màu đã cho), vài tinh chỉnh nhỏ (khoảng cách section, bo góc card, kiểu navbar) — KHÔNG viết lại toàn bộ hệ thống lưới hay component đã có sẵn trong Bootstrap. ` +
        `js/main.js: JS thuần bổ sung ngoài JS có sẵn của Bootstrap (ví dụ hiệu ứng cuộn), không import/export.` + extra;
    } else {
      p = `${head}\nNhiệm vụ: viết TẦNG DÙNG CHUNG gồm đúng 2 file: css/style.css và js/main.js.\n` +
        `style.css: biến màu trong :root (--primary, --accent, --bg, --text, --muted, --radius, --shadow) lấy đúng từ bảng màu trên, reset, font, ` +
        `các class .container .btn .btn-primary .btn-outline .card .section .grid .navbar .footer .breadcrumb .badge, ` +
        `thiết kế mobile trước với breakpoint 768px và 1024px, tương phản chữ đạt chuẩn WCAG AA, có focus-visible rõ ràng. ` +
        `js/main.js: JS thuần, không import/export, bật tắt menu hamburger trên mobile có aria-expanded, hiệu ứng nhẹ khi cuộn, tôn trọng prefers-reduced-motion. ` +
        `Không viết file HTML.` + extra;
    }
  } else if (step === "page") {
    if (!page || !page.file) return json({ error: "Thiếu thông tin trang" }, 400);
    codeFiles = cleanCodeFiles((shared || []).filter((f) => /\.(css|js)$/i.test(String(f.path || ""))));
    const pal = site.palette || {};
    let headRule, bodyRule;
    if (fw === "tailwind") {
      headRule = `Đây là file HTML hoàn chỉnh bắt đầu bằng <!DOCTYPE html>. Trong <head>, PHẢI chép ĐÚNG NGUYÊN VĂN khối sau (không sửa, không đổi mã màu, đây là cấu hình chung cho mọi trang):\n${tailwindHeadSnippet(pal)}\n`;
      bodyRule = `Dùng CLASS TIỆN ÍCH TAILWIND cho toàn bộ giao diện (ví dụ bg-brand text-white, text-brand-text, bg-brand-bg, p-4, rounded-lg, flex, grid grid-cols-...). Dùng đúng các màu đã khai báo trong tailwind.config (brand, brand-accent, brand-bg, brand-text, brand-muted), KHÔNG tự chọn mã hex khác ngoài khối trên. Không viết thẻ <style> hay CSS riêng. Cuối </body> nạp js/main.js bằng đường dẫn tương đối với defer.`;
    } else if (fw === "bootstrap") {
      headRule = `Đây là file HTML hoàn chỉnh bắt đầu bằng <!DOCTYPE html>. Trong <head>, PHẢI chép ĐÚNG NGUYÊN VĂN khối sau (không sửa, đây là cấu hình chung cho mọi trang):\n${bootstrapHeadSnippet(pal)}\n`;
      bodyRule = `Dùng component và lưới có sẵn của Bootstrap 5 (container, row, col-*, navbar, card, btn btn-primary, form-control...), chỉ thêm class riêng khi Bootstrap chưa có sẵn. Không viết lại CSS mà Bootstrap đã cung cấp. Cuối </body> nạp js/main.js bằng đường dẫn tương đối với defer (sau script Bootstrap).`;
    } else {
      headRule = `Đây là file HTML hoàn chỉnh bắt đầu bằng <!DOCTYPE html>, nạp css/style.css bằng đường dẫn tương đối ở <head>.\n`;
      bodyRule = `Dùng đúng tên class đã có trong css/style.css, không viết CSS lớn inline. Cuối </body> nạp js/main.js bằng đường dẫn tương đối với defer.`;
    }
    p = `${head}\nNhiệm vụ: viết trang "${page.title}" trong file ${page.file}. Mục đích: ${page.purpose}.\n` +
      (page.h1 ? `H1 gợi ý: ${page.h1}. ` : "") +
      (page.keywords ? `Từ khoá mục tiêu: ${page.keywords}. ` : "") +
      (page.metaDescription ? `Meta description gợi ý: ${page.metaDescription}. ` : "") +
      `\n${headRule}` +
      `Thanh điều hướng và chân trang phải giống hệt các trang khác, đánh dấu link trang hiện tại bằng aria-current="page". ` +
      `${bodyRule} Ảnh dùng khối màu placeholder, không dùng link ảnh ngoài. ` +
      `Chỉ trả về đúng file ${page.file}.\n` + seoRules(base, hasDomain, fw) + extra;
  } else if (step === "seo") {
    if (!hasDomain) return json({ error: "Cần nhập domain thật để tạo robots.txt và sitemap.xml (URL phải tuyệt đối)." }, 400);
    const today = new Date().toISOString().slice(0, 10);
    const urls = site.pages.map((p) => `${base}/${p.file}`).join(", ");
    p = `${head}\nNhiệm vụ: viết đúng 2 file SEO:\n` +
      `1) robots.txt: "User-agent: *", "Allow: /", và dòng "Sitemap: ${base}/sitemap.xml".\n` +
      `2) sitemap.xml đúng định dạng sitemaps.org, liệt kê các URL: ${urls}. Mỗi URL có <lastmod>${today}</lastmod>, trang chủ priority 1.0, các trang khác priority 0.8, trang pháp lý 0.3.\n` +
      `Không viết file nào khác.` + extra;
  } else {
    return json({ error: "step phải là shared, page hoặc seo" }, 400);
  }
  return generateCode({ prompt: p, stack: step === "seo" ? "Văn bản thuần (robots.txt, XML)" : "HTML/CSS/JS thuần", history: [], codeFiles, stream: false, env, files });
}

// Đọc yêu cầu để biết người dùng có thật sự muốn TẠO MỚI website nhiều trang hay chỉ sửa/hỏi/thêm tính năng (chữ "web", "SEO"... trong code dán vào không quyết định).
export async function siteIntent({ prompt, hasFiles, names, history = [], env }) {
  const output = classifyDeliverable(prompt, { history });
  if (["image", "chat"].includes(output.intent)) return json({ intent: "other" });
  const system = `Bạn phân loại ý định của một tin nhắn trong công cụ viết code. Trả lời ĐÚNG MỘT TỪ: new hoặc other. Không giải thích.
new: người dùng RA LỆNH tạo MỚI một website nhiều trang hoặc thiết kế cả website từ đầu (ví dụ "tạo website bán hàng", "làm trang web giới thiệu công ty"), hoặc yêu cầu tạo THÊM một hay nhiều trang mới cho website.
other: mọi trường hợp còn lại: sửa, chỉnh, sửa lỗi, thêm tính năng, tối ưu, refactor, giải thích, review code hoặc file đã có; dán code kèm yêu cầu chỉnh sửa; hỏi đáp; đổi một phần của một trang; tạo script, API hay ứng dụng không phải website nhiều trang.
Nguyên tắc: chỉ xét CÂU RA LỆNH thật sự của người dùng (thường ở đầu hoặc cuối tin nhắn). Các chữ web, website, SEO, blog, shop, trang chủ... nằm trong code, tài liệu hay nội dung dán vào KHÔNG quyết định gì. Đang có code dán kèm hoặc dự án đang mở mà lời nhắn là sửa, thêm, chỉnh, kiểm tra thì chọn other. Không chắc thì chọn other.`;
  const r = await callClaude({ ...env, NO_FALLBACK: "" }, { system, user: `Đang có dự án/code mở: ${hasFiles ? "có" : "không"}\nFile đính kèm: ${names.join(", ") || "không có"}\nTin nhắn:\n${prompt}`, files: [], maxTokens: 20 });
  if (r.error) return json({ intent: "" });
  const m = String(r.text || "").toLowerCase().match(/\b(new|other)\b/);
  return json({ intent: m ? m[1] : "" });
}

export async function routeIntent({ prompt, current, names, history = [], env }) {
  const output = classifyDeliverable(prompt, { history });
  if (output.intent) return json({ intent: output.intent });
  const system = `Bạn là bộ định tuyến của một ứng dụng AI có 5 chức năng:
- chat: trò chuyện, hỏi đáp, giải thích, góp ý, phân tích, GỢI Ý, ĐỀ XUẤT, brainstorm, bất cứ điều gì KHÔNG yêu cầu tạo ra một sản phẩm.
- image: yêu cầu vẽ hoặc tạo ảnh, logo, poster, icon, minh hoạ, và THIẾT KẾ giao diện UI/UX, mockup, wireframe màn hình app hoặc web (chỉ thiết kế hình để dán vào Figma, không yêu cầu code).
- video: yêu cầu dựng một video ngắn, motion graphics, quảng cáo, clip.
- film: yêu cầu làm phim hoặc câu chuyện nhiều cảnh có kịch bản.
- code: yêu cầu viết, sửa hoặc xây dựng code, script, ứng dụng, website, API.
Trả lời ĐÚNG MỘT TỪ: chat, image, video, film hoặc code. Không giải thích.

Yêu cầu VIẾT BÀI / nội dung marketing (kể cả kèm ảnh minh họa hoặc xuất ZIP) thuộc chat. Yêu cầu TẠO ẢNH có cảnh laptop, dashboard, giao diện phần mềm bên trong vẫn thuộc image, không phải code. Chỉ tạo website khi website chạy được hoặc mã nguồn là sản phẩm người dùng yêu cầu.

NGUYÊN TẮC GỐC: ĐỘNG TỪ / MỤC ĐÍCH ở câu yêu cầu quyết định, KHÔNG phải chủ đề của nội dung đi kèm. Nội dung đề mẫu, đề bài, đoạn dán vào có thể toàn là lập trình (python, thuật toán, hàm, web...) nhưng điều đó không có nghĩa người dùng muốn viết code. Hãy tìm câu ra lệnh thật sự của người dùng (thường nằm ở CUỐI tin nhắn) rồi mới quyết định.

Quy tắc (áp dụng từ trên xuống, gặp quy tắc khớp đầu tiên thì dừng):
1. Chào hỏi, cảm ơn, câu hỏi, nhờ giải thích khái niệm: chat.
2. Nhờ gợi ý, đề xuất, liệt kê, brainstorm, tư vấn, ra đề, đặt đề, nghĩ thêm đề tài/ý tưởng/bài tập, tạo đề tương tự từ đề mẫu, nhận xét, đánh giá, so sánh, phân tích, tóm tắt, dịch, viết lại văn bản: chat, KỂ CẢ khi đề mẫu hoặc chủ đề là lập trình. Ví dụ: "Đề mẫu: quản lý sinh viên bằng Python... Gợi ý thêm 10 đề tài tương tự" là chat. "Cho vài ý tưởng đồ án web" là chat. "Đề này thuộc dạng gì, cho đề khác" là chat.
3. Chỉ chọn code khi người dùng RA LỆNH TRỰC TIẾP tạo, sửa hoặc XÓA/DỌN file của sản phẩm code (ví dụ \"xóa file không cần thiết\", \"dọn file thừa\", \"bỏ file này đi\" là code): "viết code", "code giúp", "làm bài này", "giải bài này bằng python", "tạo app/website/script/API", "sửa lỗi này", "thêm chức năng vào code", hoặc đưa yêu cầu về file code như "mỗi bài một file", "tách từng bài thành file riêng". Ví dụ: "Viết code cho 5 đề tài trên, mỗi đề một file" là code.
4. Tin nhắn vừa nhờ gợi ý vừa ra lệnh viết code trong cùng một lượt: chọn code.
5. Chỉ chọn image, video, film khi người dùng thực sự muốn TẠO RA sản phẩm đó.
6. Có file đính kèm là code hoặc lỗi kèm lời nhờ sửa: code. Đính kèm chỉ để tham khảo mà lời nhắn là hỏi hoặc nhờ gợi ý: chat.
7. Tin nhắn chỉ mô tả nội dung cần làm mà không có động từ rõ ràng thì ưu tiên chức năng của tab hiện tại (nếu tab hiện tại là chat thì chọn chat). Tab hiện tại là code không làm tăng khả năng chọn code cho các tin nhắn khớp quy tắc 1 và 2.`;
  const r = await callClaude({ ...env, NO_FALLBACK: "" }, { system, user: `Tab hiện tại: ${current}\nFile đính kèm: ${names.join(", ") || "không có"}\nTin nhắn: ${prompt}`, files: [], maxTokens: 20 });
  if (r.error) return json({ intent: "" });
  const m = String(r.text || "").toLowerCase().match(/\b(chat|image|video|film|code)\b/);
  return json({ intent: m ? m[1] : "" });
}

// Lập kế hoạch website, tuỳ chọn tham khảo web cùng chủ đề trước (kết quả có thêm "research").
export async function planSite(args) {
  if (!args.research) return planSiteCore(args);
  const rs = await designResearch({ prompt: args.prompt, env: args.env, kind: "site" });
  const res = await planSiteCore({ ...args, prompt: (args.prompt || "") + rs.block });
  if (res.status !== 200) return res;
  const data = await res.json();
  data.research = { sources: rs.sources, note: rs.note, used: !!rs.block };
  return json(data);
}
