# ARK AI V84 — sửa lỗi cập nhật V82 → V83 trên Windows

Giữ nguyên đầy đủ giao diện 11 tab và chức năng V83. Dọn chính xác CSS và JavaScript thử nghiệm V82 trong index.html/admin.html trước khi ghép, hỗ trợ CRLF và chỉnh sửa riêng không xung đột. Kiểm tra lại sau ghép; nếu khối cũ bị chỉnh sửa không nhận diện được, dừng trước khi ghi, không xóa tùy tiện. Không bỏ test V83. Không tạo .bak/backup; không sửa secret, D1 hay Cloud Worker.

Chạy `python FIX_ARK_FULL_V84.py` tại root dự án. Sau khi build và tất cả test đạt, chạy `npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=production`.
