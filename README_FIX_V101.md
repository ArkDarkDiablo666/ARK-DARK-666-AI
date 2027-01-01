# ARK AI V101 — Evolution foundation

Tích lũy từ V100, giữ toàn bộ User UI và hệ thống toast/dialog hiện tại. Admin có card Evolution mới dùng ARKUIV71. API Admin và D1 lưu job/checkpoint, phân tích usage 7 ngày, lập kế hoạch theo bằng chứng, retry/cancel; tùy chọn AI tư vấn và cron. Audit Git chỉ đọc; helper V86 áp patch đã duyệt vào worktree riêng, không commit/push/deploy.

## Chạy

Xem ARK_HDSD_FULL.md, ARK_ENV_SETUP.md và ARK_SERVER_TODO.md. Python 3.10+, Node 24+, Git, Playwright/Chromium và BeautifulSoup cho bộ test UI. Dùng --check trước, sau đó chạy installer bình thường trên repository thật. --skip-install chỉ áp source. Migration 0101_evolution.sql cần thực hiện trên D1 đúng môi trường. Cron mặc định tắt; VPS không bắt buộc. Không ghi secret hoặc tự deploy production.

## Kiểm tra

Đã chạy test Evolution SQLite/Node 22, audit Git và HTTP local, branch Git thử nghiệm, UI Chromium 10 trạng thái dark/light và test UI V99 (156 + 10 trạng thái). Gói V100 không chứa toàn bộ repo; chưa chạy full build/test kế thừa, provider live, D1 remote, systemd VPS. Không coi các test cô lập là nghiệm thu production. Xem danh sách tính năng còn lại trong ARK_SERVER_TODO.md.
