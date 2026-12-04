# ARK Cloud Workspace V66

## Phạm vi
- Admin có một tab Workspace ngay trong router hiện có. Iframe cùng origin chỉ tải khi chọn tab; không có header kép, không mở cửa sổ mới, dùng toast Admin và theme Admin. Trang độc lập của User vẫn hoạt động; Local Tools không còn trong menu. Không yêu cầu cài Docker, Chromium hoặc Python server trên máy người dùng.
- V65 Work trực tiếp, Research, Projects, Library, CSV, Automation, Voice/Screen cũ được giữ. V66 bổ sung Work nền độc lập 3 giai đoạn, checkpoint, dừng/tiếp tục/hủy ở ranh giới giai đoạn, vector/graph theo project, browser nghiên cứu có giới hạn, container Python/Node, realtime WebRTC, chia sẻ văn bản có phiên bản và AI chỉnh sửa bản nháp.
- Không đổi model router hiện tại hoặc tự điều chỉnh reasoning budget. Các tác vụ V66 phải nhập model hợp lệ; tái sử dụng client gateway, fallback và skill policy hiện có. Work nền là ba bước tạo văn bản (không phải Agent tự chạy terminal/browser trong vòng lặp). Kết quả chưa tự kiểm thử; browser/sandbox là công cụ riêng. Không phải đầy đủ parity ChatGPT/Claude.

## Cài đặt (chỉ developer/CI)
1. Chạy `python t.py --check`, sau đó `python t.py` từ thư mục gốc. Script cần V65 đã cài và Node để kiểm tra cú pháp. Không tự deploy, không tạo backup trên đĩa, không chạy migration hoặc sửa .env. Các file cũ V63–V64 không được ghi đè.
2. Kiểm tra tên DB D1 hiện tại. Nếu 0065 đã chạy, chỉ áp dụng 0066. Ví dụ với tên `ark-ai`:

   ```powershell
   npx wrangler d1 execute ark-ai --remote --file=migrations/0066_cloud_workspace.sql
   ```

3. Tạo Vectorize index mới (chỉ một lần, không xóa index cũ):

   ```powershell
   npx wrangler vectorize create ark-knowledge-v66 --dimensions=1024 --metric=cosine
   ```

   Binding AI sử dụng BGE-M3 (1024 chiều); mã kiểm tra kích thước thực tế và báo lỗi nếu sai, không silently ép vector.
4. Copy `ark66-worker/wrangler.example.toml` thành `ark66-worker/wrangler.toml`; thay database_name/database_id bằng DB đang dùng cho Pages. Kiểm tra tài khoản có Workflows, Vectorize, Workers AI, Browser Run, Containers với native durable_object policy. Nếu chưa có Containers, bỏ khối containers + durable_objects + exports, giữ ARK66_ENABLE_SANDBOX=0; có thể kích hoạt sau. Không chọn `workers_dev=true`, không đặt route công khai cho Worker. Đặt các public origin cụ thể do bạn sở hữu hoặc được phép đọc vào ARK66_BROWSER_ORIGINS. Không dùng wildcard, localhost, URL có query, website đăng nhập hay các domain nội bộ. Giữ ARK66_ENABLE_SANDBOX=0 cho tới khi kiểm tra xong. Nếu muốn Voice, đặt ARK66_VOICE_MODELS bằng các ID realtime thực tế bạn cho phép (dấu phẩy). Không chọn model thay người dùng.
5. Worker cần copy các cấu hình gateway (base URL, model list, cấu hình pricing, retry/fallback và giới hạn vốn có) từ Pages vào Worker. Xem tên biến chính xác trong lib/gen/models.js, lib/gen/client.js, lib/usage.js; không đưa secrets vào repo. Ví dụ: ANTHROPIC_API_KEY của gateway hiện tại, ANTHROPIC_BASE_URL nếu repo dùng tên đó; TAVILY_API_KEY/BRAVE_API_KEY nếu bật Cron research. Worker có scope ENV riêng, không tự thừa hưởng secrets Pages.
6. Tạo chuỗi ngẫu nhiên đủ 32 ký tự (ví dụ `python -c "import secrets;print(secrets.token_urlsafe(48))"`). Giữ riêng, không commit, không gửi vào chat. Đặt cùng một `ARK66_SERVICE_SECRET` vào secrets của Worker và Pages (production/preview tương ứng). Thiết lập secrets qua dashboard hoặc Wrangler. Realtime dùng `OPENAI_REALTIME_API_KEY` của tài khoản API OpenAI, không phải mật khẩu ChatGPT Pro; không bắt buộc nếu không dùng Voice.

   ```powershell
   cd ark66-worker
   npm install
   npx wrangler secret put ARK66_SERVICE_SECRET
   npx wrangler secret put ANTHROPIC_API_KEY
   # Optional:
   # npx wrangler secret put OPENAI_REALTIME_API_KEY
   npx wrangler deploy --dry-run
   npx wrangler deploy
   cd ..
   ```

   Native container scheduling/API cần Wrangler tương thích (4.141+). Không cần build Dockerfile: V66 dùng image public Python/Node theo cơ chế native beta. Nếu tài khoản chưa hỗ trợ, giữ Sandbox tắt. Không chạy `wrangler dev` container local nếu không muốn Docker. Worker package chỉ dùng Puppeteer Cloudflare, không tải Chrome local.
7. Cloudflare dashboard → Workers & Pages → dự án Pages hiện tại → Settings → Bindings → Service binding: `ARK66_CLOUD` → Worker `ark-cloud-v66`; thêm secret như bước 6. Chọn đúng môi trường (Production/Preview). Deploy Pages theo quy trình cũ. Không cần đưa service binding vào frontend JS. Nếu dùng wrangler config quản lý bindings, thêm vào đúng environment thay vì sửa bừa file đang có:
   ```toml
   [[services]]
   binding = "ARK66_CLOUD"
   service = "ark-cloud-v66"
   ```
8. Admin → Workspace → Cloud Tools → Kiểm tra binding. Đây chỉ kiểm tra có cấu hình, không khẳng định provider hoạt động. Test một tác vụ ngắn với model tự chọn; kiểm tra log Worker, chi phí, D1 và quyền. Bật sandbox sau khi đã có quyền/giới hạn account; đổi ARK66_ENABLE_SANDBOX=1 rồi deploy Worker.
9. Nếu chưa deploy V65 Research Cron, có thể bật cron trong Worker V66 bằng cách thêm `[triggers]` và `crons = ["*/15 * * * *"]` ở cuối wrangler.toml. Worker V66 tái sử dụng tick(env) V65. Không bật cả hai Worker nếu không cần. Lịch hiện là research từ khóa công khai, chưa tự chạy tùy ý mọi Agent.

## Sử dụng
- Work nền: chọn Project (tùy chọn), model, yêu cầu; xác nhận chi phí. Tạo và chạy → đóng trình duyệt; mở lại và bấm Tải công việc → chọn checkpoint. Nếu job failed/paused, chạy tiếp bằng xác nhận. Hủy không đảo ngược lượt gọi model đã bắt đầu; checkpoint cuối có thể vẫn được lưu.
- Knowledge: tạo Project, lưu file text ở Library, vào Knowledge chọn file → Lập chỉ mục. File lớn hơn 60.000 ký tự cần chia nhỏ. Nếu cập nhật file, lập chỉ mục lại; khi truy vấn chỉ dùng chunk có đúng revision của file hiện tại. Vectorize eventual consistency. Tìm đoạn/hỏi AI; Work nền lấy thêm đoạn liên quan và graph. Graph AI đề xuất từ file, phải duyệt và lưu. Xóa quan hệ/index bằng nút riêng. Xóa project V65 không tự thu gom mọi vector mồ côi; phải xóa index trước khi xóa project. Truy vấn vẫn kiểm tra D1 owner/revision/project để không trả dữ liệu mồ côi.
- Browser: Admin phải cấu hình origin được phép. Người dùng nhập mục tiêu, URL công khai và model. JavaScript tắt, request interception giới hạn GET/HEAD, không form, credential, arbitrary script hoặc truy cập máy cá nhân. AI chọn tối đa 2 link bổ sung từ link có thật, đọc và tổng hợp 3 trang. Không phải điều khiển Windows hoặc trình duyệt cá nhân. GET có thể có tác dụng phụ; chỉ cấp origin phù hợp, không cấp domain quản trị.
- Sandbox: Python/Node, một VM/container mới mỗi lượt, không secret/env dự án đưa vào container, tắt mạng, basic instance, timeout, giới hạn stdout và quota. Mã tùy ý có thể chạy quyền root trong VM theo đặc tính native Cloudflare; không coi quyền Linux là ranh giới bảo mật. Ranh giới là VM do nhà cung cấp quản lý. Không phải terminal liên tục hoặc hỗ trợ Rust/C/Java; chưa mở cho untrusted users nếu chưa kiểm chứng isolation/chi phí. Mặc định tắt. Không truy cập Windows/local.
- Realtime: lấy token ngắn hạn qua backend, WebRTC nối trực tiếp nhà cung cấp. Chọn đúng model voice, cho phép mic. Ngắt lời gửi response.cancel và output_audio_buffer.clear; kiểm thử provider thực tế. Dừng mic khi rời tab/ẩn Workspace, timer UI 10 phút không phải quota server tuyệt đối. Quota token mint chỉ giới hạn số phiên, không phải giới hạn chi phí provider. Cấu hình budget provider riêng.
- Live Artifacts: tạo tài liệu mới, cấp quyền read/write cho email đã xác minh đăng nhập; người nhận mở Workspace → Live Artifacts → Tải danh sách. Chỉ đồng bộ bản đã lưu mỗi 4s khi tab đang mở. Tự lưu tùy chọn sau 1.2s, CAS revision, không ghi đè xung đột. Tải file nháp rồi nạp bản mới, hợp nhất thủ công nếu có xung đột. 30 bản cũ. Không phải CRDT/WebSocket đồng biên tập từng ký tự; không tích hợp toàn bộ Office nhị phân. AI tạo nháp tối đa 20.000 ký tự đầu vào và không lưu tự động; dùng V64 để xuất các định dạng khác.

## Phân quyền và chi phí
Pages xác thực cookie Admin hoặc Google User theo V65, kiểm tra Origin, forward owner từ phiên đã xác thực; Worker chỉ qua service binding + shared secret, không dùng thông tin owner do client truyền. Tất cả dữ liệu project/job/artifact owner scoped hoặc ACL rõ ràng. Không ghi prompt/secret vào log vận hành; checkpoint và nội dung file được lưu D1 theo yêu cầu. Các lượt AI V66 cố gắng ghi usage theo schema hiện có; nếu logging lỗi không làm hỏng tác vụ, chưa bao gồm phí Workers AI/Browser/Containers/Realtime provider. Giới hạn theo user/ngày cho các thao tác tốn phí, chưa phải chống lạm dụng production hoàn chỉnh. Cần ngân sách/alert và rate limiting account, retention dữ liệu, kiểm thử failover, hạ tầng thực tế trước khi mở cho nhiều user.

## Tài liệu chính thức
- https://developers.cloudflare.com/workflows/build/call-workflows-from-pages/
- https://developers.cloudflare.com/browser-run/how-to/deploy-worker/
- https://developers.cloudflare.com/vectorize/best-practices/query-vectors/
- https://developers.cloudflare.com/workers-ai/models/bge-m3/
- https://developers.cloudflare.com/sandbox/get-started/
- https://developers.cloudflare.com/containers/api/durable-object-container/
- https://developers.openai.com/api/docs/guides/realtime-webrtc/

## Kiểm thử bản cài
- Python compile, Node syntax, router inline syntax, kiểm tra trước khi ghi và chạy lần hai không đổi file: đạt trên fixture V65.
- SQLite mô phỏng D1: migration idempotent, ACL read/write/revoke, revision conflict, RAG namespace + lọc revision, graph, xóa vector, quota và chính sách URL: đạt.
- Workflow + model mock: 3 checkpoint, model thủ công, không start trùng, tạm dừng giữa bước và tiếp tục, owner isolation: đạt.
- Chromium bị chặn điều hướng bởi chính sách môi trường; chưa xác nhận trực quan giao diện hoặc end-to-end. Chưa có live Cloudflare credentials, API realtime, npm build dry-run hay kiểm thử production. Không coi cấu hình mẫu là engine đã online.
