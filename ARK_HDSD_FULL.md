# V104 — cập nhật tích lũy toàn bộ công cụ

Chỉ cần file `FIX_ARK_FULL_V104.py`. Lệnh mặc định áp source, build và test thật trên checkout đầy đủ. `--check` không ghi file, `--doctor` kiểm tra điều kiện, `--self-test` kiểm thử payload fixture, `--verify-only` build/test checkout đã cập nhật. Không có server cũng có thể cài module; không tự deploy.

**Migration:** `migrations/0104_operations.sql` bổ sung ba bảng owner-scoped. Áp 0101–0103 nếu chưa có, sau đó 0104 trên staging. Không tự áp SQL remote. Sau khi build/deploy Pages và Worker, Admin > Phân tích & Cải tiến > ARK Operations. Cấu hình mới được kiểm tra bằng `--env --group operations`; mặc định CI receiver tắt.

**CI thực và bộ nhớ:** cài workflow đã review/pin action SHA (`config/ark-evolution-ci-v104.yml` chỉ là mẫu). Cấu hình nhóm release V103, nhóm operations V104 và quyền đọc GitHub. Chạy trên máy tin cậy (không trên candidate hoặc runner untrusted):

```bash
python FIX_ARK_FULL_V104.py --ops ci-record --number 123 --sha EXACT_HEAD_SHA
```

Verifier đọc GitHub, so đúng PR/head/base, workflow hash, required steps/jobs và kết quả success. Sau đó gửi receipt đến Pages đúng origin. Admin chọn receipt, kiểm tra nội dung và lưu bài học. Agent lấy tối đa 5 bài học có phân loại bằng chứng. Không đưa token gửi receipt cho Agent, workflow PR hoặc frontend; không cho AI tự duyệt lesson. Nếu máy tin cậy bị xâm nhập, receipt không bảo đảm độc lập. CI không chứng minh nội dung bài học, production health hoặc không có lỗ hổng.

**Model benchmark:** nhập model ID đã cấu hình trong card V103 hoặc để trống để chốt default tại thời điểm tạo run; retry/advance giữ ID này. Model không còn được phép hoặc trả model khác sẽ fail; cùng dataset SHA mới so sánh. Run lịch sử trước V104 có thể không chốt model. Không tự đổi routing production.

**Code Intelligence & smoke:**

```bash
python FIX_ARK_FULL_V104.py --ops impact --file lib/gen/chat.js --depth 2
python FIX_ARK_FULL_V104.py --ops fingerprint
python FIX_ARK_FULL_V104.py --ops smoke
```

Impact dùng commit HEAD, chỉ relative JS/TS import/export/require tĩnh theo heuristic. Không suy ra dependency runtime. Fingerprint yêu cầu `.ark74-dist` có build marker complete. Smoke gửi GET không credential đến origin HTTPS do Admin cấu hình, không theo redirect, đối chiếu 6 asset; nếu Pages có canonical redirect/auth/cache khác, báo blocked/mismatch và kiểm tra routing. Không đánh đồng với kiểm thử 11 tab API. Graph RAG dùng action Adaptive RAG hiện có, mở rộng tối đa hai hop và một query bổ sung; chỉ nguồn dữ liệu thực trả về có citation, graph là hint.

**Release và rollback:** lưu deployment ID, commit CI và trạng thái đã xác minh thủ công; record không thực hiện deploy. Khi có sự cố, UI đề xuất bản healthy trước đó (theo lịch sử ghi nhận, có thể cũ). Xác minh deployment ID và commit với Cloudflare, tính tương thích Pages/Worker/D1 và tài nguyên trước rollback. Không dùng secret production trên Agent. Chỉ Admin từ máy tin cậy:

```bash
python FIX_ARK_FULL_V104.py --env --group rollback-operator
python FIX_ARK_FULL_V104.py --ops rollback-pages --current CURRENT_UUID --target TARGET_UUID --target-sha EXACT_SHA
# Sau khi review kết quả plan và xác nhận đúng target:
# Set ARK104_ALLOW_PAGES_ROLLBACK=1 chỉ trên phiên operator
python FIX_ARK_FULL_V104.py --ops rollback-pages --current CURRENT_UUID --target TARGET_UUID --target-sha EXACT_SHA --apply --confirm CURRENT_UUID:TARGET_UUID
```

Lệnh plan chỉ GET. Apply kiểm tra lại canonical production và target thành công có commit sạch chính xác trước POST; không atomic với deploy khác, hãy khóa quy trình deploy độc lập. Chỉ Pages, không tự rollback Worker/database; khi API timeout không retry mù. Kiểm tra dashboard và live smoke sau rollback. Tài liệu chính thức: https://developers.cloudflare.com/pages/configuration/rollbacks/ và https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/ .

**Giới hạn thực tế:** Gói cập nhật không phải repository hoàn chỉnh; thiếu các file nền (ví dụ build69.mjs, work.js, auth.js, admin-session.js) trong payload fixture, không tự tạo thay thế giả. Full build trên source thật, runtime image, VPS/gVisor, Cloudflare/GitHub/provider thật, 11 tab E2E chưa nghiệm thu. Không có public live preview, fine-tuning GPU, tự thay production policy, auto merge hoặc rollback không phê duyệt. Các chức năng có sẵn từ V103 giữ nguyên. Phần còn lại bên dưới là tài liệu kế thừa, tên phiên bản lịch sử mô tả chức năng tại thời điểm đó.

---

# ARK AI V103 — Một installer, một kiến trúc tích lũy

**Chỉ tải `FIX_ARK_FULL_V104.py`.** Script chứa payload V100–V102 và V103; không cần tải các script/MD khác. Mặc định áp toàn bộ vào repository ARK hiện có. Đây là bản cập nhật tích lũy, KHÔNG phải toàn bộ repository standalone; cần checkout thật còn các tệp ngoài payload. Không tự deploy production, sửa secret, tạo .bak, mở thêm tab User hoặc cho Evolution sửa chính sách bảo mật. Không cài đặt GPU, VM hay tài khoản cloud thay bạn.

## Lệnh duy nhất thường dùng

```powershell
python FIX_ARK_FULL_V104.py --check
python FIX_ARK_FULL_V104.py
```

Mặc định kiểm tra xung đột trước khi ghi, cập nhật toàn bộ payload, dùng lockfile npm, build và test. Nếu thiếu Python browser package, installer thử cài bản pinned vào thư mục tool riêng; nếu thiếu Chromium, tải browser Playwright riêng. Không cài global hoặc tự nâng quyền. `--skip-install` chỉ áp source (không phải nghiệm thu). `--verify-only` build/test checkout hiện có mà không áp payload. Nếu bất kỳ test bắt buộc lỗi hoặc báo SKIP, coi là chưa đạt. Các biến nhạy cảm không được đưa vào môi trường build/test mới; không chạy CI ứng viên trên máy có production credentials.

## Tất cả lệnh được tích hợp sẵn

```text
python FIX_ARK_FULL_V104.py --help
python FIX_ARK_FULL_V104.py --self-test
python FIX_ARK_FULL_V104.py --doctor
python FIX_ARK_FULL_V104.py --docs manual
python FIX_ARK_FULL_V104.py --docs server
python FIX_ARK_FULL_V104.py --docs env
python FIX_ARK_FULL_V104.py --env --group core
python FIX_ARK_FULL_V104.py --env --group controller --template controller.env
python FIX_ARK_FULL_V104.py --env-inventory
python FIX_ARK_FULL_V104.py --platform index --output ark-code-index.sqlite
python FIX_ARK_FULL_V104.py --platform search --index ark-code-index.sqlite --query "chat streaming"
python FIX_ARK_FULL_V104.py --evolve propose --file lib/gen/chat.js --goal "Reproduce and repair evidenced regression" --output candidate.json --send-source
python FIX_ARK_FULL_V104.py --evolve cycle --report ARK-WORKFLOW.json --output candidate.json --send-source
python FIX_ARK_FULL_V104.py --evolve publish --plan candidate.json --approve EXACT_PLAN_SHA256 --base-branch main
python FIX_ARK_FULL_V104.py --platform release-check --number 123 --sha EXACT_HEAD_SHA --output ci-evidence.json
python FIX_ARK_FULL_V104.py --security --rules /path/to/reviewed-rules.yml
python FIX_ARK_FULL_V104.py --controller --state /path/to/private-state --send-source
```

`--root /path/to/ARK` đặt TRƯỚC các mode có tham số riêng; các tham số sau `--evolve`, `--env`, `--platform`, `--security`, `--controller`, `--setup-server` được chuyển vào công cụ tích hợp. Không cần gọi script con. Các lệnh Git/model/remote cần cấu hình thật; không thực thi lệnh model sinh ra. Code index là SQLite FTS5 local, chỉ mã commit được chọn, không gửi nguồn tự động. File index chứa source và phải giữ riêng tư. `--self-test` chạy trên payload độc lập bằng fixture và Chromium; không thay repo, không phải full build hoặc live provider test. Cần Node 22+ (Node 24 cho cài đặt thật), Python/Playwright/Chromium và Git sẵn sàng.

## Migration và trạng thái

Giữ database/bindings hiện có. Áp migration 0101_evolution.sql, 0102_autonomy.sql (nếu chưa chạy), 0103_platform.sql trên staging trước. Cập nhật Worker và Pages riêng theo cấu hình thật. Không tự đổi database ID, R2, Vectorize dimension, secret hay URL. V103 dùng Admin card mới và module ARKUIV71.notify/ask nguyên bản; User index và CSS/toast giữ nguyên. Các tính năng 11 tab kế thừa từ V102, không khẳng định đã nâng cấp toàn bộ backend media/model hoặc kiểm thử end-to-end production.

## Luồng thực tế khi chưa có VPS

1. Đăng nhập Admin, dùng ARK Platform kiểm tra schema; Quét vấn đề tạo hàng đợi theo aggregate HTTP 7 ngày, cập nhật tối đa 1 lần/ngày, không coi lỗi HTTP là root cause. Có thể xem xét, mở lại, đánh dấu xử lý với bằng chứng; ngày tiếp theo lỗi xuất hiện lại sẽ mở lại. Chạy V102 Evolution/Agent/Skill/RAG/Model Health như trước. 
2. Benchmark model: tự viết dataset fixture (equals, contains, json_fields), lưu SHA và chạy từng case. So sánh hai run cùng SHA, xem lỗi và regression. Model thực dùng cấu hình Admin hiện tại, không lưu nội dung output; không tự đổi routing hoặc claim chất lượng ngoài fixture. Một case có thể tính phí. 
3. Code Intelligence `--platform index` chỉ đọc Git HEAD, truy xuất với path/line/commit. `--evolve cycle` nhận export DAG hoặc controller feed, chỉ chọn các file trong allowlist V86/V102. `--send-source` cho phép gửi đúng source commit vào model cấu hình, không gửi file env. Review diff; candidate chỉ là đề xuất, syntax gate không phải full CI.
4. `--evolve publish` hoặc controller opt-in tạo Draft PR, không merge, không deploy production. CI phải được cấu hình độc lập: review và pin action commit SHA, dùng mẫu `config/ark-evolution-ci-v103.yml`, checkout exact PR head. Không dùng `pull_request_target`, không cấp secret production cho CI chạy ứng viên. 
5. `--platform release-check` dùng GitHub App read-only (hoặc token read-only riêng), kiểm tra repo/base/head, PR diff allowlist tối đa 4 file, SHA workflow đã duyệt giống nhau trên base và head, workflow ID, latest exact run, tất cả required jobs/steps thành công. Thiếu hoặc skip sẽ BLOCKED. Đây là bằng chứng quan sát GitHub, không phải chữ ký phát hành; không tự merge/deploy. `--security` gọi ba scanner (Gitleaks, OSV-Scanner v2, Semgrep) đã provision và rule ngoài checkout. Mất tool hoặc lỗi => BLOCKED. Scanner chưa được cài sẵn, cần kiểm tra kết quả và coverage riêng. CI template chưa tự bật scanner bởi rule/tool do operator quản lý; yêu cầu bước Security checks khi đã cấu hình.
6. Sau khi CI/security đạt, Admin duyệt staging, smoke thật, lưu release SHA và deployment ID. Rollback production theo tài liệu cuối; không có automatic rollback được xác minh. Các bài học chỉ lưu bằng chứng đã duyệt theo V102.

## Vận hành tự động có kiểm soát

Worker `ARK103_AUTO_SCAN=1` + Cron hiện hữu + owner hợp lệ sẽ quét mỗi UTC ngày. Pages `ARK103_FEED_ENABLED=1` và token riêng mới cho phép controller đọc aggregate; endpoint không trả prompt, mã nguồn, identity, secret, không có quyền ghi. Cấu hình token và HTTPS feed trên máy tin cậy, không trên runner. `--controller` với `ARK103_ALLOW_AUTO_CYCLE=1` và explicit source consent đọc feed, dedupe theo commit/lỗi, tối đa 1 lượt/ngày, tạo ứng viên bằng adapter V102. Nếu muốn Draft PR tự động, cần `--auto-pr` và `ARK102_ALLOW_AUTO_PR=1`, reviewer phải low risk/approve. Candidate không tự sửa test, gate, auth, policy, UI/toast hoặc deploy. Không có eligible finding => không gọi model. Lượt lỗi không lặp vô hạn; điều tra state trước khi cho chạy lại.

## Phạm vi đã triển khai và chưa được xác nhận

- Có: mã nguồn, migration, control plane D1, benchmark, queue, feed, controller, Git index, CI metadata verifier, scanner adapter, runner/API kế thừa, server setup trong installer; offline fullstack build/test profile script cho image do operator phê duyệt.
- Chưa có/hoàn thiện: full-stack public live preview với network isolation, đầy đủ container image mọi ngôn ngữ, tự động merge/rollback production, independent signed CI attestation, toàn bộ multimodal backends mới, tự train/fine-tune model, Graph RAG/semantic Code RAG nâng cao, tự tune router/skill dựa trên CI độc lập, stress test và security audit production. V102/D1/Worker/API provider thật, GitHub thật, Docker/runsc và VPS cần nghiệm thu. Không gọi các nội dung này là 100% đã chạy.
- Giữ 11 tab User, Admin Workspace, UI/toast/dialog V100 và cơ chế miễn quota User cho Admin. Giới hạn vận hành nền vẫn áp dụng; không tự cấp quyền. Tất cả phần cần server/credential đã được gom vào cùng script và tài liệu, không có đợt nâng cấp bắt buộc khác để chạy phần đã viết.

---
## Phụ lục: hướng dẫn chi tiết kế thừa V102 (các tên script lịch sử dùng để giải thích; ưu tiên lệnh tích hợp V103 ở trên)
# ARK AI V102 — Hướng dẫn sử dụng, triển khai và nghiệm thu

Bản tích lũy V101 + V102. Không cần thuê VPS để sử dụng DAG, Multi-Agent, Skill lifecycle, model transport health, RAG reconciliation và công cụ tự đề xuất patch chạy trên máy phát triển. VPS chỉ cần cho runner cách ly, dịch vụ nặng và vận hành server dài hạn. Không phải toàn bộ wishlist V101–V110 đã được nghiệm thu production.

## 1. 5 file bàn giao

| Tệp | Nội dung |
|---|---|
| FIX_ARK_FULL_V102.py | Installer Python duy nhất, tự chứa tất cả source bổ sung và source kế thừa |
| ARK_HDSD_FULL_V102.md | Tài liệu này; trong repo mang tên ARK_HDSD_FULL.md |
| ARK_ENV_SETUP_V102.md | Toàn bộ danh mục biến nhận diện được, binding, lệnh kiểm tra và cấu hình |
| ARK_SERVER_TODO_V102.md | Công việc, tiêu chí nghiệm thu khi có VPS và những phạm vi còn thiếu |
| SETUP_ARK_SERVER_V102.sh | Một file setup với hai vai trò trusted/runner; yêu cầu source sau installer |

Giữ 11 tab User, Admin Workspace, toàn bộ CSS, notify.js, ark-ui-v71.js, ark-ui-unified.js, index.html theo đúng nội dung V101. V102 chỉ thêm card trong Admin và 3 nút RAG trong Workspace, sử dụng class hiện có và ARKUIV71.notify/ask. Không thêm npm dependency, không đổi hạn mức nghiệp vụ User sang Admin, không tạo .bak, không ghi secret, không tự merge/deploy production. Kiểm thử UI cô lập chưa chứng minh đồng bộ 100% trên mọi màn hình và dữ liệu production.

## 2. Cài đặt ngay (Windows/Linux, không VPS)

Đặt installer trong repository thật, có index.html, functions/api/generate.js, js/chat-stream.js và ark66-worker/worker.js. Commit các sửa đổi hợp lệ lên Git trước, không chạy trên thư mục chỉ chứa file FIX. Python >=3.10, Node >=24 của dự án; kết nối tải dependency cần hoạt động.

```powershell
python FIX_ARK_FULL_V102.py --check
python -m pip install playwright beautifulsoup4
python -m playwright install chromium
python FIX_ARK_FULL_V102.py
```

`--check` chỉ lập kế hoạch. Nếu conflict, installer dừng trước khi ghi; cần xử lý trên checkout thật. `--skip-install` chỉ áp dụng source, không đồng nghĩa build/test PASS. Installer giữ logic merge an toàn và cleanup có checksum V87. Không sao chép .env, .dev.vars hoặc GitHub App key vào mã nguồn.

## 3. D1 và deploy (phải thực hiện trên môi trường của bạn)

1. Xác minh đúng D1 đang dùng cho Pages/Worker. Dùng staging riêng trước; lưu phương án khôi phục D1 theo policy (không tạo file .bak của source).
2. Nếu chưa có V101, chạy migration 0101; tiếp tục 0102. Các lệnh ví dụ chạy từ root, thay đúng tên DB, config và môi trường. Không tạo D1 mới cho production chỉ để cài V102.

```bash
npx wrangler d1 execute YOUR_EXISTING_D1 --local --file migrations/0101_evolution.sql
npx wrangler d1 execute YOUR_EXISTING_D1 --local --file migrations/0102_autonomy.sql
# Chỉ sau khi xác minh staging DB và quyền truy cập:
# npx wrangler d1 execute YOUR_STAGING_D1 --remote --file migrations/0101_evolution.sql
# npx wrangler d1 execute YOUR_STAGING_D1 --remote --file migrations/0102_autonomy.sql
```

Khi dùng config Worker thực tế, chỉ định `--config` đúng file nếu Wrangler cần; không dùng tên DB ví dụ trên remote. Migration V102 bổ sung bốn bảng, không sửa schema User. Production áp dụng sau khi staging đạt. DB từ xa không được thay đổi trong lần tạo gói này.

3. Chạy full build, tất cả bộ test cũ và mới trên repository thật (installer mặc định làm). `.ark74-dist` là output Pages đã build. Triển khai Worker riêng: `npx wrangler deploy --dry-run --config wrangler.toml` trong `ark66-worker` với đúng cấu hình của bạn; không dùng wrangler.example.toml làm production. Sau khi Worker staging và bindings hoạt động, deploy Pages staging riêng với `npm --prefix ark66-worker run deploy:pages -- --project-name=YOUR_STAGING_PAGES --branch=ark-staging`. Không áp dụng cấu hình example chứa placeholder. Không triển khai production nếu thiếu test, D1, Worker hoặc secret.
4. Kiểm tra Admin session, 11 tab User, Workspace chỉ Admin, API /api/admin/autonomy-v102, D1 migrations, gateway thật, Worker thật, RAG và các API tab liên quan. Giữ `ADMIN_EMAILS` nhất quán. Không bật feature flag trước khi schema sẵn sàng.

## 4. Sử dụng Evolution V102 (Admin > Phân tích & Cải tiến)

Card mới nằm cạnh Evolution V101 và Performance Lab, không tạo tab User. Nhấn Đọc trạng thái, chọn workflow và Tạo workflow, sau đó Chạy các bước còn lại. Chọn lại checkpoint để tiếp tục sau reload.

| Workflow | Thực hiện |
|---|---|
| Evolution / Quality | Quan sát usage thật, thống kê Skill, D1 Knowledge theo owner, chẩn đoán lỗi/latency, lập kế hoạch |
| Research | Quan sát, chẩn đoán, metadata GitHub của danh sách repo cố định (URL/license/update status), kế hoạch và AI tư vấn đã xác nhận |
| Multi-Agent | Quan sát, bộ nhớ bài học Admin đã duyệt, chẩn đoán; gọi riêng Planner, Reviewer, Synthesis với kết quả dependency đã lưu |

DAG hỗ trợ 1–12 node, mỗi operation một lần, dependency graph không vòng lặp, tối đa hai bước local song song; model/research chạy riêng. CAS/revision và lease 90s, mỗi node tối đa 3 lần, TTL 7 ngày. Hủy ngăn kết quả đang chạy ghi đè; không bảo đảm hủy được request provider đã gửi. Nếu node failed có thể tiếp tục trước khi hết số lần thử; khi hết, các node phụ thuộc không chạy và workflow kết thúc lỗi. Backend cho phép DAG custom qua action create với `nodes:[{id,op,deps}]`; operation chỉ trong allowlist. Không nhận script, lệnh, URL hoặc tool tùy ý. Reviewer là vai trò model tách biệt, không phải xác minh độc lập hoặc model khác bắt buộc. Không đếm ý kiến AI là test PASS.

Tải checkpoint JSON để đưa vào công cụ cycle ở mục 7. V101 vẫn sử dụng được để gắn báo cáo source audit hoặc tư vấn riêng. Card V102 không tự lấy source Git từ máy tính của bạn.

### Tự chạy nền không cần VPS

Trên Worker `ark-cloud-v66`, set `ARK102_AUTO_DAG=1`, `ARK101_MONITOR_OWNER` là email Admin thật và `ADMIN_EMAILS` chứa email đó. Đã áp 0102, giữ Cron Trigger cũ. Lịch gợi ý `*/15 * * * *` UTC; mỗi tick tạo tối đa một workflow/ngày UTC theo owner, advance tối đa hai workflow đã lưu. Sau vài tick hoàn thành các bước local. Cron không gọi model, research, runner hoặc sửa source; owner khóa sẽ không chạy. Tắt bằng `ARK102_AUTO_DAG=0`. Cron V101 có flag độc lập; tránh bật cả hai nếu không muốn trùng phân tích. Cần xác minh Cron thật qua dashboard và D1.

### Bài học

Sau workflow done và có commit + bằng chứng đã review, nhập `{"commit":"<40 hoặc 64 hex>","lesson":"...","evidence":"..."}` và Lưu bài học. Một commit/run/owner được lưu idempotent; record mang nghĩa Admin xác nhận, không phải CI độc lập. Multi-Agent chỉ đọc tối đa 5 lesson gần nhất của chính owner, khi đã xác nhận gọi model. Không gửi dữ liệu người dùng khác, credential, log nhạy cảm. Đây là learning loop dựa trên kết quả và prompt, không fine-tune trọng số model.

## 5. Skill lifecycle

Trong card V102 mở Skill version & đánh giá. Có thể nhập yêu cầu và AI tạo manifest (model Admin, có chi phí), hoặc tự điền:

```json
{"id":"response_check","version":"1.0.0","name":"response_check","description":"Kiem tra dinh dang","instructions":"Tra ve chu OK khi input la check.","tests":[{"input":"check","contains":["OK"]}]}
```

1. Đọc manifest; chỉ prompt-only, không tool permission. Lưu version; version không ghi đè.
2. Nhập `response_check@1.0.0`, bấm Đánh giá bằng model. 1–3 fixture gọi gateway hiện tại. Literal assertions là tiêu chí cơ bản; vẫn cần test domain và review quyền sử dụng. Kết quả thiếu hoặc model lỗi là fail.
3. Duyệt & tải Skill chỉ khi fixture đạt và xác nhận quyền sử dụng. Có thể tải JSON hoặc bấm Cài Skill (tắt) để thêm idempotent vào bảng `skills` hiện tại; scope manual, disabled. Nó xuất hiện trong Skill Manager toàn hệ thống cho Admin. Không tự bật, không tự thêm tool hay ghi đè Skill sẵn có. Dùng luồng V93 để kích hoạt sau review. Chỉnh nội dung phải tạo version mới.

## 6. RAG và Model health

Trong Admin Workspace > Knowledge: chọn project và file. Nút Adaptive RAG phân rã câu hỏi theo dấu câu, truy xuất hybrid và hợp nhất reciprocal ranking, kết quả có file/revision/part. Kiểm tra index đối chiếu expected IDs, D1 manifest/content và Vectorize namespace. Sửa index file chỉ sau xác nhận, chạy lại index revision hiện tại nếu thiếu; không xóa toàn bộ project. Vectorize upsert bất đồng bộ, hãy kiểm tra lại sau. Không phải kiểm định embedding toàn bộ hay xác minh sự thật của nguồn. Workers AI/Vectorize phải có binding thật. Chưa có LLM query planner đầy đủ hoặc GraphRAG mới; vẫn giữ graph V66/V97.

`ARK102_MODEL_HEALTH=1` trên Pages/Worker nơi dùng `callClaude` sau migration 0102 để bật thống kê. Theo dõi success/failure transport và latency EWMA theo gateway/model/format; 3 lỗi transient trong 5 phút mở circuit 60s trong luồng fallback. Không ghi prompt, raw errors, key; scope là digest server-side. Request NO_FALLBACK vẫn thử model cụ thể. Stream success chỉ nghĩa kết nối/đầu response mở, chưa chắc stream hoàn chỉnh. Tắt bằng `0`. Không áp ngân sách User cho Admin; không tự đổi model được phép hay priority của người dùng.

## 7. Tự sửa code, kiểm tra, mở Draft PR trên máy phát triển (không VPS)

Cấu hình nhóm `code` trong ARK_ENV_SETUP; dùng HTTPS OpenAI-compatible gateway được phép gửi source. Có thể dùng key/gateway hiện tại nếu đúng format; không đưa credential vào prompt. Dùng checkout Git sạch, chỉ file được allowlist V86, không UI/toast/auth/policy, không test harness, dependency, workflow. Model tạo exact text replacements, không thực thi shell hay tự áp dụng file production. Chỉ chọn 1–4 file, tối đa 60k ký tự tổng source; file quá lớn phải chia phạm vi hoặc review thủ công.

```bash
python scripts/ark-env-check-v102.py --group code
python scripts/ark-autonomy-code-v102.py propose --file lib/gen/chat.js --goal "Investigate the reproduced failure and propose a minimal fix" --output candidate.json --send-source
python scripts/ark-evolution-branch-v101.py --check candidate.json
```

Nếu muốn dùng workflow hoàn thành tự chọn mục tiêu từ phát hiện, tải JSON và chạy:

```bash
python scripts/ark-autonomy-code-v102.py cycle --report ARK-WORKFLOW-ID.json --output candidate.json --send-source
```

Cycle chọn nhóm task có bằng chứng high/medium đã hỗ trợ, map vào danh sách file an toàn, gọi model lập patch, kiểm tra cú pháp Node trên file tạm (không chạy candidate), gọi Reviewer trên diff. Nếu không có phát hiện hoặc source phù hợp, dừng đúng lỗi. Cần file output mới (không ghi đè). Reviewer khác vai trò; có thể set `ARK102_REVIEW_MODEL` riêng. Syntax pass không phải functional test; review AI không phải phê duyệt production.

Đọc diff rồi chuẩn bị worktree riêng:

```bash
python scripts/ark-evolution-branch-v101.py --check candidate.json
python scripts/ark-evolution-branch-v101.py --prepare candidate.json --base EXACT_BASE_SHA --approve EXACT_PLAN_SHA256 --worktree ../ark-candidate
```

Không chạy candidate chưa review trên máy chứa credential. Chạy build/test trong CI không secret hoặc runner VM độc lập. `candidate.json` chứa source, chỉ lưu trong workspace phát triển an toàn và không đưa lên repo công khai.

### GitHub PR thật (chỉ sau khi cấu hình quyền)

Cấu hình nhóm github: repo được phép, base branch (ưu tiên ark-staging), GitHub App hoặc token hạn quyền. CLI tạo blob/tree/commit/branch trên GitHub REST từ đúng base SHA; tạo Draft PR. Không push trực tiếp main, không merge, không deploy. Giữ base checkout sạch và remote base đúng commit. Ví dụ:

```bash
python scripts/ark-autonomy-code-v102.py publish --plan candidate.json --approve EXACT_PLAN_SHA256 --base-branch ark-staging
```

Tùy chọn `cycle ... --auto-pr` chỉ khi `ARK102_ALLOW_AUTO_PR=1`, source consent và reviewer low-risk/approve, syntax gate đạt; vẫn chỉ Draft PR, không bỏ human review/CI. Không bật tự động nếu chưa có branch protection, review policy và CI. Khi API tạo branch thành công nhưng tạo PR lỗi, branch đã được in để Admin kiểm tra (không tự xóa).

CI: mẫu `config/ark-evolution-ci-v102.yml` chạy PR không secret. Review và pin action SHA, cài vào `.github/workflows/` trên branch trusted, bảo vệ workflow/test harness ngoài quyền Agent. Cấu hình check names ở `ARK102_REQUIRED_CHECKS`, đọc check-runs của exact candidate SHA:

```bash
python scripts/ark-autonomy-code-v102.py check-pr --number 123 --sha EXACT_CANDIDATE_SHA
```

Chỉ ghi `allRequiredPassed=true` nếu tất cả tên check yêu cầu của SHA hiện tại thành công. Đây là quan sát GitHub check-runs, không xác minh nguồn của mọi check hoặc phê duyệt merge. GitHub ruleset cần ràng buộc app/check source và review độc lập. Không coi skipped/neutral là pass. Mẫu `config/ark-evolution-staging-v102.yml` chỉ deploy Pages staging trên nhánh được bảo vệ, môi trường `ark-staging`, token staging riêng; phải cấu hình Worker/DB/keys staging và live smoke. Không copy mẫu thẳng vào production mà chưa kiểm tra. Không có production auto-deploy trong V102.

## 8. Runner và server (sau này)

Xem ARK_SERVER_TODO.md. Khi runner dedicated VM đã được cấu hình gVisor/runsc, Docker và profile image theo digest thật, setup script cài gateway loopback port 8742. Pages cấu hình HTTPS origin và bearer token riêng. Trong card V102 > Runner VPS: kiểm tra runner; chọn runtime đã cấu hình; nhập mảng file JSON như `[{"path":"main.py","content":"print(123)"}]`; xác nhận chạy, giữ Job ID để xem lại hoặc dừng. Profile quyết định command trên server, không nhận command từ frontend. Runner hỗ trợ multi-file compile/run/test offline; full-stack profile cần CI image và test script đã chuẩn bị. Không có interactive terminal/port preview/public app hosting, không cấp network hay mount prod. Với file lớn dùng CI repository, không gửi full repo qua body giới hạn 192KiB. Status cleanup_failed nghĩa không xác minh được container đã xóa; kiểm tra host ngay. Docker/runsc thật và smoke từng runtime chưa kiểm tra trong môi trường tạo gói.

## 9. Kiểm thử và giới hạn

Các test mới đi vào installer: `node scripts/test-autonomy-v102.mjs`, `python scripts/test-runner-v102.py`, `python scripts/test-code-v102.py`, `python scripts/test-ui-v102.py`. Bộ Node dùng SQLite thật; vector/model/GitHub adapters mock; Python dùng repo Git thật và HTTP loopback, Docker command contract mock. Chromium sử dụng markup/CSS/toast thật của V101, mạng API mock, 5 viewport x 2 theme, xác nhận hủy, trạng thái lỗi, runner fixture. Các test V101 SQLite/UI và V100 compiler UI đã chạy đạt. Full build/remote providers/real D1/Worker/GitHub credentials/VPS không sẵn có; bắt buộc chạy trên checkout thật trước release. Không đánh dấu mock là production pass.

Các phạm vi còn lại không chỉ phụ thuộc VPS: tổng thể 11 tab media/document/research chưa được mở rộng toàn bộ, memory đa tầng/consent và auto training chưa đầy đủ, full-stack preview/LSP chưa hoàn chỉnh, tự tích hợp dependency mới, vulnerability scanners và độc lập CI security/evaluation chưa được chứng nhận, production canary/rollback tự động chưa thực hiện. Xem checklist server và release để biết phần nào cần phát triển tiếp, không chỉ điền biến.

## 10. Khôi phục

Tắt feature flags và tạm dừng cron; hủy workflow/job, kiểm tra runner cleanup. Dùng Git/release đã xác minh để khôi phục source và Pages/Worker; không xóa D1 tables khi rollback nếu không có kế hoạch migration. Không chạy script cũ đè lên bản mới có sửa đổi riêng nếu `--check` báo conflict. Giữ log audit và dữ liệu theo retention; không lưu source/secret trong telemetry. Không có thay đổi production nào được thực hiện trong quá trình bàn giao.

## Phụ lục — Audit và worktree V101 vẫn sử dụng được

## 7. Audit mã nguồn trên máy hiện tại

```bash
python services/ark-evolution/audit.py --root . --output ARK_SOURCE_AUDIT_V101.json
```

Công cụ đọc **commit HEAD**, không đọc file untracked, file bí mật, working tree đang sửa hoặc symlink; không chạy code. Dùng Git `ls-tree`, `cat-file`, Python AST, Node parser. Giới hạn snapshot 20.000 file hợp lệ, blob tối đa 1 MiB cho parser, tối đa 500 lần check và khoảng 18 giây; nếu thiếu Node/timeout/giới hạn thì ghi `syntaxSkipped`. Không tự overwrite report. Exit 0 = không phát hiện lỗi cú pháp trong phần đã check, 2 = có lỗi (report vẫn tạo), 1 = audit lỗi. Chỉ số file là file hợp lệ theo bộ lọc; không phải toàn bộ source. Không kiểm tra dependency/runtime/semantic correctness.

Tại card V101 chọn job `review`, chọn file JSON audit, **Gắn báo cáo**, xác nhận chung. API chỉ lưu các số liệu, commit hash và tối đa 30 tên file lỗi; không lưu nội dung code. Báo cáo nhập từ máy local là evidence do người dùng cung cấp, chưa xác minh độc lập. Gắn audit mới sẽ bỏ tư vấn cũ vì bộ bằng chứng thay đổi.

Khi có VPS, Audit Service thực hiện cùng chức năng cho snapshot server đã cấu hình. Nhấn **Kiểm tra Audit Service** rồi **Quét snapshot server**; chỉ gọi endpoint cố định có token. Nếu server chưa có, không cần dùng.

## 8. Chuẩn bị patch có kiểm soát bằng ARK Evolution V86 + V101 Git branch

V101 không tự chạy code hoặc ghi vào source production. Dùng card V86 phía trên để chọn file và mục tiêu cụ thể, review nguồn, xuất `ARK_EVOLUTION_PLAN_V86.json`. V86 mỗi batch 6 đoạn review + 4 yêu cầu patch; model có thể fallback. Chỉ gửi source đã loại secret và xác nhận. Trích dẫn source được kiểm tra nhưng không bảo đảm issue chính xác.

Dùng công cụ V101 chuẩn bị candidate trong Git worktree mới, ngoài thư mục gốc (không cần VPS):

```bash
python scripts/ark-evolution-branch-v101.py --check ARK_EVOLUTION_PLAN_V86.json
# Đọc diff; ghi lại đúng BASE COMMIT và SHA-256 được in ra.
python scripts/ark-evolution-branch-v101.py --prepare ARK_EVOLUTION_PLAN_V86.json --base <BASE_COMMIT> --approve <SHA256> --worktree ../ark-evolution-candidate
```

Thay `<...>` bằng giá trị thật (PowerShell không giữ dấu ngoặc nhọn). Yêu cầu root Git checkout trusted và tracked tree sạch; worktree path chưa tồn tại. Công cụ tái sử dụng V86 kiểm tra schema, file allowlist, secret patterns, original/new hash và symlink. Helper V101 không nhận patch HTML/CSS/toast/notify/UI, để thay đổi giao diện phải review thủ công. Tạo branch `ark/evolution/v101-...`, áp patch logic vào đó; không ghi gốc, không auto commit/push/test/deploy. Worktree là candidate phát triển, **không phải backup** và không phải sandbox bảo mật. Git checkout trusted có thể có filter/config cục bộ; không dùng với repo lạ.

Review candidate diff. Chạy build/test **trong VM/CI dev cách ly**, không có production secret và không chạy mã AI chưa review trên máy chứa dữ liệu nhạy cảm. Khi đủ gate thì commit candidate, tạo PR, review độc lập, staging. Không tự sửa test harness để pass. Có thể dùng `scripts/ark-evolution-v86.py --check` cho plan V86; `--apply` trực tiếp vào checkout chỉ dùng khi đã xác nhận branch riêng. Không áp patch V86 vào production.


# V105 — Vòng lặp nâng cấp có kiểm soát (đọc phần này trước các hướng dẫn cũ)

Chỉ cần installer FIX_ARK_FULL_V105.py. Không cần chạy các installer cũ. `--check` không ghi file; `--self-test` kiểm thử payload độc lập; `--verify-only` cần checkout đầy đủ. Cài trên checkout tin cậy, không tự merge/deploy production; giữ Git commit và đường phục hồi. Cài đặt mặc định không bật timer, không ghi secret, không chạy migration từ xa. V105 thêm migration `migrations/0105_upgrade.sql` trên Pages D1 hiện tại (staging trước). Dùng `--docs env` và `--docs server`. Không chạy đồng thời controller V103 và V105.

## Trình tự vận hành

1. Chạy `python FIX_ARK_FULL_V105.py --check` rồi `python FIX_ARK_FULL_V105.py` trên repo đầy đủ. Dùng `--verify-only` khi cần kiểm tra lại. Không deploy nếu build/test fail hoặc skip. Giữ toàn bộ kiểm thử kế thừa, không sửa test để ép pass.
2. Tạo GitHub branch protection cho base, branch staging riêng (`ark-staging` nếu dùng mẫu), repository auth đọc source/CI và quyền ghi candidate riêng (không merge, không bypass rules). Đọc các biến V105 ở cuối tài liệu env. Chỉ truyền mã nguồn đến provider được phép; không truyền secret. Review/pin workflow, action SHA, runner và scanner rules độc lập. Hai file `config/ark-evolution-ci-v105.yml`, `config/ark-evolution-staging-v105.yml` là mẫu chưa kích hoạt; chuyển bản đã duyệt vào `.github/workflows/`, cấu hình workflow ID/path/hash và tên job/step chính xác. Không cấp secrets cho CI chạy candidate code. Chỉ staging được review mới có deploy credentials; cung cấp adapter triển khai staging tin cậy, cô lập như tài liệu server.
3. Áp migration 0101–0105 chưa có theo thứ tự trên D1 staging rồi production theo quy trình riêng. Muốn hiển thị tiến trình thật trong Admin, bật `ARK105_STATUS_ENABLED=1` trên Pages và cấp token status riêng cho Pages và host. Không phải quyền chạy lệnh. Admin view chỉ đọc status đã báo cáo, không phải chứng nhận production.
4. Tạo bản sao cấu hình mẫu `config/ark-upgrade-job-v105.example.json` với ID duy nhất, mục tiêu/tiêu chí được duyệt, danh sách file thuộc allowlist. Tối đa bốn chặng và bốn file hiện có; chia tính năng lớn thành nhiều PR được duyệt. Không được chỉnh auth, CI, test, UI shell/toast, policy, dependencies hoặc bí mật bằng Agent. `base` nên là SHA đầy đủ được duyệt, hoặc `protected-head` nếu chấp nhận tự chọn head của nhánh đã được bảo vệ. `sourceConsent=true` và `ARK105_SOURCE_CONSENT=1` là đồng ý rõ ràng gửi source cần thiết đến provider cấu hình. Cả model viết và model review phải được khai báo riêng. `allowDraft=false` mặc định.
5. Chạy trên máy tin cậy (PowerShell hoặc shell, thay đường dẫn thực tế):

```
python FIX_ARK_FULL_V105.py --upgrade --state "$HOME/.ark-upgrade" enroll --manifest config/ark-upgrade-job-v105.example.json
python FIX_ARK_FULL_V105.py --upgrade --state "$HOME/.ark-upgrade" tick --id chat-regression-001
python FIX_ARK_FULL_V105.py --upgrade --state "$HOME/.ark-upgrade" status --id chat-regression-001
```

Mỗi tick tiến đến gate hoặc checkpoint, không chạy mã ứng viên trên host tin cậy. Lặp tick khi đến hạn retry, CI hoặc staging. Khi `ready`, đọc bản vá `candidate-<SHA256 của JSON job id>.json` trong state directory và xem `candidateHash` từ status. Cho phép `ARK105_ALLOW_DRAFT=1` nếu đã cấp quyền GitHub. Duyệt đúng hash ứng viên bằng `tick --id <id> --approve <candidateHash>`. Auto Draft chỉ khi `allowDraft=true`, `ARK105_AUTO_DRAFT=1` và `ARK105_ALLOW_DRAFT=1`. Chỉ tạo Draft PR ở nhánh ứng viên; không tự merge. Nếu thao tác publish không rõ kết quả, đọc GitHub và chỉ dùng `attach --id <id> --pr <number> --head <sha>` khi đã đối chiếu bằng chứng. Không blind retry. `recover` chỉ cho stale operation; `resume` cho job bị chặn có thể khôi phục; `cancel` dừng khi không có operation in flight. Nếu CI fail, xử lý nguyên nhân, tạo manifest mới; không bỏ gate.
6. Khi PR có CI độc lập trên SHA chính xác, controller chờ staging. Admin phê duyệt/promote đúng SHA lên branch staging, chạy workflow staging với input candidate_sha. Cả 12 journey phải có hành động và assertion kết quả thật, không chỉ kiểm tra tab xuất hiện. Workflow staging phải deploy Pages, Worker và migration trên tài nguyên staging biệt lập. Khi đạt, `complete` chỉ có nghĩa là CI + staging đã xác nhận; **chưa deploy production**. `--upgrade --state PATH learning` đọc bài học theo SHA/CI run; controller đưa bằng chứng này vào chặng sau, không fine-tune model.
7. Muốn tự phát hiện việc sửa, bật feed V103, `ARK105_MONITOR_ENABLED=1` và chọn `ARK105_MONITOR_TASKS` theo danh mục task thực trong `scripts/ark-controller-v103.py`. Dùng `python FIX_ARK_FULL_V105.py --upgrade --state "$HOME/.ark-upgrade" tick --monitor` trên máy còn chạy. Controller giới hạn một tác vụ repair/ngày và không trùng finding/commit. Để chạy định kỳ khi tắt PC, cài timer upgrade trên host tin cậy (xem server). Không bật cùng controller cũ. Các công việc ngoài allowlist được thực hiện bằng PR có người quản trị hướng dẫn.

## Công cụ chất lượng và vận hành (đều trong cùng installer)

- `--quality matrix --root <checkout> --rules <reviewed-rules>`: chỉ chạy trên runner CI dùng một lần, không credentials, `ARK105_CREDENTIAL_FREE_CI=1`. Build + Node regression + 23 bài Python + Gitleaks/OSV/Semgrep, fail khi thiếu tool, thiếu file nền hoặc skip. Không chạy ứng viên chưa tin cậy trên máy giữ key hoặc production.
- `--quality dependency --root <checkout> --state <private-dir> --package <npm-name> --version <exact-version>`: cần `ARK105_ALLOW_DEPENDENCY_RESEARCH=1`. Chỉ metadata/lockfile, engine compatibility, license allowlist, integrity, npm audit high/critical. Không lifecycle scripts, không auto-install/merge. File proposal phải được review giấy phép bắc cầu, tích hợp chức năng, security/CI rồi mới commit. Không hỗ trợ tự động mọi hệ sinh thái package.
- `--upgrade --state <private-dir> benchmark --file <paired-results.json>`: so sánh cùng model, tập test, case, p95, error và quality; xem `scripts/ark-upgrade-v105.py` để biết schema. Kết quả là đề xuất cải tiến, không tự đổi router.
- `--quality heal-audit --state <private-dir>`: probe local Audit service cố định. `--apply` chỉ khi `ARK105_ALLOW_AUDIT_HEAL=1`, host Linux và quyền operator restart đúng service. Ba lần probe fail, giới hạn một lần restart mỗi giờ; không tự restart production/DB/runner. Cần health check sau restart. Không tự thiết lập quyền sudo.
- `--stage-smoke --fixture <reviewed-journeys.json> --storage-state <synthetic-session.json>`: cần staging HTTPS riêng và browser; fixture `schema=ark105-staging-journeys`, 12 `journeys` gồm tab chat,image,video,code,movie,docs,data,marketing,audio,research,library,admin; page /index.html hoặc /admin.html; steps có op/selector/value khi cần, timeoutMs tùy chọn. Các op: click, fill, select, assert-visible, assert-text, assert-nonempty. Chọn đúng selectors trên deployment thật, dùng dữ liệu synthetic, assert kết quả API/artifact thật. Không gửi session test cho Agent.

## Release/canary/rollback (Admin độc lập, không nằm trong quyền Agent)

Đọc `--release-control --help` và các mẫu JSON `config/ark-canary-v105.example.json`, `config/ark-rollback-v105.example.json`, `config/ark-d1-recovery-v105.example.json`, `config/ark-canary-metrics-v105.example.json`. Chỉ dùng host riêng của operator, token tách biệt. `--release-control --state <private-dir> inspect [--d1]` đọc deployment và bookmark hiện tại. Trước canary phải có 2 Worker version đã upload/tag đúng commit (`workers_tag`), bằng chứng CI + staging đúng candidate SHA trong state V105, bindings, Pages và schema tương thích ngược. Cấp quyền đọc state V105 cho operator theo cách an toàn, không cấp production token cho controller.

`--release-control --state <private-dir> canary --manifest <manifest.json> [--metrics <metrics.json>]` xuất kế hoạch và hash, không thực thi. Sau review và `ARK105_ALLOW_RELEASE=1`, thêm `--apply --approve <approve_sha256>`. Tăng 5/10/25/50/100% Worker traffic, mỗi bước phải đọc deployment mới, đo riêng từng version >=100 request/10 phút, cung cấp metrics thật. Nếu lỗi/latency vượt ngưỡng, kế hoạch trả traffic về stable. Không tự thu thập metrics Cloudflare, không tự đổi Pages. Không giả lập metrics rồi áp production.

`rollback --manifest` tương tự lập kế hoạch Worker rồi Pages theo đúng ID hiện tại/stable và commit; tương thích schema là điều kiện bắt buộc. Đây không phải giao dịch atomic; nếu có journal partial/uncertain, dừng và đối chiếu dashboard, không retry mù. D1 restore dùng `d1-restore --manifest` riêng: freeze writes, export/kiểm tra phạm vi mất dữ liệu sau bookmark, xác nhận mốc hiện tại và target. Chỉ khi `ARK105_ALLOW_RELEASE=1`, `ARK105_ALLOW_D1_RESTORE=1`, `--apply --approve <hash> --ack I_ACCEPT_D1_DATA_LOSS`. Xác nhận dữ liệu và health trước mở ghi. Không rollback DB tự động. Luôn chuẩn bị restore point, migration tương thích ngược và phương án khôi phục từng dịch vụ. Không tạo bản sao .bak trong source; cơ chế phục hồi dữ liệu production vẫn cần theo chính sách của bạn.

## Phạm vi đã kiểm thử / còn phải nghiệm thu

Payload fixture có SQLite/Git thật, mock model/GitHub/Cloudflare, Chromium native UI với HTTP fixture. Không thể gọi đó là build đầy đủ hoặc production pass. Repo nền thiếu một số file ngoài payload (build69.mjs, work.js, auth.js, admin-session.js, ark_v3_memory_test.cjs). Staging adapter /opt/ark-ci/deploy-staging, bộ journey thật, GitHub protection, CI runner, Cloudflare binding/credentials, metrics và VPS cần cấu hình/kiểm thử trên hạ tầng thực. V105 kết nối source→candidate→review→Draft PR→CI→staging→learning; các bước dependency, benchmark, healing, canary và rollback là công cụ riêng có kiểm soát, chưa phải vòng lặp tự động toàn bộ production. Không cho phép tự sửa Agent/governance hoặc mở rộng quyền.
