# V104 — biến bổ sung (không thay thế cấu hình V103)

| Tên | Nơi cấu hình | Ý nghĩa |
|---|---|---|
| ARK104_CI_RECEIPT_ENABLED | Pages server vars | mặc định 0; 1 sau migration |
| ARK104_CI_RECEIPT_TOKEN | Pages secret + máy verifier | token riêng 32–256 ký tự, khác FEED_TOKEN; không gửi Agent/CI PR |
| ARK104_CI_REPOSITORY | Pages vars | owner/repo đúng ARK102_GITHUB_REPOSITORY |
| ARK104_CI_WORKFLOW_ID | Pages vars | số ID đúng ARK103_CI_WORKFLOW_ID |
| ARK104_CI_WORKFLOW_SHA256 | Pages vars | SHA256 đúng ARK103_CI_WORKFLOW_SHA256 |
| ARK104_CI_REQUIRED_JOBS | Pages vars | comma list đúng ARK103_CI_REQUIRED_JOBS |
| ARK104_CI_REQUIRED_STEPS | Pages vars | comma list đúng ARK103_CI_REQUIRED_STEPS |
| ARK104_RECEIPT_ORIGIN | máy verifier | origin HTTPS của Pages, không path/query |
| ARK104_SMOKE_ORIGIN | máy operator | origin HTTPS staging/production đã được Admin chọn |
| ARK104_CF_ACCOUNT_ID | máy operator | Cloudflare account ID |
| ARK104_CF_PAGES_PROJECT | máy operator | Pages project name |
| ARK104_CF_ROLLBACK_TOKEN | máy operator | token quyền Pages Read/Write phù hợp tài khoản, tuyệt đối không cài ở Agent/runner |
| ARK104_ALLOW_PAGES_ROLLBACK | phiên operator | mặc định 0, 1 khi đã review rollback plan |

Dùng `--env --group operations` hoặc `--env --group rollback-operator`; tạo template bằng `--template TEN_FILE_MOI` (không ghi đè, không sinh secret). Trên Pages chọn Settings > Variables and Secrets đúng môi trường; token receipt là secret. Cùng giá trị policy repo/workflow trên verifier và Pages; `--env --group release` kiểm tra tên cấu hình verifier cũ. `ADMIN_EMAILS` và `ARK101_MONITOR_OWNER` dùng owner Admin đã được xác thực. Không cấu hình các biến rollback ở Pages hoặc VPS runner. Các mẫu bên dưới là danh mục kế thừa.

---

# ARK AI V103 — Biến môi trường và thiết lập trong một installer

Dùng `python FIX_ARK_FULL_V104.py --env --group <core|monitor|platform|audit|data|runner|runner-host|controller|code|github|release>` để kiểm tra tên/định dạng. `--template <file>` tạo mẫu trống mới, không ghi đè. `--file <file>` kiểm tra file local (không in giá trị); không tự source shell. `--env-inventory` quét tên biến/binding literal của checkout, không in giá trị. Danh sách cũ nằm bên dưới; các tên động/provider cần kiểm tra từ mã và dashboard thật. Không ghi đè secret hay tự tạo D1/R2/Vectorize.

| Biến mới | Nơi đặt | Mặc định / công dụng |
|---|---|---|
| ARK103_AUTO_SCAN | Worker [vars] | 0; quét aggregate hằng ngày bằng Cron khi migration 0103 đã áp dụng |
| ARK103_FEED_ENABLED | Pages | 0; bật evidence feed machine-to-machine |
| ARK103_FEED_TOKEN | Pages secret và controller env | token ngẫu nhiên riêng >=32 ký tự; không dùng chung ARK66_SERVICE_SECRET |
| ARK103_FEED_URL | Controller | https://DOMAIN/api/ark-evolution-feed-v103, HTTPS exact path |
| ARK103_ALLOW_AUTO_CYCLE | Controller | 0; 1 cho phép cycle khi có consent |
| ARK103_SOURCE_CONSENT | Controller systemd | 0; 1 nghĩa là Admin cho phép gửi source đã commit đến provider cấu hình |
| ARK103_AUTO_PR | Controller systemd | 0; 1 và ARK102_ALLOW_AUTO_PR=1 cho phép Draft PR khi reviewer low risk |
| ARK103_CI_READ_TOKEN | Trusted CI verification | token GitHub riêng read-only, không bắt buộc nếu GitHub App có quyền read |
| ARK103_CI_WORKFLOW_ID | Trusted verification | workflow numeric ID của GitHub |
| ARK103_CI_WORKFLOW_PATH | Trusted verification | .github/workflows/ark-evolution-v103.yml (ví dụ) |
| ARK103_CI_WORKFLOW_SHA256 | Trusted verification | SHA256 chính xác của workflow đã review/pin; lấy từ committed file |
| ARK103_CI_REQUIRED_JOBS | Trusted verification | verify (tên job thực tế, phân tách dấu phẩy) |
| ARK103_CI_REQUIRED_STEPS | Trusted verification | Verify candidate SHA,Build,Regression tests,Security checks (chỉ khi đã provision và thêm bước Security checks) |

Giữ ARK101_MONITOR_OWNER và ADMIN_EMAILS khớp giữa Worker/Pages. Chỉ bật feed sau khi thiết lập owner/token và kiểm thử 401/403/404. Không cung cấp token cho client browser. Cấu hình `ARK102_CODE_API_URL`, `ARK102_CODE_API_KEY`, `ARK102_CODE_MODEL`, reviewer và GitHub theo tài liệu kế thừa. `--security --rules` cần Gitleaks, OSV-Scanner v2 và Semgrep đã review, rules YAML ngoài candidate checkout; không có tool => blocked. Không copy private key GitHub App sang runner hoặc repo. Cấu hình GitHub App read-only cho verifier (contents/pull_requests/actions read) hoặc token CI riêng. Thao tác tạo draft PR cần token riêng có contents/write, pull_requests/write, checks/read. Controller được cấp quyền tối thiểu riêng. Cập nhật cloud secret bằng dashboard hoặc Wrangler secret put theo mục tiêu đúng; không chạy lệnh với placeholder, không thay secret đã có nếu không được duyệt.

---
## Phụ lục: danh mục biến và binding V102 kế thừa
# ARK AI V102 — Toàn bộ biến, binding và setup

Không có secret mới bắt buộc để dùng DAG local trên D1. Cần migration 0101 + 0102 và auth/gateway hiện tại. Dùng giá trị thật chỉ trên đúng môi trường; không commit, không ghi vào prompt, không gửi token production vào runner. Giữ nguyên secret cũ. Danh mục V102 chỉ bao gồm tên thực sự được code đọc hoặc mẫu CI sử dụng.

## 1. Biến V102

| Biến | Nơi thiết lập | Giá trị / ý nghĩa |
|---|---|---|
| `ARK102_AUTO_DAG` | Cloud Worker | `0` mặc định, `1` bật workflow deterministic hằng ngày qua Cron |
| `ARK101_MONITOR_OWNER` | Cloud Worker | Email Admin thật, reuse V101, phải có trong ADMIN_EMAILS |
| `ARK102_MODEL_HEALTH` | Pages và Worker nếu có dùng gateway | `0` mặc định, `1` bật transport health/circuit sau 0102 |
| `ARK102_RUNNER_URL` | Pages | HTTPS origin runner, không path/port riêng/query |
| `ARK102_RUNNER_TOKEN` | Pages Secret + VPS dedicated | Token riêng >=32 ký tự; setup tạo nếu chưa có, không in |
| `ARK102_RUNNER_PORT` | VPS runner | `8742`, loopback |
| `ARK102_RUNNER_STATE` | VPS runner | `/var/lib/ark-runner`, root state riêng |
| `ARK102_RUNNER_PROFILES` | VPS runner | `/opt/ark-ai/runner/profiles.json` (setup từ file profile thật đã review) |
| `ARK102_CODE_API_URL` | Trusted dev CLI | HTTPS OpenAI-compatible API base, ví dụ URL gateway nội bộ được phép (không gồm /chat/completions) |
| `ARK102_CODE_API_KEY` | Trusted dev CLI Secret | Key đúng gateway; không truyền vào runner |
| `ARK102_CODE_MODEL` | Trusted dev CLI | Model text thực tế của gateway |
| `ARK102_REVIEW_MODEL` | Trusted dev CLI | Tùy chọn model reviewer khác; nếu trống dùng CODE_MODEL |
| `ARK102_ALLOW_AUTO_PR` | Trusted dev CLI | `0` mặc định; `1` + --auto-pr cho phép Draft PR sau syntax/reviewer gate |
| `ARK102_GITHUB_REPOSITORY` | Trusted dev CLI | `owner/repository`, repo được phép |
| `ARK102_GITHUB_BASE_BRANCH` | Trusted dev CLI | Nhánh đích đã bảo vệ, ưu tiên `ark-staging` |
| `ARK102_GITHUB_TOKEN` | Trusted dev CLI Secret | Fine-grained token giới hạn đúng repo, contents write, pull requests write, checks read; hoặc dùng GitHub App |
| `ARK102_GITHUB_APP_ID` | Trusted dev CLI | ID GitHub App nếu dùng App thay token |
| `ARK102_GITHUB_INSTALLATION_ID` | Trusted dev CLI | Installation ID đúng repo |
| `ARK102_GITHUB_PRIVATE_KEY_FILE` | Trusted dev CLI | Đường dẫn file PEM riêng, quyền đọc hạn chế; cần openssl; không copy qua runner |
| `ARK102_REQUIRED_CHECKS` | Trusted dev CLI | Tên check GitHub phân cách dấu phẩy, lấy từ PR thật; không đoán tên check |
| `ARK_STAGING_CF_TOKEN` | GitHub protected environment ark-staging secret | Token deploy CHỈ staging, dùng mẫu workflow staging; không production |
| `ARK_STAGING_CF_ACCOUNT_ID` | GitHub environment var | Cloudflare account ID staging |
| `ARK_STAGING_PAGES_PROJECT` | GitHub environment var | Pages project riêng cho staging, không dùng ark-dark-666-ai |

CLI code agent và GitHub publish là tùy chọn, chưa cần khi chỉ sử dụng D1. Dùng token ngắn hạn GitHub App nếu có; app installation giới hạn repo, không cấp Administration/Workflows/Secrets. App cần quyền contents:write, pull_requests:write, checks:read; chỉ phát hành installation token cho repo cấu hình. Không cấp production cloud token cho Agent. `CLOUDFLARE_API_TOKEN` và `CLOUDFLARE_ACCOUNT_ID` là env được map trong workflow staging, chỉ step deploy. Mẫu CI cần review và pin action SHA trước khi cài.

## 2. Setup an toàn và kiểm tra

- Cloudflare Dashboard Pages > Settings > Variables and Secrets: set flag không nhạy cảm, binding theo mục kế thừa; dùng Secret cho token. Worker vars/secret phải cấu hình riêng. Không ghi đè wrangler thật bằng file example. Giữ preview/staging và production độc lập.
- Sau migration 0102, bật model health nếu muốn. Sau khi cron owner đã đúng và recurring cron chạy, bật ARK102_AUTO_DAG. Tắt flag bằng 0, không cần xóa bảng.
- Khi có runner: cài token giống hai đầu, ví dụ `npx wrangler pages secret put ARK102_RUNNER_TOKEN --project-name YOUR_REAL_PROJECT`, nhập token tại prompt; đặt URL qua dashboard. Không đặt giá trị trong shell history. Runner token khác Audit/Data/Piston.
- Đối với dev CLI: tạo env từ nhóm cần dùng bằng công cụ bên dưới, điền local (không commit). Script chỉ kiểm tra sự hiện diện, không thực thi dotenv và không in giá trị; file template mới có mode 0600 trên Unix. Trên Windows kiểm soát ACL. Sau đó load biến qua secret manager/shell của bạn; `--file` chỉ để kiểm tra, không tự export cho process khác.

```bash
python scripts/ark-env-check-v102.py --group code --template ../ark-code.local.env
python scripts/ark-env-check-v102.py --group code --file ../ark-code.local.env
python scripts/ark-env-check-v102.py --group github
python scripts/ark-env-check-v102.py --group runner
python scripts/ark-env-check-v102.py --group monitor
python scripts/ark-env-inventory-v101.py --root .
```

Groups: core, monitor, audit, data, runner, runner-host, code, github. Thiếu key tùy chọn không phải lỗi. `core` check chỉ kiểm tra nhóm chính, không xác minh OAuth/provider/bindings. Không có script tự tạo credential cloud/GitHub hoặc tự chỉnh remote config, vì cần quyền và giá trị thật của bạn.

## 3. Cấu hình kế thừa V100/V101 (vẫn áp dụng)

Các mục dưới là tài liệu setup kế thừa, giữ tên binding/env thật đã dùng. Các biến tương lai trong V101 đã được thay bằng nhóm V102 ở trên khi thích hợp. Scanner cuối file được cập nhật từ source V102 hiện có. Payload là delta, chưa có toàn bộ repo/dashboard; scanner có thể bỏ sót tên sinh động hoặc môi trường bên ngoài. Chạy inventory trên checkout thật để lấy danh mục đầy đủ hơn, không đưa key vào kết quả.

## 1. Phân loại nơi đặt biến

| Nơi | Nội dung |
|---|---|
| Pages (production/preview tách biệt) | Login/Admin, model gateway, Pages API, service binding, Audit/Data/Piston URLs và token, storage |
| Cloud Worker `ark-cloud-v66` | Cloud workflows, sandbox, model gateway cho Worker, Vectorize, MCP, cron Evolution |
| D1/R2/Vectorize/AI/DO | Bindings trong config/dashboard, **không phải env string** |
| Local development | `.dev.vars`/môi trường shell riêng, không commit, không sao chép production secret vào runner |
| Linux VPS trusted | Root-owned `/etc/ark-ai/evolution.env`, `/etc/ark-ai/data.env` (chỉ khi cài service) |
| Runner/CI riêng | Key riêng scope tối thiểu, staging, không mount secret production vào job code |

### Thiết lập mới bắt buộc

Không có key mới bắt buộc để sử dụng DAG local. Phải có binding `DB` sẵn có và migrations `0101_evolution.sql`, `0102_autonomy.sql`. Login và auth V100 vẫn phải hoạt động. Nếu dùng AI tư vấn, cần gateway Admin hiện có.

## 2. Biến V101 mới — chỉ đặt khi dùng tính năng

| Biến | Nơi | Giá trị mặc định / cách lấy |
|---|---|---|
| `ARK101_AUTO_MONITOR` | Cloud Worker | `0` hoặc không đặt; `1` bật cron sau khi kiểm tra DB và Admin |
| `ARK101_MONITOR_OWNER` | Cloud Worker | Email Admin thực, chữ thường; phải có trong `ADMIN_EMAILS` và không bị khóa |
| `ARK101_AUDIT_URL` | Pages | HTTPS origin của Audit Service qua Tunnel; không path/query/userinfo/port riêng |
| `ARK101_AUDIT_TOKEN` | Pages Secret + VPS | Token ngẫu nhiên >=32 ký tự, giống hệt hai đầu; setup tạo ở `/etc/ark-ai/evolution.env` nếu chưa có |
| `ARK101_AUDIT_REPO` | VPS | `/srv/ark-ai/source`, Git snapshot đã commit, đọc được bởi user `ark-evolution` |
| `ARK101_AUDIT_PORT` | VPS | `8741`, service bind loopback, setup dùng cố định |

Đây là **6 biến mới thực sự được V101 đọc**. Không set `ARK_EVOLUTION_AUTO_DEPLOY_PROD`, `GITHUB_APP_PRIVATE_KEY`, `ARK_EVOLUTION_SERVICE_URL`, `OTEL_EXPORTER_OTLP_ENDPOINT` hay hàng loạt tên đề xuất cũ rồi kỳ vọng code chạy. V102 sử dụng tên ARK102_* ở phần đầu, không sử dụng các tên đề xuất chưa được đọc bởi code. AI tư vấn sử dụng model Admin, giới hạn kỹ thuật nằm trong code, không đưa biến ngân sách User sang Admin.

## 3. Bindings giữ nguyên

| Binding | Nơi dùng | Cách setup / xác minh |
|---|---|---|
| `DB` | Pages + Cloud Worker | D1 hiện có, dùng đúng database UUID môi trường tương ứng; migration 0101 trên đúng DB |
| `ARK66_CLOUD` | Pages | Service Binding đến Cloud Worker hiện có; `ARK66_SERVICE_SECRET` hai đầu phải khớp |
| `AI` | Worker (và nơi code có binding) | Workers AI binding khi dùng embeddings/inference |
| `VECTOR` | Worker | Vectorize index đã có (vd `ark-knowledge-v66`); không tạo duplicate |
| `BROWSER` | Worker | Browser Rendering binding khi tài khoản hỗ trợ |
| `WORK`, `WORK67` | Worker | Workflow classes `ArkWork66`, `ArkAgent67` theo config hiện tại |
| `SANDBOX`, `SANDBOX67` | Worker | Native Sandbox/Containers khi được hỗ trợ và đã kiểm thử image; tắt flag nếu chưa có |
| `COLLAB69` | Worker | Durable Object collaboration; migration hiện có, không tạo class mới tùy tiện |
| `ARK80_FILES` | Pages | R2 bucket file hiện tại |
| `ARK_MEMORY_R2`, `ARK_MEMORY_VECTOR` | Pages/Memory | Optional memory bindings, xem config repo thực |
| `ASSETS` | Worker/Pages runtime | Binding/tài nguyên theo cấu hình thực tế, không nhập thành key |

Đọc `ark66-worker/wrangler.example.toml` để tham khảo, **không ghi đè** `wrangler.toml` thật. Một số tên binding chỉ xuất hiện trong module sử dụng; vị trí và tên resource cụ thể phải đối chiếu dashboard. Không tạo resource mới nếu đã có. Các trạng thái binding trong UI không phải live health.

## 4. Model, tài khoản, auth và dịch vụ V100

| Biến | Loại | Hướng dẫn |
|---|---|---|
| `ADMIN_EMAILS` | Cấu hình server-side | Danh sách email Admin phân tách dấu phẩy; Pages và Worker cần đồng bộ. Không đưa cho browser tùy ý. |
| `GOOGLE_CLIENT_ID` | OAuth public client ID | Theo luồng login V100; kiểm tra Google Cloud OAuth và `admin.html`/config thật. Không tự thay ID hoặc authorized origins. Không nhầm client ID với secret. |
| `REQUIRE_LOGIN` | Cấu hình hiện có | Giữ policy đang dùng; không tắt để né lỗi auth. |
| `ANTHROPIC_API_KEY` | Secret | Gateway/provider hiện có. Dùng đúng loại key cho `API_BASE_URL`. |
| `OPENAI_API_KEY` | Secret | Chỉ nếu model gateway hiện tại cần; không bắt buộc thêm mới. |
| `API_BASE_URL` | Cấu hình | HTTPS gateway API root hiện tại; dùng đúng prefix như `/v1` theo provider. |
| `API_FORMAT` | Cấu hình | `openai` hoặc `anthropic` khi cần override, theo V100. |
| `CLAUDE_MODEL` | Cấu hình | Model ID có thật trong gateway, có capability text. |
| `MODEL_LIST` | Cấu hình | Danh sách model, có thể ghi dạng `anthropic:model-id,openai:model-id,image:model-id`; xem V100 `lib/gen/models.js`. |
| `MODEL_PRIORITY`, `MODEL_EXCLUDE` | Cấu hình | Regex ưu tiên/loại model; không thêm nếu chưa cần. |
| `MODEL_CHAT`, `MODEL_CODE`, `MODEL_IMAGE`, `MODEL_VIDEO`, `MODEL_FILM`, `MODEL_UI`, các `MODEL_<TASK>` | Cấu hình động | Chỉ những task thực tế được `resolveModel`/router hỗ trợ. Dò repo thật, không đoán model. |
| `MODEL_RETRIES`, `FALLBACK_BUDGET_MS` | Cấu hình kỹ thuật | Giữ retry/deadline vừa phải. `FALLBACK_MAX`/`FALLBACK_ATTEMPTS` không nhất thiết là hard cap ở gateway V100; xem implementation. |
| `MAX_TOKENS_CHAT`, `MAX_TOKENS_CODE`, `MAX_TOKENS_IMAGE`, `MAX_TOKENS_VIDEO`, `MAX_TOKENS_SUMMARY`, `MAX_OUTPUT_CAP` | Cấu hình runtime | Giữ đúng giới hạn provider và policy Admin/User hiện tại. |
| `HARNESS`, `HARNESS_OFF`, `PROMPT_CACHE` | Cấu hình model | Các cơ chế harness/cache V100; chỉ thay sau benchmark. |
| `BRAVE_API_KEY`, `TAVILY_API_KEY` | Secret tùy chọn | Tìm kiếm web nếu route đang dùng provider tương ứng. |
| `GITHUB_TOKEN` | Secret tùy chọn | Legacy GitHub integration; scope tối thiểu, không cấp toàn quyền cho Agent. |
| `ARK67_MCP_SERVERS` | Cấu hình Worker | JSON theo `config/mcp-v74.example.json`, allowlist user/toolset/readOnly. |
| `ARK67_MCP_TOKEN_GITHUB`, `ARK67_MCP_TOKEN_<NAME>` | Secret Worker | Tên do MCP config `secret` tham chiếu; không nhập token vào JSON config công khai. |
| `ARK66_SERVICE_SECRET` | Secret Pages + Worker | Giữ secret chung >=32 ký tự đang dùng. Không tạo lại nếu đang hoạt động. |
| `ARK66_BROWSER_ORIGINS` | Cấu hình Worker | Allowlist HTTPS origin thực; không wildcard/bypass SSRF. |
| `ARK66_ENABLE_SANDBOX`, `ARK67_ENABLE_SANDBOX`, `ARK74_SANDBOX_FILES` | Cấu hình Worker | Chỉ bật khi binding/image isolation đã xác minh, giữ off khi chưa có. |
| `OPENAI_REALTIME_API_KEY`, `ARK66_VOICE_MODELS` | Secret + cấu hình | Chỉ dùng khi voice provider live và model ID đúng. |
| `ARK69_RESEND_KEY`, `ARK69_NOTIFY_CHANNELS` | Secret + cấu hình | Notification automation nếu đã cấu hình V69; không bật gửi ngoài tự động khi chưa review. |
| `ARK_CODE_RUNNER_URL`, `ARK_CODE_RUNNER_TOKEN` | Pages config + Secret | **Chưa cần** nếu chưa có runner độc lập. V94 yêu cầu HTTPS origin và authenticated gateway, chỉ GET runtimes/POST execute. |
| `ARK74_DATA_SERVICE_URL`, `ARK74_DATA_SERVICE_TOKEN` | Pages config + Secret, token trên VPS | **Chưa cần** nếu chưa chạy Docling/Polars. URL HTTPS; token khớp `/etc/ark-ai/data.env`. |
| `ARK74_DOCLING_MODELS` | VPS Docker | `/models` trong container; model volume theo compose V74. |
| `LANGFUSE_SECRET_KEY`, `LANGFUSE_PROJECT_ID` | Secret + config | OTLP HTTP integration V74; dùng project được phép. |
| `LANGFUSE_BASE_URL`, `LANGFUSE_ENABLED`, `LANGFUSE_ENVIRONMENT` | Cấu hình | HTTPS endpoint, enable/disable, environment. Không coi configured là live. |
| `APP_TZ` | Cấu hình | Giữ timezone hiện tại, thường `Asia/Ho_Chi_Minh` nếu phù hợp. |

Các biến auth/session/database khác có thể chỉ nằm ở repo gốc (`lib/auth.js`, `lib/admin-session.js` v.v. không nằm trong delta V100). Giữ nguyên cấu hình production, đọc schema và chạy scanner toàn repo trước khi set. Không tự nghĩ ra giá trị hoặc đoán tên secret.

## 5. Cách setup từng môi trường an toàn

### A. Cloudflare Dashboard (khuyến nghị để không đặt key trên command line)

1. Mở đúng account, Pages project `ark-dark-666-ai` (kiểm tra tên thật), Settings > Variables and Secrets / Bindings. Chọn đúng Production hoặc Preview.
2. Giữ nguyên biến hiện tại. Thêm `ARK101_AUDIT_URL` chỉ khi có HTTPS Tunnel thực; `ARK101_AUDIT_TOKEN` chọn Secret. Không bật cron ở Pages.
3. Nếu đã có Docling/Polars, đặt `ARK74_DATA_SERVICE_URL`, `ARK74_DATA_SERVICE_TOKEN` tương ứng. Nếu chưa có server, để trống/chưa đặt.
4. Mở Worker `ark-cloud-v66`, xác minh cùng DB và Admin list. Để `ARK101_AUTO_MONITOR` mặc định off. Khi sẵn sàng, đặt `ARK101_MONITOR_OWNER` và `ARK101_AUTO_MONITOR=1`, cấu hình cron theo tài liệu. Không overwrite schedule cũ.
5. Redeploy preview/Worker theo quy trình đã review; xác minh health và API thực trước production.

### B. CLI (chỉ chạy sau khi xác minh project/account)

Dùng Wrangler đã chốt của dự án. Secret CLI sẽ hỏi giá trị; nhập trực tiếp ở terminal trusted, không đưa key vào tham số/shell history. Ví dụ:

```bash
npx wrangler pages secret put ARK101_AUDIT_TOKEN --project-name ark-dark-666-ai
npx wrangler pages secret put ARK74_DATA_SERVICE_TOKEN --project-name ark-dark-666-ai
# Chỉ khi setup lại secret chung thực sự cần, không xoay mặc định:
# npx wrangler pages secret put ARK66_SERVICE_SECRET --project-name ark-dark-666-ai
# cd ark66-worker; npx wrangler secret put ARK66_SERVICE_SECRET --config wrangler.toml
```

Chỉ chạy hai lệnh token VPS khi đã có service tương ứng; không chạy bằng giá trị rỗng. Biến không phải secret có thể đặt qua dashboard hoặc `[vars]` của đúng config. Tham khảo https://developers.cloudflare.com/workers/configuration/secrets/ và https://developers.cloudflare.com/pages/functions/bindings/; tên CLI/option phụ thuộc phiên bản Wrangler, xem `--help`. Kiểm tra môi trường preview riêng (không copy bừa token production). Không tạo config file mới để thay config đang dùng.

### C. Local dev

Dùng `.dev.vars` đã được `.gitignore` giữ hoặc môi trường development riêng. Không copy secret production vào repo chạy test. Ví dụ **chỉ minh họa biến mới, không phải file cần ghi đè**:

```dotenv
ARK101_AUTO_MONITOR=0
# ARK101_MONITOR_OWNER=your-admin-email
# ARK101_AUDIT_URL=https://your-real-audit-hostname
# ARK101_AUDIT_TOKEN=<only-if-server-configured>
```

Tùy runtime Pages/Worker, config local có thể nằm ở thư mục khác. Kiểm tra lệnh `wrangler pages dev`/`wrangler dev` và config hiện tại trước khi tạo file. V101 không tạo `.env` hay `.dev.vars`.

### D. VPS

`SETUP_ARK_SERVER.sh` tạo file token mode 0600 nếu chưa tồn tại, không echo secret. Lấy token từ secret manager hoặc root-owned file trong phiên SSH trusted và nhập vào Pages Secret tương ứng. Không gửi qua chat/email. Không sử dụng giá trị mẫu. `ARK101_AUDIT_PORT` và `ARK101_AUDIT_REPO` trong systemd config chỉ đổi thủ công khi có kế hoạch. Nếu set `--with-data`, token Data độc lập với Audit. Không cấp token cả hai dịch vụ cho runner không tin cậy.

## 6. Kiểm tra đầy đủ biến trên repository thực

Scanner chỉ xuất **tên** và đường dẫn tham chiếu, không giá trị. Bỏ qua `.env`, `.dev.vars`, generated/lockfile/tests và file >2 MB. Có thể tìm ra tên biến UI hoặc biến nội bộ trùng pattern; review từng tên trước khi cấu hình. Không mở secret trong output.

```bash
python scripts/ark-env-inventory-v101.py --root .
# Nếu muốn lưu danh mục mới (chỉ tên, không giá trị):
python scripts/ark-env-inventory-v101.py --root . > ARK_ENV_INVENTORY_LOCAL.txt
```

Đối chiếu thêm biến truy cập động `env[name]`, tên trong DB settings, config JSON, `[vars]`, dashboard Secrets, binding và các module nằm ngoài payload. `wrangler secret list` chỉ dùng để đối chiếu tên theo đúng project/account; không đọc/in giá trị. Có thể dùng dashboard để tránh nhầm CLI. Không cung cấp output có key cho AI.


## 4. Inventory literal cập nhật từ payload V102

Danh sách tên và file tham chiếu; không có giá trị biến. Một số tên là env shell hoặc binding, không phải tất cả là secret cần nhập.

```text
ACTIVITY_LOG_PROVIDER_CALLS	functions/api/generate.js
ADMIN_AI_REQUEST_ACTION	functions/api/admin/activity-v3.js
ADMIN_EMAILS	ark66-worker/core.js, lib/autonomy-v102.js, lib/evolution-v101.js
ADMIN_OPERATION_ACTION	functions/api/admin/activity-v3.js
AGENT	functions/api/generate.js, lib/gen/agent.js
AGENT_CHAIN	lib/gen/agent-tools.js
AGENT_DELEGATES	lib/gen/agent-tools.js
AGENT_DEPTH	lib/agent-profile-v91.js, lib/gen/agent.js
AGENT_ID	functions/api/generate.js, lib/gen/agent-tools.js, lib/gen/agent.js, lib/gen/auto-task-skills-v61.js
AGENT_MAX_STEPS	functions/api/generate.js, lib/gen/agent.js
AGENT_PARAMS	lib/gen/agent.js, lib/gen/client.js
AGENT_PERSONA	functions/api/generate.js, lib/agent-runtime-v91.js, lib/gen/context.js
AGENT_SKILLS	lib/gen/agent-tools.js, lib/gen/auto-task-skills-v61.js
AGENT_TOOLS	lib/gen/agent-tools.js, lib/gen/agent.js
AI	ark66-worker/integrations74.js, ark66-worker/knowledge.js, ark66-worker/plus69.js, ark66-worker/worker.js, ark66-worker/wrangler.example.toml, functions/api/ark-memory.js, lib/evolution-v101.js, lib/gen/ark-memory.js
ANTHROPIC_API_KEY	ark66-worker/integrations74.js, ark66-worker/worker.js, functions/api/generate.js, lib/gen/agent.js, lib/gen/client.js, lib/gen/image.js, lib/gen/models.js, lib/gen/video.js, lib/integrations74.js, scripts/ark-provider-smoke-v97.mjs
ANTI	functions/api/admin/ai-assist.js
API_BASE_URL	lib/gen/models.js, scripts/ark-provider-smoke-v97.mjs
API_FORMAT	lib/gen/models.js, scripts/ark-provider-smoke-v97.mjs
APP_TZ	lib/gen/context.js
ARK101_AUDIT_PORT	services/ark-evolution/server.py
ARK101_AUDIT_REPO	services/ark-evolution/server.py
ARK101_AUDIT_TOKEN	lib/evolution-audit-bridge-v101.js, lib/evolution-v101.js, services/ark-evolution/server.py
ARK101_AUDIT_URL	lib/evolution-audit-bridge-v101.js, lib/evolution-v101.js
ARK101_AUTO_MONITOR	lib/evolution-v101.js
ARK101_MONITOR_OWNER	lib/autonomy-v102.js, lib/evolution-v101.js
ARK102_ALLOW_AUTO_PR	scripts/ark-autonomy-code-v102.py
ARK102_AUTO_DAG	functions/api/admin/autonomy-v102.js, lib/autonomy-v102.js
ARK102_CODE_API_KEY	scripts/ark-autonomy-code-v102.py
ARK102_CODE_API_URL	scripts/ark-autonomy-code-v102.py
ARK102_CODE_MODEL	scripts/ark-autonomy-code-v102.py
ARK102_GITHUB_APP_ID	scripts/ark-autonomy-code-v102.py
ARK102_GITHUB_BASE_BRANCH	scripts/ark-autonomy-code-v102.py
ARK102_GITHUB_INSTALLATION_ID	scripts/ark-autonomy-code-v102.py
ARK102_GITHUB_PRIVATE_KEY_FILE	scripts/ark-autonomy-code-v102.py
ARK102_GITHUB_REPOSITORY	scripts/ark-autonomy-code-v102.py
ARK102_GITHUB_TOKEN	scripts/ark-autonomy-code-v102.py
ARK102_REQUIRED_CHECKS	scripts/ark-autonomy-code-v102.py
ARK102_REVIEW_MODEL	scripts/ark-autonomy-code-v102.py
ARK102_RUNNER_PORT	services/ark-runner/runner.py
ARK102_RUNNER_PROFILES	services/ark-runner/runner.py
ARK102_RUNNER_STATE	services/ark-runner/runner.py
ARK102_RUNNER_TOKEN	functions/api/admin/autonomy-v102.js, lib/runner-bridge-v102.js, services/ark-runner/runner.py
ARK102_RUNNER_URL	functions/api/admin/autonomy-v102.js, lib/runner-bridge-v102.js
ARK66_BROWSER_ORIGINS	ark66-worker/integrations74.js, ark66-worker/worker.js, ark66-worker/wrangler.example.toml
ARK66_CLOUD	functions/api/ark-cloud-v66.js, functions/api/ark-collab-v69.js, lib/evolution-v101.js, lib/integrations74.js
ARK66_ENABLE_SANDBOX	ark66-worker/worker.js, ark66-worker/wrangler.example.toml
ARK66_SERVICE_SECRET	ark66-worker/worker.js, functions/api/ark-cloud-v66.js, functions/api/ark-collab-v69.js, lib/integrations74.js
ARK66_VOICE_MODELS	ark66-worker/worker.js, ark66-worker/wrangler.example.toml
ARK67_ENABLE_SANDBOX	ark66-worker/integrations74.js, ark66-worker/sandbox67.js, ark66-worker/wrangler.example.toml
ARK67_MCP_SERVERS	ark66-worker/mcp67.js
ARK69_NOTIFY_CHANNELS	ark66-worker/plus69.js
ARK69_PYTHON_PACKAGES	ark66-worker/plus69.js, ark66-worker/sandbox67.js
ARK69_RESEND_KEY	ark66-worker/plus69.js
ARK74_DATA_SERVICE_TOKEN	lib/ark-data-service-v74.js, lib/evolution-v101.js, lib/integrations74.js, services/ark-data/app.py, services/ark-data/compose.yaml
ARK74_DATA_SERVICE_URL	lib/ark-data-service-v74.js, lib/evolution-v101.js, lib/integrations74.js
ARK74_DOCLING_MODELS	services/ark-data/app.py, services/ark-data/worker.py
ARK74_SANDBOX_FILES	ark66-worker/sandbox67.js
ARK80_FILES	functions/api/ark-user-v80.js
ARK_AUTO_RESEARCH	lib/gen/chat.js
ARK_AUTO_SKILLS	lib/gen/auto-task-skills-v61.js
ARK_CHROMIUM	scripts/chat_artifacts_regression.py, scripts/chat_scroll_regression.py
ARK_CODE_RUNNER_TOKEN	functions/api/admin/notebook-run.js
ARK_CODE_RUNNER_URL	functions/api/admin/notebook-run.js
ARK_MEMORY_R2	lib/gen/ark-memory.js
ARK_MEMORY_VECTOR	functions/api/ark-memory.js, lib/gen/ark-memory.js
ARK_SKILL_LOG	lib/gen/auto-task-skills-v61.js
ARK_SKILL_MAX_CHARS	lib/gen/auto-task-skills-v61.js
ARK_SKILL_METRICS	functions/api/generate.js
ARK_TEST_TOOL_HOSTS	functions/api/admin/ai-assist.js
ASSETS	lib/workspace-page-v77.js
BRAVE_API_KEY	lib/gen/agent.js
BROWSER	ark66-worker/integrations74.js, ark66-worker/worker.js, ark66-worker/wrangler.example.toml
CLAUDE_MODEL	functions/api/admin/self-review.js, lib/gen/agent.js, lib/gen/chat.js, lib/gen/client.js, lib/gen/image.js, lib/gen/models.js, lib/gen/team.js, lib/gen/video.js, scripts/ark-provider-smoke-v97.mjs
COLLAB69	ark66-worker/integrations74.js, ark66-worker/worker.js
DB	ark66-worker/ai.js, ark66-worker/collab69.js, ark66-worker/core.js, ark66-worker/integrations74.js, ark66-worker/knowledge-v102.js, ark66-worker/knowledge.js, ark66-worker/plus69.js, ark66-worker/worker.js, ark66-worker/wrangler.example.toml, functions/api/admin/activity-v3.js, functions/api/admin/ark-skill-market-v63.js, functions/api/admin/evolution-v86.js, functions/api/admin/performance-v97.js, functions/api/admin/session.js, functions/api/admin/settings.js, functions/api/admin/user-policy-v88.js, functions/api/ark-collab-v69.js, functions/api/ark-memory.js, functions/api/ark-user-v80.js, functions/api/ark-workspace-v65.js, functions/api/generate.js, functions/api/settings.js, lib/collab-session-v74.js, lib/evolution-v101.js, lib/gen/agent-tools.js, lib/gen/agents.js, lib/gen/ark-memory.js, lib/gen/auto-task-skills-v61.js, lib/gen/chat.js, lib/gen/skill-stage-v93.js, lib/integrations74.js, lib/user-policy-v88.js, lib/user-tools-v80.js
FALLBACK_ATTEMPTS	functions/api/admin/self-review.js
FALLBACK_AVOID	lib/gen/client.js
FALLBACK_BUDGET_MS	lib/gen/agent.js, lib/gen/client.js
FONT	js/film.js
GH_SUBREQ	functions/api/admin/github-skill.js
GITHUB_TOKEN	functions/api/admin/github-skill.js, lib/gen/agent-tools.js
HARNESS	lib/gen/models.js
HARNESS_OFF	lib/gen/models.js
IMAGE_MODELS	lib/gen/models.js
LANGFUSE_BASE_URL	lib/observability74.js
LANGFUSE_ENABLED	lib/observability74.js
LANGFUSE_ENVIRONMENT	lib/observability74.js
LANGFUSE_PROJECT_ID	lib/observability74.js
LANGFUSE_SECRET_KEY	lib/observability74.js
LEGACY_ADMIN_EVENT	functions/api/admin/activity-v3.js
LEGACY_USER_EVENT	functions/api/admin/activity-v3.js
LOG_DISABLE	ark66-worker/ai.js, functions/api/generate.js
MAX_OUTPUT_CAP	functions/api/generate.js, lib/gen/agent.js, lib/gen/client.js
MAX_TOKENS_CHAT	ark66-worker/ai.js, lib/gen/chat.js
MAX_TOKENS_CODE	functions/api/admin/ark-studio.js
MAX_TOKENS_IMAGE	lib/gen/image.js
MAX_TOKENS_SUMMARY	lib/gen/chat.js
MAX_TOKENS_VIDEO	functions/api/generate.js
MODEL_EXCLUDE	lib/gen/models.js
MODEL_FORMAT	lib/gen/agent.js, lib/gen/client.js, lib/gen/team.js, lib/gen/video.js, scripts/ark-provider-smoke-v97.mjs
MODEL_KIND	functions/api/generate.js, lib/gen/image.js
MODEL_LIST	lib/gen/models.js
MODEL_PRIORITY	lib/gen/models.js
MODEL_REQUEST_ACTION	functions/api/admin/activity-v3.js
MODEL_RETRIES	lib/gen/agent.js, lib/gen/client.js
MODEL_REVIEW	functions/api/generate.js
MODEL_ROUTE	functions/api/generate.js
NO_FALLBACK	lib/gen/client.js, lib/gen/image.js, lib/gen/video.js
OLD_BACKGROUND_REQUEST	functions/api/admin/activity-v3.js
OPENAI_API_KEY	lib/gen/models.js
OPENAI_REALTIME_API_KEY	ark66-worker/worker.js
PROMPT_CACHE	lib/gen/agent.js, lib/gen/client.js
PY_URL	ark-notebook-sandbox-v2.html
REQUIRE_LOGIN	functions/api/generate.js, functions/api/settings.js
REVIEW_BUDGET_MS	functions/api/admin/self-review.js
REVIEW_FALLBACK_TRIES	functions/api/admin/self-review.js
ROW_HEIGHT	js/ark-virtual-table-v74.js
SANDBOX	ark66-worker/worker.js
SANDBOX67	ark66-worker/integrations74.js, ark66-worker/sandbox67.js
SITE_TYPES_HINT	lib/gen/site.js
TABLE	lib/evolution-v101.js
TASK_EXEC_RULES	lib/gen/context.js
TAVILY_API_KEY	lib/gen/agent.js
USAGE_DEBUG	functions/api/generate.js
VECTOR	ark66-worker/integrations74.js, ark66-worker/knowledge-v102.js, ark66-worker/knowledge.js, ark66-worker/plus69.js, ark66-worker/worker.js, ark66-worker/wrangler.example.toml, lib/evolution-v101.js
VIDEO_MODELS	lib/gen/models.js
WEB_READ_CHARS	lib/gen/agent.js
WORK	ark66-worker/worker.js, ark66-worker/wrangler.example.toml
WORK67	ark66-worker/integrations74.js, ark66-worker/wrangler.example.toml

```

# V105 — biến bổ sung (cấu hình trên đúng máy/dịch vụ; không commit secret)

Dùng `python FIX_ARK_FULL_V105.py --env --group upgrade --template upgrade.env` để tạo file mẫu mới; lệnh không ghi đè. `--env --group upgrade --file upgrade.env` chỉ xác minh hiện diện/định dạng, không nạp biến vào tiến trình. Shell/OS secret manager hoặc EnvironmentFile systemd mới cung cấp biến cho host. `--env-inventory` quét tên thực trong repo. Các biến V104 trở xuống vẫn giữ nguyên. Tạo token riêng, ít quyền nhất, không đưa token release vào host Agent.

| Nơi cấu hình | Biến | Ý nghĩa |
|---|---|---|
| Controller | ARK102_GITHUB_REPOSITORY, ARK102_GITHUB_BASE_BRANCH | owner/repo và base đã bảo vệ |
| Controller | ARK105_SOURCE_READ_TOKEN | Token chỉ đọc source, hoặc dùng GitHub App đã cấu hình ARK102_GITHUB_APP_ID, ARK102_GITHUB_INSTALLATION_ID, ARK102_GITHUB_PRIVATE_KEY_FILE |
| Controller | ARK102_GITHUB_TOKEN | Token cho Draft PR trên repo/branch được phép; hoặc GitHub App, không có quyền merge/bypass |
| Controller | ARK103_CI_READ_TOKEN | Token đọc CI, Actions, Pull Requests, contents; hoặc GitHub App |
| Controller | ARK102_CODE_API_URL, ARK102_CODE_API_KEY, ARK102_CODE_MODEL, ARK102_REVIEW_MODEL | Provider được duyệt và 2 model riêng |
| Controller | ARK105_SOURCE_CONSENT | 1 để đồng ý gửi source giới hạn tới provider; mặc định tắt |
| Controller | ARK105_ALLOW_DRAFT, ARK105_AUTO_DRAFT | Mặc định 0; quyền Draft PR và opt-in tự tạo draft, không merge |
| Controller | ARK103_CI_WORKFLOW_ID, ARK103_CI_WORKFLOW_PATH, ARK103_CI_WORKFLOW_SHA256, ARK103_CI_REQUIRED_JOBS, ARK103_CI_REQUIRED_STEPS | Pin workflow độc lập đã review, dùng đúng path và tên job/step |
| Controller | ARK105_STAGING_BRANCH, ARK105_STAGING_WORKFLOW_ID, ARK105_STAGING_WORKFLOW_PATH, ARK105_STAGING_WORKFLOW_SHA256, ARK105_STAGING_JOB | Pin staging workflow, ví dụ branch ark-staging và job staging |
| Controller | ARK105_MONITOR_ENABLED, ARK105_MONITOR_TASKS | Tự đề xuất repair từ feed được phép, mặc định tắt |
| Controller | ARK103_FEED_URL, ARK103_FEED_TOKEN | Feed evidence đã xác thực |
| Controller | ARK105_SEND_CI_RECEIPT, ARK104_RECEIPT_ORIGIN, ARK104_CI_RECEIPT_TOKEN | Tuỳ chọn gửi CI receipt kế thừa |
| Controller | ARK105_STATUS_ORIGIN, ARK105_STATUS_TOKEN | HTTPS origin Pages và token status riêng |
| Pages | ARK105_STATUS_ENABLED, ARK105_STATUS_TOKEN | Bật API nhận tiến trình, token trùng host, khác feed/receipt |
| Pages | ADMIN_EMAILS, ARK101_MONITOR_OWNER | Owner Admin đúng quyền |
| Disposable CI | ARK105_CREDENTIAL_FREE_CI | 1 sau khi xác minh runner không có credential; không dùng trên production |
| CI | ARK105_SECURITY_RULES | Path rules đã review bên ngoài candidate |
| Trusted dependency host | ARK105_ALLOW_DEPENDENCY_RESEARCH | 1 để cho phép truy vấn registry và lockfile-only |
| Audit operator | ARK101_AUDIT_TOKEN, ARK105_ALLOW_AUDIT_HEAL | Token probe riêng, 1 cho restart có giới hạn |
| Staging | ARK105_ALLOW_LIVE_SMOKE, ARK105_STAGING_ORIGIN, ARK105_PRODUCTION_ORIGIN | Opt-in và origin tách biệt |
| GitHub staging environment | ARK_STAGING_CF_TOKEN, ARK_STAGING_CF_ACCOUNT_ID, ARK_STAGING_PAGES_PROJECT | Chỉ tài nguyên staging; token không có quyền production |
| Release operator | ARK105_CF_ACCOUNT_ID, ARK105_CF_WORKER, ARK105_CF_WORKER_TOKEN | Account, Worker, token version/deployment riêng |
| Release operator | ARK104_CF_ACCOUNT_ID, ARK104_CF_PAGES_PROJECT, ARK104_CF_ROLLBACK_TOKEN, ARK104_ALLOW_PAGES_ROLLBACK | Pages rollback kế thừa; phải cùng account đã xác nhận |
| Data recovery operator | ARK105_CF_D1_ID, ARK105_CF_D1_TOKEN | D1 ID và token riêng, không đưa vào Controller |
| Release operator | ARK105_ALLOW_RELEASE, ARK105_ALLOW_D1_RESTORE | Default tắt, chỉ bật cho thao tác được duyệt; D1 có nguy cơ mất dữ liệu |

Đọc `--docs manual` cho workflow chính. Pin SHA-256 của **nội dung file workflow được duyệt** và kiểm tra ID/job/step tương ứng qua GitHub API; sửa workflow cần review và cập nhật pin. Không tạo token/binding giả để báo đủ cấu hình. Không in giá trị secret trong log. Các group mới `upgrade`, `upgrade-monitor`, `upgrade-release`, `upgrade-staging`, `upgrade-quality` chỉ kiểm tra hiện diện, không xác minh phạm vi quyền.
