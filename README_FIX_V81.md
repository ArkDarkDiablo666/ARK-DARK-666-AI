# ARK AI V81 — hoàn thiện đồng bộ chức năng User trong Admin

Bản tích lũy từ V80, không tạo file backup. Admin có đủ 11 chế độ Chat, Ảnh, Video, Code, Phim, Tài liệu, Dữ liệu, Marketing, Âm thanh, Research và Thư viện trong cùng iframe. Kết nối ứng dụng và Workspace vẫn là các phần quản trị riêng.

- Chuyển tab có xác nhận hai chiều, chuyển từ Marketing/Tài liệu/Thư viện sang Chat cập nhật thanh điều hướng Admin, không tải lại iframe.
- Thanh tab đồng nhất chiều cao 38px, responsive, panel công cụ không bị khung Chat cũ che; dùng chung màu sắc và thông báo hệ thống.
- Research/Thư viện trong Admin dùng phiên cookie Admin đã xác minh, không mượn token User. Quyền User thường và Workspace không đổi; kiểm tra tài khoản Admin bị khóa/hết hạn.
- Không có biến môi trường, migration hoặc binding mới so với V80. R2 vẫn tùy chọn, Research dùng cấu hình provider đã có.

## Cài đặt

Đặt FIX_ARK_FULL_V81.py vào dự án, chạy `python FIX_ARK_FULL_V81.py`. Script kiểm tra xung đột trước khi ghi, giữ secret/cấu hình, cài dependency, build và kiểm thử. Sau khi thành công: `npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=production` (đổi tên nhánh nếu cần). Tải lại trang bằng Ctrl+F5.

## Kiểm thử

`node scripts/test-admin-user-suite-v81.mjs`: thử 11 chế độ với hai script điều hướng thực trong fixture DOM/message; thử quyền cookie, tài khoản bị khóa, hết hạn, origin và prefix R2 với API thực và SQLite mô phỏng D1. Test này nằm trong test-all74.mjs. Kiểm thử không gọi provider thật hoặc tài nguyên production.
