# ARK AI · Agent Completion Engine V1

## 1. Phạm vi và cam kết

Bản này bổ sung **lớp điều phối có checkpoint D1** cho ARK AI hiện có. Không thay thế `generate.js`, các tab hiện tại, không tự chạy shell, không tự deploy, không tự chạy migration, không bật quyền mới cho AI. Một request `step` chạy tối đa **một lượt sinh/kiểm tra**; trình duyệt lặp các lượt, còn D1 lưu trạng thái để có thể mở lại.

**Không có cơ chế nào chứng minh mọi yêu cầu bất kỳ đều sẽ đạt**. Loop tự tiếp tục khi có lỗi có thể sửa, nhưng dừng khi đã đạt tiêu chí máy kiểm tra, cần test thực tế, hết ngân sách, lỗi quyền hoặc chưa có adapter. Tối đa 12 lượt, thời gian xử lý cộng dồn tối đa 30 phút (mặc định 5 lượt / 15 phút). Dừng này là hành vi an toàn, không phải lỗi.

| Tab / workflow | Hỗ trợ V1 | Cổng kiểm tra |
| --- | --- | --- |
| Chat | Gọi backend Chat; retry/fallback theo backend | Không rỗng, kiểm tra literal criteria do người dùng khai báo |
| Code | Sinh file, retry theo lỗi thiếu file/format/truncated | Có path/content, kiểm tra tên file bắt buộc; **cần build/test thủ công** |
| Ảnh | Gọi `mode=image` | Phải có raster hoặc SVG; **cần xem ảnh thực tế** |
| UI/Figma | Gọi `mode=ui` | Phải có SVG; **không coi là file Figma native** |
| Website | Dùng Code tạo file HTML/CSS/JS/README | Kiểm tra file; **chưa chạy E2E và không deploy** |
| Research | Chat có `web:true` | Có đầu ra; **phải kiểm chứng nguồn trích dẫn** |
| Video | Dùng `video-plan` | Có `shots`/plan; **chưa tạo, poll, ghép video thật** |
| Film | Dùng `film-script` | Có `shots` hoặc kịch bản; **chưa dựng thành MP4** |
| Agent/Tool/Team | Chưa dùng executor chung | `needs_external` cho tới khi có adapter công cụ được phân quyền |
| Voice/Audio | Chưa tích hợp STT/TTS vào job D1 | `needs_external` |
| Connections | Chưa thao tác email/docs/figma tự động | `needs_external`, cần OAuth và phê duyệt cụ thể |

Các tab cũ vẫn hoạt động theo đường xử lý hiện tại. Trong `index.html` xuất hiện nút **Agent Loop** mở bảng chạy tác vụ ở chế độ đang chọn. Admin có thêm card thống kê trong **Phân tích & Cải tiến hệ thống**.

## 2. Các file được cài

```
index.html                                 # thêm link CSS/JS (không thay giao diện cũ)
admin.html                                 # thêm link CSS/JS thống kê (không ghi đè logic cũ)
js/ark-completion-ui-v1.js                 # form/timeline/retry/ZIP
css/ark-completion-ui-v1.css               # giao diện scoped
js/ark-completion-admin-v1.js              # số liệu trạng thái D1
css/ark-completion-admin-v1.css
functions/api/ark-completion.js            # server job API + gọi /api/generate nội bộ
functions/api/admin/completion-stats.js    # stats admin-only
lib/gen/ark-completion-core.mjs            # testable quality gates, chọn trích đoạn văn bản
 db/0013_ark_completion_v1.sql            # schema CREATE-only
 tests/ark-completion-core.test.mjs        # unit tests
 docs/ARK_COMPLETION_V1_README.md
```

## 3. Cài vào dự án Windows

Đặt `install_ark_completion.py` cạnh `index.html` và `admin.html` trong root ARK AI:

```powershell
cd F:\ARK-DARK-666-AI
python install_ark_completion.py --check
python install_ark_completion.py
node --test tests/ark-completion-core.test.mjs
```

Bản cài **không tạo `.bak`**; tính toán trước các thay đổi, ghi nguyên tử từng file và tự khôi phục trong RAM nếu ghi lỗi. Không ghi đè những file cùng tên nhưng không có marker quản lý của bản cài.

Sau khi cài, xác minh root đang được Cloudflare Pages deploy (không nhầm với thư mục `public` hoặc `dist`). Nếu build chỉ đưa `public` lên Pages, cần bổ sung bước copy asset cho đúng directory; Functions vẫn nằm ở repo root theo cấu hình Pages.

## 4. Migration D1: thực hiện TRƯỚC deploy

Chỉ làm với **database thực sự được binding `DB` trên Pages production**. Sao lưu/snapshot dữ liệu phù hợp trước bất kỳ migration production nào. Xác minh tên database/binding trong `wrangler.toml` / `wrangler.jsonc` hoặc Pages Settings.

```powershell
npx wrangler d1 execute <TEN_D1_DUNG> --remote --file="db/0013_ark_completion_v1.sql"
```

Ví dụ nếu D1 đúng tên `ark-ai`:

```powershell
npx wrangler d1 execute ark-ai --remote --file="db/0013_ark_completion_v1.sql"
npx wrangler d1 execute ark-ai --remote --command="SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'ark_completion_%';"
```

Migration chỉ `CREATE TABLE/INDEX IF NOT EXISTS`, không đổi bảng cũ, không chạy SQL do model tạo ra. Nếu báo lỗi binding hoặc account, không tự đổi tên database và không deploy cho đến khi xác minh đúng tài khoản.

## 5. Yêu cầu xác thực và môi trường

- `DB`: Cloudflare D1 binding đúng và đã migration.
- `GOOGLE_CLIENT_ID` và xác thực Google hiện hành. API job yêu cầu `x-google-id` là Google token được backend `verifyGoogle` chấp nhận. Trang người dùng cần đăng nhập Google; access token trong `localStorage` hiện hữu vẫn là điểm yếu cần chuyển sang phiên server trong bản nâng cấp riêng.
- `ANTHROPIC_API_KEY`, gateway và model list như backend `/api/generate` đang dùng. Bộ `callClaude` của ARK AI vốn đã có model fallback; bản này không đặt model giả hoặc bỏ qua 401/403.
- Admin stats yêu cầu `ADMIN_EMAILS` + bộ xác thực Admin. Nếu đã cài phiên 7 ngày, middleware phải có ở `/api/admin/_middleware.js` cùng `lib/auth.js` bản hỗ trợ `ark7d.`.

**Không ghi key trong file source hoặc prompt**. Với dữ liệu nhạy cảm, không bật tính năng context upload; regex loại trừ chỉ là một lớp bảo vệ, không thay cho DLP.

## 6. Sử dụng Agent Loop

1. Chọn tab, mở `Agent Loop` góc dưới phải.
2. Nhập mục tiêu, tiêu chí đầu ra mỗi dòng và giới hạn lượt. Có thể chọn file ngữ cảnh nhỏ (trích đoạn dựa vào từ khóa, **chưa phải embedding/vector RAG**).
3. Nhấn `Bắt đầu Agent Loop`. Mỗi lượt hoàn thành sẽ ghi D1 và cập nhật trạng thái. Lỗi model sẽ được backend fallback; lỗi đầu ra bị cắt/thiếu file sẽ thử lại dựa trên feedback.
4. Nếu trạng thái **needs_review**, chạy build/test/kiểm tra sản phẩm thực tế. Ghi lỗi vào ô phản hồi và chọn `Thử sửa tiếp`, hoặc ghi bằng chứng PASS và chọn `Xác nhận đã kiểm thử đạt`.
5. Nhấn `Tải ZIP + README`. Gói chứa `README.md`, `result.json`, `generated/` và `manual_sql/` nếu output có SQL. **Không tự thực thi SQL hoặc JavaScript được model tạo**.
6. Nếu đóng trình duyệt, mở lại và bấm `Tiếp tục` (hoặc `Lịch sử`). D1 giữ checkpoint; **không có job nào tiếp tục chạy ngầm khi không có trình duyệt/Worker đang điều phối**.

## 7. API contract

`POST /api/ark-completion` (Google token; same-origin, CSRF checked)

- `start`: `{action:"start",mode,prompt,requirements:[...],maxAttempts,contextFiles:[{path,content}]}`
- `step`: `{action:"step",id}` — một lượt AI; server dùng D1 lease để chống gọi đồng thời.
- `status`: `{action:"status",id}` — trả job + attempt history.
- `list`: `{action:"list"}` — 25 job gần đây của chính người dùng.
- `cancel`: `{action:"cancel",id}`.
- `resume`: `{action:"resume",id,feedback}`.
- `approve`: `{action:"approve",id,confirmed:true,evidence:"Đã chạy build..."}` — chỉ cho job `needs_review` có file/kết quả thực, không duyệt job `needs_external` thiếu adapter.

API chỉ truy vấn/chỉnh sửa job theo email được xác thực phía server, dùng SQL bind parameters, trả `no-store` và hạn chế nội dung lỗi. Không cung cấp API `eval`, `shell`, arbitrary fetch hoặc auto-deploy.

## 8. Tiêu chí nghiệm thu sau deploy (cần tự thực hiện)

1. Không login: API trả `401`. Sai origin: `403`.
2. User A không thể xem job User B: `404`.
3. Không chạy hai `step` cùng job đồng thời; 1 request được lease, request kia `409`.
4. Code có thiếu `README.md`: phải retry; code trả file đầy đủ: `needs_review`, **không auto passed**.
5. Image kết quả `{svgs:[...]}`: `needs_review`; Video plan `{shots:[...]}`: `needs_review`.
6. Đăng xuất khi loop chạy: request mới dừng `401`, checkpoint còn trong D1.
7. Close/reload: job không mất; mở lịch sử và tiếp tục.
8. Exceed `maxAttempts`: `blocked`, không lặp vô tận.
9. Cancel đang chạy: backend không được ghi đè trạng thái canceled với kết quả cũ.
10. Admin summary không lộ prompt/email, truy cập không phải admin bị từ chối.
11. Tạo ZIP: đọc được trong File Explorer và có README.
12. `node --test tests/ark-completion-core.test.mjs` PASS; test E2E bên trên chưa được chạy trong phiên làm việc này.

## 9. Giai đoạn tiếp theo để đạt kiến trúc hoàn chỉnh

| Thành phần | Trạng thái V1 | Điều cần làm tiếp |
|---|---|---|
| Durable background | D1 checkpoint, browser chủ động gửi step | Chuyển sang Cloudflare Workflows/Queues + phân tách từng bước idempotent |
| Smart model routing | Theo task `/api/generate`; fallback từ backend có sẵn | Benchmark đo chất lượng/chi phí từng model rồi chọn theo score |
| RAG / tiết kiệm token | Trích đoạn lexical từ file ngữ cảnh | Chunk + embedding thực, metadata D1 + Vectorize/R2, phân quyền |
| Universal tests | Static format/quality gates + unit test module | Sandbox runner cô lập; Playwright E2E, test ảnh/video/media, bảo mật |
| Telemetry | Thống kê job/count/attempts, lượt được cứu sau retry và p95 của 500 lượt gần nhất | Correlate usage theo jobId, token/cost/task, trace privacy-preserving |
| Agent tools / Voice / Connections | Từ chối báo đạt giả nếu adapter chưa có | Adapter chuyên biệt, OAuth scope, approvals, polling, STT/TTS |
| Auto-improvement | Sinh bản code, feedback + retry | Git/patch staging, CI, rollback, kiểm tra bảo mật và approval bắt buộc |

Không thể cam kết "chạy tới khi đạt" vô điều kiện cho tác vụ bất khả thi, hết quyền, hết quota hoặc yêu cầu kiểm thử máy/thiết bị chưa kết nối. Giới hạn cứng và trạng thái `blocked`/`needs_review` là bắt buộc.

## 10. Gỡ module

Gỡ hai đoạn include có marker `ARK_COMPLETION_V1` khỏi `index.html` và `admin.html`, rồi gỡ các file mới. Có thể giữ bảng D1 để lưu lịch sử hoặc xóa riêng **sau khi xác nhận không còn job cần dùng**. Không xóa D1 tự động.
