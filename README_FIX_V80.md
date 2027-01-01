# ARK AI V80 — User Tools và ARK Agent

Một script tích lũy từ V79; giữ toàn bộ bản sửa ảnh V78, bộ test cuộn V79 và Workspace chỉ Admin V77. Không tạo bản sao .bak/backup; không tự deploy hay thay đổi secret production.

## Chạy

Đặt `FIX_ARK_FULL_V80.py` tại dự án, chạy `python FIX_ARK_FULL_V80.py`. Python 3.10+, internet để cài dependency. Node/toolchain dùng cơ chế hiện có của V79. `--check` không ghi; `--skip-install` chỉ sửa source, không xác nhận build. Script build `.ark74-dist`, chạy các bộ test cũ và mới. Chỉ deploy khi báo HOÀN TẤT SOURCE + BUILD + KIỂM TRA.

```powershell
npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=production
```

Không deploy thư mục gốc. Không có migration bắt buộc mới: endpoint research/library tự tạo bảng `ark80_rate` khi có quyền DB. Không tạo lại D1/Vectorize. Với V79 đang chạy, thay đổi V80 là Pages Functions/JS/CSS, không cần deploy lại Cloud Worker riêng. Các dịch vụ Worker hiện có giữ nguyên.

## User

- Tài liệu: Word/Excel/PPTX bằng bundle Office đã có; PDF raster từ văn bản (không tìm kiếm chữ); TXT, MD, HTML, RTF; trích text Office, sheet đầu XLSX; sơ đồ SVG tuyến tính; dịch qua Chat. Không phải trình sửa PDF, OCR, chỉnh sửa nguyên bố cục tài liệu.
- Dữ liệu: tái sử dụng Data Worker CSV/TSV/JSON/JSONL/XLSX/Parquet/SQLite; DuckDB-WASM/SQLite chỉ đọc, virtual preview, thống kê, biểu đồ trung bình (độ lớn), CSV/JSON. Không tự gửi dữ liệu lên AI.
- Marketing: form brief, số ảnh, tỷ lệ, ZIP; chuyển sang Chat để người dùng xem, chọn model và nhấn Gửi. Giữ inline images V78 và quota/model gateway; không tự tạo ảnh nếu model không hỗ trợ.
- Âm thanh: SpeechRecognition/SpeechSynthesis của trình duyệt; xin quyền mic, xuất TXT/SRT/VTT từ dữ liệu thời gian người dùng nhập; dịch qua Chat. Không nhận dạng audio upload hoặc Realtime model mới.
- Research: API riêng xác thực Google, giới hạn 30 yêu cầu/giờ, Web (Tavily/Brave hiện có), Crossref/GitHub metadata. Chỉ là nguồn/đoạn trích, không khẳng định đã đọc toàn văn. Tổng hợp qua Chat bằng yêu cầu do user duyệt.
- Thư viện: IndexedDB tách theo tài khoản trình duyệt (không phải biên bảo mật server), tối đa 100 file/128 MiB, 16 MiB/file. Lưu file từ tab và file Chat vừa tạo; tải lại, xóa, đính kèm loại file Chat hỗ trợ. R2 upload thủ công tùy chọn, 20 lượt/giờ, khoảng 100 file/tài khoản; xác thực trên server, prefix hash email, ID ngẫu nhiên. Không tự upload ảnh/chat/video cũ. R2 quota số object là kiểm tra trước upload, các request đồng thời có thể vượt ít; không cam kết hard total quota.
- Admin > Cài đặt tab User: bật/tắt sáu tab. Endpoint server kiểm tra policy research/library. Các chức năng cục bộ không là quyền quản trị. Các quyền Workspace admin-only V77 không đổi.

## R2 (tùy chọn, không cần API key mới)

Nếu chưa có bucket, kiểm tra danh sách `npx wrangler r2 bucket list`, tạo `npx wrangler r2 bucket create ark-user-files-v80`. Vào Cloudflare Pages `ark-dark-666-ai` > Settings > Bindings, chọn R2 bucket, tên biến **ARK80_FILES**, bucket `ark-user-files-v80`; không bật public access. Deploy lại Pages đúng môi trường production. Thiếu binding không ảnh hưởng thư viện cục bộ. Không gắn vào Worker thay cho Pages. R2 có thể phát sinh phí. Research dùng các key tìm kiếm đã có; không có key thì Web báo thiếu cấu hình. Không có secret bắt buộc mới.

## Agent

Nhãn mặc định ARK Agent, giữ agentId rỗng và cơ chế model/Agent cũ; tên Agent chuyên trách và lựa chọn riêng không thay đổi. Thêm ba tool thực thi: `ark80_analyze_table`, `ark80_plan_graph`, `ark80_check_citations`. Mặc định mới/whitelist trống có sẵn; Agent có whitelist riêng cần Admin cấp ba quyền đó nếu muốn dùng. Giới hạn đồng thời 3 tool trong một vòng và 2 Agent con; tối đa 24 tool được thực thi/vòng. Cache Promise của tool thuần trong cùng lượt, không cache thao tác ghi/công cụ bên ngoài. DAG kiểm tra đồ thị, không phải trình lập lịch chạy nền. Không tự thay model hoặc cấu hình giới hạn bước của Admin; chưa triển khai bộ điều phối Queue, context compression toàn hệ thống, tự học, OCR/ASR hay thêm toàn bộ các repository đề xuất. Giữ stack Office/Data/ZIP/MCP đã được tích hợp thay vì thêm thư viện trùng. Chưa đo tốc độ/chi phí live.

## Kiểm thử

`scripts/test-user-v80.mjs` thêm test concurrency, cache, DAG, bảng, URL, tên file, kích thước, auth/quota, R2 owner và markup. D1/R2/Google fixture (không gọi production). Giữ bộ kiểm thử V79; chỉ báo build hoàn thành khi tất cả test trong `test-all74.mjs` qua. Không xác nhận Chromium E2E hoặc model thật nếu môi trường không hỗ trợ.
