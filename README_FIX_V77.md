# ARK AI V77 — Workspace Admin, đồng bộ UI và thông báo

## Phạm vi

- Workspace V65 chỉ hoạt động khi có phiên Admin hợp lệ và email nằm trong `ADMIN_EMAILS`, không bị khóa. Tắt nút Workspace ở trang User, không mở tab mới. Giữ Workspace tại tab Admin trong iframe cùng origin.
- Chặn `/ark-workspace-v65`, `/ark-workspace-v65.html` với cả GET, HEAD và các method không hợp lệ; API Work/Cloud/Data/Integrations/Collab kiểm tra cookie Admin phía server, không cấp quyền bằng query `?admin=1`, header `x-ark-work-admin`, hoặc Google ID token của User.
- 11 tab Workspace chung chiều cao 38px. Khi không đủ chỗ, thanh tab cuộn ngang; không ép chữ hay tràn cả trang. Nút/ô nhập tối thiểu 38px; theme dựa trên biến màu Admin đang có.
- Thông báo, tiến độ, cảnh báo/hủy và xác nhận dùng `ARKUIV71` hiện có. Khi Workspace nhúng trong Admin, toast/confirm được đưa ra host Admin. Chuyển đổi tên sheet Office dùng dialog chung thay vì native `prompt`.
- Giữ các khả năng Chat, tạo ảnh, ZIP/DOCX và tích hợp Workspace của V76.

## Cài đặt

Đặt `FIX_ARK_FULL_V77.py` ở thư mục gốc dự án và chạy:

```powershell
python FIX_ARK_FULL_V77.py
```

Không sinh `.bak` hoặc thư mục backup, không xóa/tái tạo D1, không ghi đè `.env`, `.dev.vars`, hoặc `.git`. Script kiểm tra xung đột trước khi sửa file; nếu không ghép an toàn thì dừng trước khi ghi. Có thể chạy `python FIX_ARK_FULL_V77.py --check` để xem thay đổi, hoặc `--skip-install` để chỉ cập nhật mã nguồn.

## Deploy

Sau khi script in `HOÀN TẤT SOURCE + BUILD + KIỂM TRA`:

```powershell
npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=production
```

Luôn deploy **`.ark74-dist` qua script `deploy:pages`**, không chạy `wrangler pages deploy .` từ thư mục gốc.

V77 không thêm migration D1 và không cần deploy Cloud Worker riêng cho các thay đổi giao diện/phân quyền Pages. Cloudflare Pages production phải có DB binding `DB` đúng hiện tại, `ADMIN_EMAILS`, và cấu hình phiên Admin; các dịch vụ tùy chọn của V74–V76 vẫn cần thiết lập theo hướng dẫn cũ.

**Bảo mật triển khai:** kiểm tra trong Cloudflare Dashboard để Pages Functions dùng **Fail closed** khi vượt giới hạn invocation (không được trả thẳng HTML tĩnh khi bỏ qua Functions). Lớp API vẫn kiểm tra Admin độc lập. Ngay cả khi có Fail closed, HTML/CSS/JS là mã client; không đặt API key hoặc dữ liệu riêng trong file công khai.

## Kiểm tra sau deploy

1. Vào trang User thường, nút Workspace không xuất hiện; truy cập thẳng cả hai URL Workspace nhận 403 (hoặc 401 nếu chưa đăng nhập Admin).
2. Vào `/admin` bằng Admin hợp lệ, Workspace mở ngay **trong tab Admin**, không mở tab trình duyệt mới, chọn đủ 11 tab.
3. Test ở desktop 1650, 1360, 1024 và mobile 390px: các nút tab cao 38px, responsive cuộn ngang, không tràn trang; nút tạo công việc, Voice, Research, Artifacts và Cloud Tools đều cùng cỡ chuẩn.
4. Test thành công/cảnh báo/lỗi/hủy và xác nhận một thao tác rủi ro (ví dụ bắt đầu Realtime Voice): toast/dialog phải xuất hiện cùng hệ thống Admin, không nhân đôi.
5. Thử một tài khoản User gọi POST API Workspace với `x-ark-work-admin: 1` để xác nhận trả 403; tránh dùng Google ID token như quyền Admin.

Bộ test `scripts/test-workspace-v77.mjs` dùng SQLite thật và entrypoint thật, kiểm tra 11 tab, các API và 2 URL, nhưng không thay thế kiểm thử production/browser hoặc xác nhận provider đang có key.
