# V78 — chuyển chỉ dẫn IMAGE thành ảnh thực trong Chat

Dựa trên V77, giữ Workspace chỉ Admin, các tích hợp và quy trình build/deploy cũ. Không thêm migration hoặc binding. Không ghi đè secret, không tạo backup.

## Lỗi đã tái hiện

Model trả `![Quản lý tồn kho](IMAGE: Nhân viên kiểm kê, tỷ lệ 4:3)` và dòng `Tên file gợi ý: ...` thay vì marker `[[ARK_IMAGE_1]]`. V77 chỉ hiểu marker chính thức; classifier cũng chưa nhận đủ yêu cầu SEO và mục ảnh riêng.

- Parser đọc pseudo-image đứng riêng ngoài khối code, có dấu ngoặc lồng và mô tả nhiều dòng, giữ caption, brief và tỷ lệ từng ảnh. Loại bỏ tên file gợi ý kèm theo, không dùng như URL.
- Classifier nhận yêu cầu ảnh riêng theo câu/mục của bài và yêu cầu khắc phục ảnh chưa tạo, có ngữ cảnh bài cũ. Không tự phát sinh phí cho bài chỉ yêu cầu chữ hoặc prompt. Bài cũ có directive được cung cấp nút Tạo ảnh trong bài; giữ nguyên nội dung cũ, tạo bản trả lời mới có ảnh.
- Với số ảnh do user chỉ định, tuân thủ số đó; nếu không có số cụ thể, dùng số directive thực tế (tối đa 8/lượt). Tỷ lệ toàn bài do user chỉ định ưu tiên hơn tỷ lệ riêng từ model; nếu không, lấy tỷ lệ từng ảnh.
- Gọi model raster được chọn qua mode=image; server kiểm tra kind và id, không thay bằng SVG hoặc model khác khi Chat yêu cầu raster. Nếu không có model raster thật, cần cấu hình IMAGE_MODELS hoặc MODEL_LIST image:<ID> và gateway /images/generations. Không bật Cloud Worker Workspace chỉ để gọi ảnh Chat.
- Hủy/lỗi giữ bài và các ảnh đã hoàn thành; dùng status/toast hiện có. Provider URL có thể hết hạn, dữ liệu IndexedDB vẫn có giới hạn đồng bộ thiết bị như V77.

## Chạy

`python FIX_ARK_FULL_V78.py` từ thư mục gốc (Python >=3.10, Node >=24, Internet nếu cần cài dependency). Script dùng bản sửa lũy kế V77, kiểm tra xung đột trước khi ghi, build và chạy test. `--check` không ghi, `--skip-install` chỉ cập nhật source. Không chạy migration mới. Không thay đổi Cloud Worker riêng.

Sau thông báo HOÀN TẤT SOURCE + BUILD + KIỂM TRA:

`npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=production`

Không dùng `pages deploy .` (thư mục gốc). Reload Ctrl+F5. Mở phiên bài cũ, nhấn Tạo ảnh trong bài, hoặc gửi "Tạo ảnh theo các mô tả trong bài trên, giữ nguyên nội dung bài viết.". Bật đúng model tạo ảnh tại Tạo ảnh trong Chat. Các ảnh do provider trả phải được hiển thị trong bài và xuất cùng bài như V75.

## Kiểm tra

Đã chạy trực tiếp Node VM với mã genChat, parser, lưu blob, IndexedDB fixture và API giả lập; tái hiện ba directive có tỷ lệ 4:3, 16:9, 1:1; kiểm tra thứ tự, đếm số lượt gọi, explicit count/ratio, opt-out, lỗi một phần, phục hồi bài cũ. Bộ intent và nguồn bài V75, cuộn V73 cũng đã chạy. Bổ sung ca Happy DOM cho DOM và nút khôi phục vào bộ test tự động. Chưa cài đủ dependency để chạy toàn bộ build/Happy DOM trên môi trường bàn giao; script chạy chúng trên máy triển khai. Chưa gọi provider thật hay nghiệm thu production.
