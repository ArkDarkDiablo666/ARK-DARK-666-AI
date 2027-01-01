# ARK AI V85 — màu nội dung, không tô từng nút tab

- Giữ V84, đủ 11 tab và quyền khóa tab. Không đổi API, secret, database hay Workspace.
- Thanh User và Admin dùng nền trung tính, màu đỏ nhận diện chung khi chọn.
- Màu theo chế độ đặt tại #shell, #ark80Suite và #arkIndexConnectionsPanel; các token nút, focus, thanh cuộn, viền và tiến trình được tái sử dụng. Theme sáng/tối vẫn hoạt động.
- Không đổi toast/dialog hoặc phân quyền. Không tạo .bak/backup.
- Chạy `python FIX_ARK_FULL_V85.py` tại thư mục gốc. Script giữ build/test hiện có, rồi deploy Pages bằng lệnh `npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=production`.
- Không cần migration, binding hoặc Worker deploy riêng.
