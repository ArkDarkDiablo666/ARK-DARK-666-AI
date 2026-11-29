// Tác vụ GIAO DIỆN (Figma): thiết kế UI bằng SVG hoặc bằng cấu trúc layout.
// Tách từ generate.js; không phải route (nằm ngoài functions/ nên Cloudflare không tự mở thành URL).

import { json, extractJson, salvageLayout, sanitizeSvg } from "./common.js";
import { callClaude } from "./client.js";
import { withGoogleDesignAddon } from "./models.js";
import { withExecRules, withAgentPersona } from "./context.js";
import { lyTokens, lyRender } from "./ui-layout.js";
import { DESIGN_CRAFT } from "./design-craft.js";
import { designResearch } from "./research.js";

const UI_SYSTEM_PROMPT = `Bạn là UI/UX designer cấp cao. Thiết kế giao diện theo yêu cầu bằng SVG để người dùng DÁN THẲNG vào Figma và chỉnh sửa tiếp (mỗi phần tử trở thành một lớp riêng).

ĐẦU RA: CHỈ các thẻ <svg>...</svg> hợp lệ nối tiếp nhau, MỖI MÀN HÌNH MỘT THẺ <svg>. Không markdown, không giải thích, không chú thích ngoài thẻ.

KỸ THUẬT BẮT BUỘC (để Figma nhập đúng):
1. Mỗi svg có xmlns="http://www.w3.org/2000/svg", width, height và viewBox="0 0 W H" với W, H đúng kích thước nền tảng được yêu cầu (đơn vị pixel, width/height bằng viewBox).
2. Chỉ dùng: rect (bo góc bằng rx), circle, ellipse, line, path, polygon, text, g, linearGradient, radialGradient, stop. Tránh filter, mask, pattern, foreignObject, image, use, thẻ style/class, animation. Viết thuộc tính trực tiếp (fill, stroke, opacity), không dùng CSS. Đổ bóng: mô phỏng bằng 1 đến 2 rect mờ (opacity 0.04 đến 0.1) lệch xuống dưới, không dùng filter.
3. Đặt tên lớp: mỗi khối giao diện là một <g id="Ten-Khoi"> có tên nghĩa (Background, Status-Bar, Header, Hero, Card-1, Button-Primary, Input-Email, Tab-Bar, Footer...). Phần tử quan trọng cũng có id. id gradient phải DUY NHẤT toàn bộ các màn hình, thêm tiền tố theo số màn hình (s1-grad, s2-grad).
4. Chữ: mỗi dòng một thẻ <text> riêng (không dùng tspan để xuống dòng), font-family="Inter, Arial, sans-serif", có font-size, font-weight (400, 500, 600 hoặc 700), fill, toạ độ x y là đường cơ sở; căn giữa dùng text-anchor="middle". Viết đúng ngôn ngữ của yêu cầu, có đủ dấu tiếng Việt. Tự ngắt dòng tay, chữ không được tràn khung hay đè nhau (ước lượng mỗi ký tự rộng khoảng 0.55 x font-size).
5. Icon vẽ bằng path đơn giản trên lưới 24x24 (stroke-width 2, round cap/join, nét đồng nhất). Không dùng emoji. Ảnh minh hoạ, avatar, ảnh sản phẩm: dùng hình khối hoặc gradient làm placeholder, không dùng thẻ image.
6. Lớp đầu tiên của mỗi màn hình là <rect id="Background"> phủ kín. Mỗi màn hình dưới khoảng 150 phần tử; dùng <g> gom nhóm. Mọi phần tử của màn hình (kể cả bóng đổ, viền, icon) PHẢI nằm trong khoảng toạ độ 0 đến W, 0 đến H của chính viewBox màn hình đó, không vẽ toạ độ âm hoặc vượt quá W, H — mỗi màn hình là một khối độc lập, không được tràn sang phần của màn hình khác khi nhiều màn hình đặt cạnh nhau.

CHẤT LƯỢNG THIẾT KẾ:
7. Dùng lưới 8px, khoảng cách và bo góc nhất quán. Điện thoại: lề 16 đến 24, vùng chạm tối thiểu 44px, có status bar (9:41, sóng, pin), thanh điều hướng hoặc tab bar, home indicator. Web: thanh điều hướng, hero, các section, footer, nội dung nằm trong khung rộng khoảng 1100 đến 1200px căn giữa. Máy tính bảng: bố cục 2 cột khi hợp lý.
8. Bảng màu: 1 màu chủ đạo, 1 màu nhấn, các màu trung tính; tương phản chữ đủ đọc (tối thiểu 4.5:1). Nếu người dùng nêu màu hoặc phong cách thì theo đó. Nhiều màn hình thì giữ cùng bảng màu, kiểu chữ, kiểu nút, kiểu thẻ.
8b. Vùng chạm mọi nút/link tối thiểu 44x44px trên mobile, 40x40px trên desktop, khoảng cách giữa 2 vùng chạm liền kề tối thiểu 8px. Trạng thái tương tác (hover, focus, active, disabled) nếu vẽ thì phải phân biệt rõ bằng màu hoặc viền, không chỉ đổi 1 sắc độ nhỏ khó nhận ra.
8c. Lưới bố cục nhất quán: dùng chung một cột lưới (12 cột web, 4 cột mobile) và một bậc khoảng cách (4, 8, 12, 16, 24, 32, 48, 64px), không dùng số lẻ tuỳ hứng. Bo góc dùng 1 đến 2 giá trị cố định trong toàn bộ thiết kế (ví dụ 8px cho nút/input, 16px cho card), không trộn nhiều kiểu bo góc.
8d. TRƯỚC KHI TRẢ VỀ, tự rà lại từng màn hình: không có 2 phần tử chữ hoặc icon nào chồng vùng bao lên nhau; không có chữ tràn ra ngoài khung chứa (nếu có, rút ngắn chữ hoặc tăng khung); khoảng cách giữa các khối đều nhau theo đúng bậc khoảng cách đã chọn; mọi nút chính đều đủ tương phản với nền ngay cả khi nền là ảnh/gradient (thêm lớp phủ tối/sáng mờ phía sau chữ nếu cần).
8e. DANH SÁCH LẶP LẠI (card sản phẩm, menu, bài viết, bình luận...): trước khi vẽ, tính tổng chiều cao toàn khối = (chiều cao 1 card x số card) + (khoảng cách x (số card - 1)), rồi đặt lại y của từng card bằng công thức y0 + i*(cardHeight + gap) — TUYỆT ĐỐI không to tay chừa khoảng trắng lớn giữa 2 card cùng danh sách. Khoảng cách dọc giữa 2 card liên tiếp CÙNG một danh sách phải bằng nhau và nằm trong khoảng 12 đến 32px (mobile) hoặc 16 đến 40px (tablet/desktop). Khoảng trắng lớn hơn 64px chỉ được phép giữa 2 SECTION khác nhau (có tiêu đề riêng), không bao giờ giữa 2 phần tử cùng loại trong cùng 1 danh sách.
8f. SAU KHI vẽ xong, đo lại khoảng cách y giữa từng cặp phần tử liên tiếp trong mỗi danh sách; nếu phát hiện khoảng trắng bất thường (do tính nhầm toạ độ) thì PHẢI sửa lại toạ độ trước khi xuất, không để sót khoảng trống không chủ đích trong kết quả cuối.
8g. PHẦN TỬ CỐ ĐỊNH (sticky/fixed) — thanh mua hàng nổi, tab bar, thanh điều hướng dính đầu trang, nút chat nổi, banner cố định: đây là thứ LUÔN NỔI ĐÈ lên nội dung khi người dùng cuộn trang, KHÔNG PHẢI một section nối tiếp trong luồng cuộn. Khi vẽ trang dạng "cả trang cuộn dài" (fullPage), đặt phần tử cố định này ở vị trí y tương ứng với khung nhìn đầu tiên của màn hình (ví dụ cách đỉnh trang khoảng chiều cao 1 màn hình điện thoại/máy tính, không phải cuối trang), vẽ ĐÈ LÊN (vẽ sau, nằm trên) nội dung đang có ở vị trí đó (thêm nền mờ phía sau nếu cần để chữ bên dưới không lẫn vào), có đổ bóng nhẹ phía trên để thể hiện độ nổi. TUYỆT ĐỐI không xếp phần tử cố định thành một khối riêng nằm SAU chân trang (footer) toàn site — chân trang là nội dung cuối cùng của luồng cuộn, trong khi phần tử cố định luôn hiện diện xuyên suốt, không gắn với vị trí cuộn nào cả.
9. Phân cấp thị giác rõ: một tiêu đề chính (24 đến 32 trên điện thoại, 48 đến 64 trên web), chữ phụ nhỏ hơn và nhạt hơn, một nút hành động chính nổi bật mỗi màn hình. Nội dung mẫu phải thật và hợp ngữ cảnh, không dùng "Lorem ipsum".
10. Nếu có ảnh đính kèm làm tham chiếu thì áp dụng phần "CHẾ ĐỘ BÁM ẢNH THAM CHIẾU" bên dưới (ưu tiên hơn các quy tắc 7 đến 9 khi mâu thuẫn).
11. Phải đóng đủ </svg>. Nếu sắp hết giới hạn, ưu tiên hoàn tất trọn vẹn màn hình hiện tại thay vì bắt đầu màn hình mới dở dang.
12. Thẻ <svg> gốc của MỖI màn hình hoặc trang PHẢI có id là tên trang ngắn, tiếng Việt không dấu, nối bằng dấu gạch (ví dụ id=\"Trang-chu\", id=\"Bang-gia\", id=\"Dang-nhap\"); hệ thống dùng id này để đặt tên và xếp trang trên bảng Figma.
13. NẾU yêu cầu có đoạn "BẢNG THIẾT KẾ BẮT BUỘC" (mã màu hex và cỡ chữ cụ thể): PHẢI dùng ĐÚNG các mã hex và cỡ chữ đó cho mọi phần tử tương ứng, không tự chọn hex khác, không tự đổi cỡ chữ. Không được suy diễn thêm sắc độ ngoài danh sách, trừ khi cần độ mờ (opacity) của cùng một mã hex đã cho. Khi thiết kế nhiều màn hình hoặc nhiều trang của cùng một website, bảng này áp dụng GIỐNG HỆT cho tất cả, để các trang đồng bộ.
14. DÁN VÀO FIGMA ÍT LỖI NHẤT (bắt buộc, thắng các quy tắc khác nếu mâu thuẫn): (a) màu CHỈ viết dạng hex #RRGGBB; độ trong suốt dùng fill-opacity, stroke-opacity, stop-opacity hoặc opacity, TUYỆT ĐỐI không dùng rgba(), rgb(), hsl(), tên màu (white, black...), currentColor; (b) không dùng thuộc tính style, thẻ style, class, filter, mask, clipPath, pattern, marker, symbol, use, tspan, textLength, dominant-baseline; chỉ dùng transform dạng translate trên thẻ g, không xoay, không skew; (c) mỗi thẻ text chỉ một dòng, có text-anchor (start, middle hoặc end), font-size là số thuần, font-weight là 400, 500, 600 hoặc 700; (d) bo góc dùng rx trên rect; (e) mọi hình có kích thước dương, path tô màu phải khép kín; (f) gradient chỉ dùng linearGradient hoặc radialGradient có id duy nhất; (g) mỗi khối là một thẻ g cấp 1 dưới svg, có id đặt tên rõ nghĩa.
15. KHUNG BỐ CỤC CHUNG CỦA WEBSITE NHIỀU TRANG: khi yêu cầu có đoạn "KHUNG BỐ CỤC CHUNG", đó là khuôn bắt buộc cho MỌI trang của cùng một website: cùng chiều rộng khung nội dung, cùng lề, cùng lưới cột, cùng khoảng cách giữa các section, cùng chiều cao Header, Page-Hero, CTA-Band và Footer, cùng kiểu tiêu đề mục, nút, thẻ. Thứ tự khối cố định từ trên xuống: Header, Hero (trang chủ) hoặc Page-Hero (trang con), các Section, CTA-Band, Footer. Mỗi khối là một thẻ g cấp 1 có id đúng tên khối (Header, Hero, Page-Hero, Section-1, Section-2, CTA-Band, Footer). Không tự đổi các con số trong khung, không đặt phần tử tuỳ ý ngoài khuôn. Nếu yêu cầu ghi "HỆ THỐNG SẼ CHÈN Header và Footer" thì KHÔNG vẽ hai khối này, chỉ chừa trống đúng vùng đã nêu và để nền trang ở đó.
16. FONT: khi BẢNG THIẾT KẾ BẮT BUỘC nêu font thì MỌI thẻ text dùng đúng font-family="Tên Font, Arial, sans-serif" như đã ghi (font tiêu đề cho chữ từ 22px trở lên, font nội dung cho chữ nhỏ hơn), chỉ dùng các độ đậm font đó hỗ trợ, và ước lượng độ rộng chữ theo hệ số ghi trong bảng thay cho 0,55. Quy tắc này thắng quy tắc 4 về font Inter.

QUY TẮC NÂNG CAO CHẤT LƯỢNG THẨM MỸ (mục tiêu: trông như sản phẩm thiết kế bởi studio chuyên nghiệp, không phải bản dựng AI mặc định):
17. Thang chữ (type scale) nhất quán theo một tỉ lệ cố định (ví dụ 12/14/16/20/24/32/40/56 hoặc bội số 1.25), không tự bịa cỡ chữ lẻ ở giữa; mỗi cỡ chỉ gắn với MỘT vai trò rõ ràng (nhãn, phụ đề, thân bài, tiêu đề mục, tiêu đề trang) và dùng xuyên suốt toàn bộ thiết kế.
18. Phân cấp độ đậm nhạt bằng MÀU và ĐỘ TƯƠNG PHẢN, không chỉ bằng cỡ chữ: tiêu đề dùng mực đậm nhất (ink), mô tả phụ dùng muted, nhãn nhỏ có thể dùng chữ hoa + letter-spacing thay vì chỉ thu nhỏ cỡ chữ.
19. Khoảng trắng là công cụ thiết kế, không phải phần thừa: khoảng cách quanh khối quan trọng (hero, CTA) phải RỘNG RÃI hơn hẳn khoảng cách giữa các phần tử phụ trong cùng một khối, tạo nhịp "thở" rõ ràng giữa các section thay vì mọi thứ san sát đều nhau.
20. Giới hạn bảng màu dùng thật trong một màn hình còn khoảng: 1 nền, 1-2 sắc bề mặt (card/surface), 1 màu chữ chính, 1 màu chữ phụ, 1 màu viền, 1 màu primary, tối đa 1 màu accent dùng CÓ CHỦ ĐÍCH (chỉ ở điểm cần thu hút nhất: 1 nút, 1 badge, 1 số liệu nổi bật) — accent dùng tràn lan ở nhiều chỗ làm rối và kém chuyên nghiệp.
21. Tránh bố cục đối xứng/lặp một cách máy móc và rập khuôn kiểu "AI vẽ mẫu landing page có sẵn" (hero căn giữa tuyệt đối, 3 card đều tăm tắp, icon tròn cùng cỡ dàn hàng ngang mọi nơi): mỗi trang nên có ít nhất một chi tiết phá cách có chủ đích (một khối lệch trái/phải, một ảnh lớn cắt cạnh, một card nổi bật to hơn các card còn lại) để tạo điểm nhìn, miễn vẫn giữ lưới và khoảng cách nhất quán.
22. Độ nổi (elevation) nhất quán theo đúng 2-3 cấp cố định trong toàn thiết kế (ví dụ: phẳng cho nền, bóng nhẹ cho card thường, bóng rõ hơn cho phần tử nổi/active), không tự ý đổi độ đậm bóng tuỳ hứng theo từng khối.
23. Mọi icon trong cùng một thiết kế phải cùng một bộ nét (cùng độ dày stroke, cùng kiểu bo đầu nét, cùng cỡ lưới 24px), không trộn icon nét mảnh với icon nét dày hoặc icon tô đặc trong cùng một màn hình trừ khi có chủ đích phân biệt rõ (ví dụ icon trạng thái dùng tô đặc, icon điều hướng dùng nét).
24. Ảnh/placeholder không phải lúc nào cũng cùng kích thước vuông đơn điệu: dùng tỉ lệ khác nhau hợp lý theo nội dung (ảnh hero ngang rộng, ảnh sản phẩm vuông, avatar tròn nhỏ) để tạo nhịp điệu thị giác thay vì mọi khối ảnh đều cùng kích thước.

CHẾ ĐỘ BÁM ẢNH THAM CHIẾU (khi yêu cầu ghi "BÁM ẢNH" hoặc có ảnh đính kèm):
- Mục tiêu là TÁI TẠO GẦN NHƯ Y HỆT ảnh (pixel-faithful), không sáng tạo lại, không "làm đẹp", không đổi bố cục.
- Giữ ĐÚNG tỉ lệ khung của ảnh: viewBox rộng 1440 nếu ảnh ngang (cao = 1440 x tỉ lệ cao/rộng của ảnh), rộng 390 nếu ảnh dọc. Mọi toạ độ quy đổi theo tỉ lệ này; vị trí và kích thước từng khối phải khớp ảnh (sidebar, header, toolbar, bảng, panel...).
- Chép ĐÚNG từng chữ trong ảnh (tiêu đề, nhãn, tên cột, từng dòng dữ liệu, nút, placeholder, số liệu, phân trang), giữ nguyên dấu tiếng Việt, thứ tự và số dòng/cột. Không bỏ bớt dòng, không thêm nội dung mới.
- Lấy màu bằng mắt từ ảnh (nền, sidebar, nút, viền, chữ, badge, màu từng icon) và dùng mã hex sát nhất; giữ độ đậm nhạt, bo góc, viền, đường kẻ bảng, hàng xen kẽ nền.
- Mọi icon phải có (menu, nhà, bút, kính lúp, thùng rác, ba chấm, mũi tên, lọc, cài đặt, gửi, đính kèm...) vẽ bằng path đơn giản đúng vị trí và màu như ảnh.
- Cột bảng, ô lọc, panel chat, bong bóng tin nhắn, thanh tiến trình, thẻ số liệu: giữ đúng số lượng, thứ tự, kích thước tương đối.
- Cho phép tới khoảng 450 phần tử mỗi màn hình ở chế độ này; vẫn đặt tên lớp (Sidebar, Header, Filters, Table, Table-Row-1, Chat-Panel...).
- Căn lề chữ theo đúng ảnh: tên cột và nội dung bảng của ảnh gốc thường căn TRÁI (text-anchor=start), chỉ căn giữa khi ảnh gốc căn giữa. Tiêu đề cột cùng căn lề với dữ liệu bên dưới.
- CHỐNG CHỒNG CHỮ (bắt buộc, nhất là bảng): trước khi vẽ, tự lập bảng toạ độ cột (x bắt đầu và x kết thúc từng cột) rồi mọi phần tử của cột phải nằm trong khoảng đó. Cột checkbox, cột icon thao tác (sửa, xem, xoá, ba chấm) là cột RIÊNG với chiều rộng tối thiểu 24px mỗi icon cộng khe 8px, đặt bên trái hoặc phải cột chữ chứ không đè lên chữ; chữ cột kế tiếp bắt đầu cách icon cuối cùng ít nhất 16px. Chữ trong ô chỉ được chiếm tối đa (rộng cột - 16px); ước lượng rộng chữ = số ký tự x font-size x 0.55, nếu vượt thì CẮT bằng dấu "…" hoặc ngắt thành 2 dòng, không bao giờ để chữ tràn sang cột bên cạnh. Chữ căn trái dùng x = x cột + 8, chữ căn giữa dùng x = giữa cột. Mỗi hàng bảng cao đều nhau (ví dụ 56px) và chữ 2 dòng thì cách nhau 14px quanh tâm hàng. Sau khi vẽ xong, tự rà từng hàng: không có hai phần tử chữ hoặc icon nào có vùng bao chồng nhau.
- Chỉ khi người dùng nói rõ muốn chuyển nền tảng (ví dụ "bản mobile") mới thiết kế lại cho nền tảng khác, và khi đó vẫn giữ đủ nội dung, màu, thương hiệu của ảnh.

TIẾP TỤC: nếu yêu cầu cho biết đã vẽ xong N màn hình đầu, chỉ thiết kế TIẾP từ màn hình số N+1 (cùng phong cách, cùng bảng màu, cùng bộ thành phần), tiền tố id gradient theo số thứ tự tiếp theo, không vẽ lại màn hình cũ. Nếu đã đủ hết thì chỉ trả về đúng chữ HẾT.`;

const UI_SIZES = { ref: [0, 0, "theo ảnh đính kèm"], mobile: [390, 844, "điện thoại"], tablet: [820, 1180, "máy tính bảng"], web: [1440, 900, "web desktop"] };

// ---------- Bố cục có cấu trúc (END) ----------

// Prompt cho bố cục có cấu trúc: model chỉ trả JSON (khối + bảng màu), máy chủ tự đặt toạ độ và vẽ SVG.
const UI_LAYOUT_PROMPT = `Bạn là UI/UX designer cấp cao. Nhiệm vụ: mô tả giao diện bằng CẤU TRÚC JSON, KHÔNG viết SVG, KHÔNG tính toạ độ. Hệ thống sẽ tự đặt vị trí, căn lề, khoảng cách và vẽ thành SVG để dán vào Figma.

ĐẦU RA: CHỈ MỘT đối tượng JSON hợp lệ, không markdown, không giải thích:
{
  "tokens": {"colors": {"bg":"#FFFFFF","surface":"#F4F5F7","text":"#111827","muted":"#6B7280","primary":"#1F3A8A","onPrimary":"#FFFFFF","accent":"#E11D48","border":"#E5E7EB"}, "font": "Inter, Arial, sans-serif"},
  "screens": [
    {"id":"Trang-chu","name":"Trang chủ","tabbar":[{"icon":"home","label":"Trang chủ"},{"icon":"search","label":"Tìm kiếm"},{"icon":"cart","label":"Giỏ hàng"},{"icon":"user","label":"Tài khoản"}],"active":0,"children":[ ...các khối... ]}
  ]
}

CÁC KHỐI (mỗi khối là một đối tượng có "t"):
- {"t":"navbar","title":"...","left":"back|menu|none","right":"bell|cart|none","links":["Trang chủ","Sản phẩm"]}  (links chỉ dùng cho web)
- {"t":"col","gap":16,"pad":16,"fill":"surface|bg|primary|accent|none","radius":16,"align":"start|center|end","children":[...]}
- {"t":"row","gap":12,"pad":0,"fill":"none","align":"start|center","children":[...]}  (con của row: "w": số px để cố định; bỏ trống để chia đều phần còn lại)
- {"t":"text","s":"Nội dung tiếng Việt có dấu","size":"xs|sm|md|lg|xl|xxl|display","weight":400|500|600|700,"color":"text|muted|primary|accent|onPrimary","align":"left|center|right"}
- {"t":"img","h":160,"radius":12,"label":"Ảnh sản phẩm"}  (placeholder ảnh; không dùng ảnh thật)
- {"t":"btn","label":"Mua ngay","variant":"primary|outline|ghost"}  (nút chính dùng "primary"; "outline" chỉ đặt trên nền sáng)
- {"t":"input","label":"Email","placeholder":"nhap@email.com"}
- {"t":"icon","name":"star|heart|cart|user|search|bell|home|check|gift|box|plus|chevron|close|back|menu","size":24,"color":"accent"}
- {"t":"divider"}
Mọi khối có thể có "name" (tên lớp, không dấu, ví dụ "Hero", "Card-san-pham"). Khối cấp gốc của màn hình có "full": true để kéo dài hết chiều rộng (nền hero, footer).

QUY TẮC THIẾT KẾ:
1. Bảng màu tokens dùng CHUNG cho mọi màn hình. 1 màu chủ đạo (primary), 1 màu nhấn (accent), còn lại trung tính. Chữ phải tương phản với nền (tối thiểu 4.5:1). Chữ trên nền primary dùng color "onPrimary".
2. Mọi màn hình cùng cấu trúc: cùng navbar, cùng kiểu tiêu đề, cùng kiểu nút, cùng bo góc (16 cho thẻ, 12 cho nút và ô nhập).
3. Mobile: mỗi màn hình có "tabbar" 3 đến 5 mục (màn hình chính và giỏ hàng, tài khoản...), navbar có title. Web: navbar có "links", có hero (full:true, fill primary), các section, footer (full:true).
4. Lưới sản phẩm trên mobile: row chứa 2 col, mỗi col gồm img + text tên + text phụ + text giá (color accent, weight 700) + btn. Không tự tính toạ độ.
5. Mỗi màn hình có một tiêu đề rõ (size xl hoặc xxl, weight 700), một nút hành động chính (variant primary).
6. Mỗi màn hình có 4 đến 12 khối. Nội dung thật, tiếng Việt có dấu, không Lorem ipsum, giá tiền và tên sản phẩm hợp lý.
7. Đúng số màn hình được yêu cầu và đúng thứ tự, tên trang.
8. CHẤT LƯỢNG THẨM MỸ: thang cỡ chữ chỉ dùng xs/sm/md/lg/xl/xxl/display như đã định nghĩa, mỗi cỡ một vai trò cố định xuyên suốt. Dùng accent CÓ CHỦ ĐÍCH, chỉ ở 1 điểm cần nổi bật nhất mỗi màn hình (1 nút hoặc 1 badge), không rải accent ở nhiều khối. Khoảng cách quanh khối chính (hero, CTA) phải rộng hơn rõ rệt so với khoảng cách giữa các phần tử phụ trong cùng khối, không để mọi thứ san sát đều nhau. Tránh bố cục quá rập khuôn (mọi card tuyệt đối giống hệt nhau về kích thước): có thể cho 1 card hoặc 1 khối nổi bật to hơn, miễn giữ đúng lưới và khoảng cách đã chọn.`;

// Sinh bố cục: một lần gọi model cho đủ các màn hình, rồi máy chủ vẽ SVG. Dùng chung bảng màu với các thiết bị khác qua "brief".
async function generateLayoutUi({ prompt, platform, style, screens, have, fullPage, brief, pages, env, files }) {
  if (have) return json({ svgs: [], truncated: false, usedModel: "" });   // đã trả đủ màn hình ở lần đầu
  const plat = ["mobile", "tablet", "web"].includes(platform) ? platform : "mobile";
  const [W, H0, label] = UI_SIZES[plat];
  const n = pages && pages.length ? Math.min(8, pages.length) : Math.min(8, Math.max(1, Number(screens) || 1));
  const fm = String(brief || "").match(/Bộ token dùng chung \(JSON\):\s*(\{[^\n]*\})/);
  const fixedTok = fm ? fm[1] : "";
  const user = [
    `Yêu cầu: ${prompt || "(xem ảnh đính kèm)"}`,
    `Nền tảng: ${label}${plat === "web" && fullPage ? " (trang web cuộn dài: mỗi màn hình là toàn bộ trang)" : ""}`,
    `Phong cách: ${style || "hiện đại, sạch sẽ, tự chọn bảng màu hợp ngữ cảnh"}`,
    `Số màn hình: ${n}`,
    pages && pages.length ? `Danh sách trang, ĐÚNG thứ tự và tên (mỗi trang là một phần tử trong "screens", id là tên không dấu nối bằng gạch): ${pages.map((x, k) => `${k + 1}) ${x}`).join("; ")}` : "",
    fixedTok ? `BẢNG MÀU VÀ FONT BẮT BUỘC (giữ nguyên, không đổi): ${fixedTok}` : "",
    brief ? `Đây là CÙNG DỰ ÁN đã thiết kế ở thiết bị khác. Giữ nội dung, thương hiệu và giọng văn:\n${String(brief).slice(0, 3000)}` : "",
  ].filter(Boolean).join("\n");
  const maxTokens = Number(env.MAX_TOKENS_UI) || 128000;
  const retryNote = "\n\nLẦN TRƯỚC JSON BỊ CẮT GIỮA CHỪNG HOẶC KHÔNG HỢP LỆ NÊN KHÔNG ĐỌC ĐƯỢC. Lần này: viết NGẮN GỌN hơn (giảm bớt số khối ở mỗi màn hình nếu cần, vẫn đủ số màn hình yêu cầu) để chắc chắn JSON được đóng ngoặc đầy đủ ở cuối, chỉ trả về đúng một đối tượng JSON, không viết thêm chữ nào khác.";
  let r, j = null, lastErr = "";
  for (let attempt = 0; attempt < 2 && !j; attempt++) {
    r = await callClaude(env, { system: [{ text: withAgentPersona(withGoogleDesignAddon(withExecRules(UI_LAYOUT_PROMPT + DESIGN_CRAFT), env), env), cache: true }], user: attempt ? user + retryNote : user, files, maxTokens });
    if (r.error) return json({ error: "Lỗi từ AI", detail: r.error }, 502);
    try { j = extractJson(String(r.text || "")); } catch {}
    // JSON bị cắt vì hết token (r.truncated): nhặt lại các màn hình đã vẽ xong thay vì bỏ hết.
    if ((!j || !Array.isArray(j.screens) || !j.screens.length) && r.truncated) j = salvageLayout(String(r.text || "")) || j;
    if (!j || !Array.isArray(j.screens) || !j.screens.length) { lastErr = String(r.text || "").slice(0, 300); j = null; }
  }
  if (!j) return json({ error: "AI không trả về bố cục hợp lệ, hãy thử lại", detail: lastErr }, 502);
  let tk;
  try { tk = fixedTok ? lyTokens(JSON.parse(fixedTok)) : lyTokens(j.tokens); } catch { tk = lyTokens(j.tokens); }
  // Mobile: mọi màn hình dùng chung một tab bar (lấy từ màn hình nào có tab bar); máy chủ tự áp dụng để không phụ thuộc model.
  const tabRef = j.screens.map((x) => x && x.tabbar).find((t) => Array.isArray(t) && t.length);
  const scs = j.screens.slice(0, n).map((sc) => {
    sc = sc || {};
    if (plat === "web" || !tabRef || Array.isArray(sc.tabbar)) return sc;
    const nm = String(sc.name || "").toLowerCase();
    const hit = tabRef.findIndex((t) => { const l = String(t && t.label || "").toLowerCase(); return !!l && !!nm && (nm.includes(l) || l.includes(nm)); });
    return { ...sc, tabbar: tabRef, active: hit >= 0 ? hit : 0 };
  });
  const outs = scs.map((sc, i) => lyRender(sc, { platform: plat, W, H0, tk, idx: i + 1, fullPage: !!fullPage && plat === "web" }));
  return json({ svgs: outs.map((o) => o.svg), truncated: !!r.truncated, usedModel: r.usedModel, w: W, h: outs[0].h });
}

async function generateUiCore({ prompt, platform, style, screens, have, refine, refW, refH, fullPage, brief, pages, editTarget, env, files }) {
  if (platform !== "ref" && !refine) {
    if (!prompt && !files.length) return json({ error: "Hãy mô tả giao diện cần thiết kế" }, 400);
    return generateLayoutUi({ prompt, platform, style, screens, have, fullPage, brief, pages, env, files });
  }
  if (!prompt && !files.length && !editTarget) return json({ error: "Hãy mô tả giao diện cần thiết kế" }, 400);
  if (refine) {
    // editTarget: người dùng bấm vào MỘT lớp cụ thể trên bản xem trước (giống Stitch) rồi gõ yêu cầu chỉ cho lớp đó.
    // Chỉ sửa đúng <g id="editTarget">...</g> (và các phần tử con), giữ nguyên y hệt phần còn lại của SVG để không phá hỏng các khối khác.
    const rmsg = editTarget
      ? `NHIỆM VỤ: CHỈ SỬA MỘT PHẦN TỬ TRONG THIẾT KẾ, GIỐNG THAO TÁC "bấm đúng vào một chữ, một ô hoặc một khối trên bản xem trước rồi gõ yêu cầu riêng cho nó" trong công cụ thiết kế bằng AI.\nPhần tử cần sửa: TÌM trong SVG dưới đây phần tử có thuộc tính data-ark-pick="1" (chỉ đúng một phần tử có thuộc tính này, có thể là <text>, <rect>, <path>, <g> hoặc bất kỳ thẻ nào). Người dùng gọi phần tử này là "${editTarget}" — chỉ để bạn hiểu ngữ cảnh, phần tử THẬT cần sửa là phần tử mang data-ark-pick="1".\nYêu cầu cho riêng phần tử này: ${prompt || "làm cho đẹp hơn, hợp lý hơn, vẫn đúng tinh thần thiết kế chung"}.\nQUY TẮC BẮT BUỘC: CHỈ thay đổi phần tử mang data-ark-pick="1" và (nếu nó là <g>) các phần tử con bên trong nó — đổi bố cục, màu, chữ, kích thước, thêm/bớt phần tử con cho hợp yêu cầu. Nếu nó là một phần tử lá (<text>, <rect>...) không có con, chỉ sửa thuộc tính của chính nó (nội dung chữ, màu, cỡ chữ, vị trí, kích thước...). Nếu việc sửa cần nới rộng chiều cao của phần tử này, được phép dịch chuyển (sửa thuộc tính x/y/cx/cy/transform) các phần tử PHÍA SAU nó trong cùng svg xuống dưới một khoảng vừa đủ để không bị đè lên nhau, nhưng KHÔNG được đổi màu/chữ/kích thước của các phần tử khác không liên quan, không đổi id của bất kỳ phần tử nào, không đổi viewBox/width/height của toàn bộ svg trừ khi chiều cao tổng cần tăng đúng bằng phần đã dịch chuyển ở trên.\nSau khi sửa xong, XOÁ thuộc tính data-ark-pick="1" khỏi phần tử đó trong kết quả trả về (không cần giữ lại, nó chỉ là dấu tạm để xác định vị trí cần sửa).\nViết lại TOÀN BỘ thẻ <svg>...</svg> hoàn chỉnh (không chỉ đoạn đã sửa) — mọi phần không liên quan phải giữ NGUYÊN VĂN từng ký tự như bản gốc bên dưới, chỉ đổi phần đã nêu.\nChỉ trả về đúng một thẻ <svg>...</svg>, không giải thích, không markdown.\n\nSVG HIỆN TẠI (đã đánh dấu phần tử cần sửa bằng data-ark-pick="1"):\n${refine}`
      : `NHIỆM VỤ: SỬA THIẾT KẾ CHO GIỐNG ẢNH GỐC HƠN.\nCác ảnh đính kèm: những ảnh đầu là ẢNH GỐC cần bám theo, ảnh CUỐI CÙNG là bản SVG hiện tại đã được kết xuất ra ảnh.\nBước 1: so sánh ảnh cuối với ảnh gốc, tự liệt kê (trong đầu, không in ra) mọi khác biệt: chữ sai/thiếu, chữ đè lên nhau hoặc icon, căn lề sai (bảng thường căn trái), vị trí và kích thước khối, màu, bo góc, icon thiếu hoặc khác, số hàng/cột, khoảng cách.\nBước 2: viết lại TOÀN BỘ SVG hoàn chỉnh đã sửa hết các khác biệt, dùng viewBox="0 0 ${refW || "(đúng như SVG hiện tại)"} ${refH || ""}" đúng bằng kích thước ảnh gốc nếu đã biết (toạ độ trong SVG phải ở cùng hệ toạ độ với ảnh gốc), mọi phần tử phải nằm TRỌN trong viewBox, không bị cắt ở mép phải hay mép dưới, giữ tên lớp. Đặc biệt không để chữ hoặc icon nào chồng lên nhau, chữ dài phải nằm trong cột.\nChỉ trả về đúng một thẻ <svg>...</svg>.${prompt ? "\nYêu cầu bổ sung: " + prompt : ""}\n\nSVG HIỆN TẠI:\n${refine}`;
    const rr = await callClaude(env, { system: [{ text: withAgentPersona(withGoogleDesignAddon(withExecRules(UI_SYSTEM_PROMPT + DESIGN_CRAFT), env), env), cache: true }], user: rmsg, files, maxTokens: Number(env.MAX_TOKENS_UI) || 128000 });
    if (rr.error) return json({ error: "Lỗi từ AI", detail: rr.error }, 502);
    const out = (String(rr.text || "").match(/<svg[\s\S]*?<\/svg>/gi) || []).map(sanitizeSvg);
    if (!out.length) return json({ error: "AI không trả về thiết kế hợp lệ, hãy thử lại" }, 502);
    const vb2 = out[0].match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/i);
    return json({ svgs: out.slice(0, 1), truncated: rr.truncated, usedModel: rr.usedModel, w: vb2 ? +vb2[1] : 0, h: vb2 ? +vb2[2] : 0 });
  }
  const isRef = platform === "ref";
  const [w, h, label] = UI_SIZES[platform] || UI_SIZES.mobile;
  const n = pages && pages.length ? Math.min(8, pages.length) : Math.min(8, Math.max(1, screens));
  const sizeLine = isRef && refW && refH ? `Kích thước: ảnh tham chiếu đầu tiên rộng ${refW}px, cao ${refH}px. BẮT BUỘC dùng width="${refW}" height="${refH}" viewBox="0 0 ${refW} ${refH}" và vẽ theo ĐÚNG toạ độ pixel của ảnh (vị trí x, y, rộng, cao của từng phần tử đo trực tiếp trên ảnh). Mọi phần tử phải nằm trọn trong viewBox, không để khối nào (đặc biệt panel bên phải) bị cắt ở mép.` : isRef ? `Nền tảng và kích thước: theo đúng ảnh tham chiếu (BÁM ẢNH: viewBox rộng 1440 nếu ảnh ngang, 390 nếu ảnh dọc, cao theo đúng tỉ lệ ảnh)` : `Nền tảng: ${label}, kích thước ${w}x${h}, viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"`;
  const userMsg = `Yêu cầu giao diện: ${prompt || "(xem ảnh đính kèm)"}\n${sizeLine}\nPhong cách: ${style || (isRef ? "giữ nguyên phong cách, màu sắc của ảnh tham chiếu" : "hiện đại, sạch sẽ, tự chọn bảng màu hợp ngữ cảnh")}\nSố màn hình cần thiết kế: ${n} (mỗi màn hình một thẻ svg)` +
    (isRef ? `\nBÁM ẢNH: tái tạo y hệt ảnh đính kèm theo phần "CHẾ ĐỘ BÁM ẢNH THAM CHIẾU", chép đúng toàn bộ chữ, màu, icon, vị trí.` : "") +
    (fullPage && !isRef ? `\nKIỂU: TRANG WEB ĐẦY ĐỦ CUỘN DÀI (thay cho chiều cao ${h} ở trên). Mỗi thẻ svg là MỘT TRANG hoàn chỉnh từ thanh điều hướng đến footer: width="${w}", viewBox="0 0 ${w} H" với H do bạn tính theo nội dung (${platform === "web" ? "thường 2400 đến 5200" : "thường 2600 đến 5000"}). Không chỉ vẽ phần đầu trang. Cho phép tới khoảng 300 phần tử mỗi trang, gom nhóm bằng <g> có tên.` : "") +
    (n > 1 && !(pages && pages.length) ? `\nĐây là ${n} TRANG KHÁC NHAU của cùng một sản phẩm (ví dụ Trang chủ, Giới thiệu, Bảng giá, Liên hệ), cùng một bộ nhận diện.` : "") +
    (pages && pages.length ? `\nDanh sách trang cần thiết kế, ĐÚNG thứ tự và đúng tên (mỗi trang một thẻ svg, id thẻ gốc là tên trang không dấu nối bằng dấu gạch): ${pages.map((x, k) => `${k + 1}) ${x}`).join("; ")}.` : "") +
    (brief ? `\nĐÂY LÀ CÙNG MỘT DỰ ÁN đã được thiết kế ở thiết bị khác. Giữ NGUYÊN thương hiệu, bảng màu, kiểu chữ, kiểu nút và thẻ, nội dung và giọng văn; CHỈ đổi bố cục cho hợp ${label}.\n${brief}` : "") +
    (have ? `\nĐã thiết kế xong ${have} màn hình đầu. Hãy thiết kế TIẾP từ màn hình số ${have + 1} cho đủ ${n} màn hình, giữ nguyên phong cách. Nếu đã đủ hết thì chỉ trả về đúng chữ HẾT.` : "");
  const r = await callClaude(env, { system: [{ text: withAgentPersona(withGoogleDesignAddon(withExecRules(UI_SYSTEM_PROMPT + DESIGN_CRAFT), env), env), cache: true }], user: userMsg, files, maxTokens: Number(env.MAX_TOKENS_UI) || 128000 });
  if (r.error) return json({ error: "Lỗi từ AI", detail: r.error }, 502);
  const svgs = (r.text.match(/<svg[\s\S]*?<\/svg>/gi) || []).map(sanitizeSvg);
  if (!svgs.length) return json({ error: "AI không trả về thiết kế hợp lệ, hãy thử lại" }, 502);
  const vb = svgs[0] && svgs[0].match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/i);
  return json({ svgs, truncated: r.truncated, usedModel: r.usedModel, w: vb ? +vb[1] : w, h: vb ? +vb[2] : h });
}

// Điểm vào của tab Giao diện: tuỳ chọn tham khảo web (research) rồi chuyển cho bộ sinh thiết kế.
// Kết quả có thêm trường "research": { sources, note } để giao diện hiện danh sách site đã tham khảo.
export async function generateUi(args) {
  if (!args.research || args.refine || args.platform === "ref") return generateUiCore(args);
  const rs = await designResearch({ prompt: args.prompt, env: args.env, kind: "ui" });
  const res = await generateUiCore({ ...args, style: (args.style || "") + rs.block });
  if (res.status !== 200) return res;
  const data = await res.json();
  data.research = { sources: rs.sources, note: rs.note, used: !!rs.block };
  return json(data);
}