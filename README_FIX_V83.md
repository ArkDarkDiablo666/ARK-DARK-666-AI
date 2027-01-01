# ARK AI V83 — màu tab và bố cục

Cập nhật tích lũy V81, thay thế bản vá thử V82. Thanh User ở desktop có hàng riêng, mobile giữ điều hướng proxy. Màu cố định cho 11 tab, cùng bảng màu ở Admin. Tab bị tắt vẫn hiện dạng khóa; không thay quyền, không sửa cài đặt D1. Admin > Cài đặt > Bật/tắt tab cho người dùng > bật Video và Phim (và các mục còn tắt), Lưu cài đặt nếu muốn tất cả chạy được. Kết nối ứng dụng là tùy chọn. Workspace chỉ Admin. Không thay toast, secret hoặc tạo backup.

Chạy python FIX_ARK_FULL_V83.py ở root; sau khi build/test thành công, npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=production
