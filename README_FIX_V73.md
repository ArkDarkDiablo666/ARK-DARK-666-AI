# ARK AI V73 — sửa Chat, tạo ảnh, xuất file và cuộn

Ngày: 25/12/2026. Đây là bản mã nguồn đã chỉnh sửa; chưa triển khai lên Cloudflare production và chưa gọi model bằng key thật.

## Thay đổi chính

1. Prompt tạo ảnh có các từ dashboard/giao diện/phần mềm không còn tự bị chuyển thành yêu cầu website. Bộ nhận diện dùng chung ở frontend và backend ưu tiên sản phẩm người dùng yêu cầu.
2. Trong Chat có thể tạo ảnh trực tiếp, hoặc viết bài marketing kèm ảnh. Model văn bản hiện tại được giữ nguyên; phần ảnh dùng model/Agent ảnh đã cấu hình. Ảnh hiển thị cùng câu trả lời và có nút tải.
3. Yêu cầu xuất file tạo file thật trong trình duyệt: ZIP, Markdown, TXT, HTML, DOCX. ZIP chứa nội dung, ảnh đọc được và mã nguồn có tên file. Yêu cầu ngắn như “Đóng gói thành ZIP” dùng câu trả lời trước, không gọi model lại.
4. Kết thúc streaming giữ nguyên các hàng tin nhắn không đổi, bám cuối nếu người dùng đang ở cuối và giữ đoạn đọc nếu người dùng đã cuộn lên.

## Áp dụng vào dự án hiện có

Giải nén và chép nội dung thư mục `ARK-DARK-666-AI` vào bản checkout đang triển khai, thay các file cùng tên. Giữ `.dev.vars`, secret, binding D1/service/Workflow và cấu hình môi trường hiện có. Gói giao lại không chứa `.git`, `.dev.vars`, cache `.wrangler`, bytecode Python hoặc các file backup.

Không cần migration D1 mới cho bốn sửa lỗi này. Không có API key bắt buộc mới. Cần deploy lại cả Pages Functions và tài nguyên frontend, vì router server và bộ nhận diện frontend cùng thay đổi.

Với cách triển khai Wrangler đang dùng, chạy từ thư mục dự án:

```bash
npx wrangler pages deploy . --project-name=ark-dark-666-ai
```

Nếu dự án triển khai qua Git/CI, dùng quy trình hiện tại để nhận cả các file mới. Không chỉ chép `index.html`. Sau deploy, tải lại trang để nhận các script có phiên bản `v=73`.

## Cấu hình ảnh trong Chat

- Gateway hiện có phải cung cấp model tạo ảnh và hỗ trợ endpoint `/images/generations` mà backend ảnh đang dùng.
- Giữ `ANTHROPIC_API_KEY`, `API_BASE_URL`, `API_FORMAT` đang hoạt động. Tên biến key được giữ nguyên kể cả khi gateway dùng định dạng OpenAI.
- Có thể cấu hình `MODEL_IMAGE` ở backend hoặc chọn tại Chat → **Tạo ảnh trong Chat → Model ảnh**. Tên model phải khớp danh sách gateway; không đặt API key vào lựa chọn frontend.
- Khi không có model ảnh raster phù hợp, giao diện báo rõ. Chỉ yêu cầu SVG mới dùng model văn bản để vẽ SVG; không quảng bá SVG là ảnh chụp.
- Prompt yêu cầu tỷ lệ 16:9 được chuyển vào API ảnh; kích thước ảnh thực tế còn phụ thuộc khả năng của model/gateway.

## Yêu cầu dùng thử

```text
Thiết kế hình ảnh marketing công nghệ hiện đại cho phần mềm quản lý sản phẩm Bado Retail, giao diện dashboard tiếng Việt với danh sách sản phẩm, mã sản phẩm, giá bán, số lượng tồn kho và biểu đồ doanh thu, tông màu xanh dương và trắng, bố cục chuyên nghiệp, màn hình laptop đặt trên bàn làm việc, ánh sáng tự nhiên, phong cách SaaS, không sử dụng logo giả, tỷ lệ 16:9, độ phân giải cao.
```

```text
Viết bài marketing Bado Retail kèm 2 ảnh minh họa tỷ lệ 16:9, đóng gói thành ZIP và xuất thêm file Word.
```

```text
Đóng gói bài viết và ảnh ở trên thành ZIP.
```

```text
Tạo website dashboard Bado Retail bằng React.
```

Trường hợp cuối vẫn phải vào luồng Code/Web. Với bài viết không yêu cầu ảnh, hệ thống không tự gọi model ảnh.

## Giới hạn đầu ra

- ZIP tối đa 64 MiB và 200 mục; tối đa 180 file mã nguồn. Ảnh trong Chat tối đa 8 ảnh/lượt, 32 MiB/ảnh.
- Ảnh được lưu ở IndexedDB của trình duyệt đã tạo. Metadata hội thoại đồng bộ không tự đưa bytes ảnh sang thiết bị khác. Nếu trình duyệt không lưu được ảnh, UI cảnh báo để tải ngay; URL ảnh từ nhà cung cấp có thể hết hạn.
- Khi không đọc được bytes một ảnh, đóng ZIP báo lỗi cụ thể, không lặng lẽ bỏ ảnh khỏi gói.
- DOCX giữ văn bản, tiêu đề/in đậm cơ bản và ảnh. HTML giữ nguyên văn bản Markdown an toàn để xem cùng ảnh; đây không phải trình dàn trang xuất bản đầy đủ.
- PDF, XLSX, PPTX chưa được xuất trực tiếp từ Chat trong bản này. Chúng được báo là chưa hỗ trợ; không tạo file giả bằng cách đổi phần mở rộng. Office Studio trong Workspace là luồng riêng và cần bundle V69.

## Kiểm thử đã chạy

```bash
node scripts/test-chat-orchestration-v73.mjs
node scripts/chat_scroll_state_test.mjs
node scripts/chat_artifacts_test.mjs --output ./test-output
python scripts/validate_chat_artifacts.py ./test-output
```

Ba lệnh Node không cần API key. Lệnh Python cuối cần `python-docx` và Pillow, dùng để đọc độc lập bytes ZIP/DOCX/PNG do Node tạo.

Kết quả: 18 ca phân loại + 2 router guard và các luồng `genChat` giả lập đạt; 8 ca trạng thái cuộn đạt; 19 ca đóng gói đạt; 8 kiểm tra định dạng độc lập đạt. Kiểm tra cú pháp 281 file JS/MJS/CJS và 10 script inline đạt; import tương đối tĩnh và các asset trực tiếp trong ba trang chính đều tìm thấy.

## Kiểm thử trình duyệt còn cần chạy

Các bộ dưới đây đã được soạn nhưng chưa thực thi thành công trong môi trường rà soát vì không có binary Chromium. Đừng coi kết quả Node DOM giả lập là kiểm thử bố cục trình duyệt:

```bash
python scripts/chat_scroll_regression.py
python scripts/chat_artifacts_regression.py
node scripts/test-chat-media-v73.mjs
```

Cần cài Playwright cho ngôn ngữ tương ứng và có Chromium. Python nhận biến `ARK_CHROMIUM`; bộ JavaScript nhận `CHROMIUM_PATH` để trỏ tới executable thật. Cần xác nhận tiếp trên bản preview: mở lại lịch sử, đọc tin cũ khi streaming, ảnh tải muộn, hai model, desktop/mobile, Admin nhúng Chat, download và mở Word.

Mô tả đầy đủ từng tab Workspace, key/binding, phần thiếu build, Rust và dự án GitHub nằm trong `docs/ARK_AI_V73_REPORT.md`.
