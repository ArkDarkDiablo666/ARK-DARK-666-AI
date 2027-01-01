# V104 — setup bổ sung và tiêu chuẩn nghiệm thu

Vẫn chỉ dùng installer với `--setup-server --role trusted|runner|controller`; không cần tải file SH. Các service V103 không thay đổi. Đặt verifier CI trên máy tin cậy riêng với quyền đọc GitHub và token receipt, không đặt ở runner thực thi code. Có thể chạy `--ops ci-record` từ máy phát triển trước khi thuê VPS. Không lưu token rollback production trong server/Agent; chỉ máy operator. Khi có server chạy kiểm tra thật gVisor, image digest, network isolation, CPU/RAM/disk/timeout/cancel, kiểm tra Docling/Polars, runtime, API/Tunnel, permissions, GitHub staging, release gate. Không kích hoạt tự động nếu chưa có bằng chứng. Migration 0104 và API receipt cần Pages mới.

Hạng mục chưa hoàn thành/ngoài payload: live preview tương tác full-stack công khai cần thiết kế origin và sandbox riêng; fine-tuning GPU là tùy chọn; runtime image và toàn bộ media/provider thật cần kiểm thử; rollback Worker/D1 phải theo version/schema và operator phê duyệt. Không dùng bản ghi health hoặc fixture như nghiệm thu production. Kiểm thử mọi tab User, Admin và toast trên repository thật trước phát hành.

---

# ARK AI V103 — Setup server trong cùng installer (khi đã thuê)

Chỉ cần chính `FIX_ARK_FULL_V104.py` trên Linux. Nó giải nén các tệp setup/service đã kiểm tra SHA vào thư mục tạm, gọi setup và xóa thư mục tạm; không cần tải SH/MD khác. Có 3 role: trusted (audit/read-only + data tùy chọn), runner (VM riêng, không giữ credentials), controller (máy tin cậy, chạy ứng viên định kỳ). Cài OS, Docker/runsc, Node/Python, image digest và Cloudflare/GitHub thật theo các mục kế thừa. Không tự cài Docker/gVisor hoặc tải image không được review. Cần xác minh các yêu cầu OS, cấu hình và thông số isolation; chưa chạy trên VPS thật.

```bash
python3 FIX_ARK_FULL_V104.py --setup-server --role trusted --repo /srv/ark-ai/source --check
sudo python3 FIX_ARK_FULL_V104.py --setup-server --role trusted --repo /srv/ark-ai/source
# Optional: add --with-data after Docker Compose has been reviewed.
python3 FIX_ARK_FULL_V104.py --setup-server --role runner --profiles /srv/ark-ai/runner-profiles.json --dedicated-runner --check
sudo python3 FIX_ARK_FULL_V104.py --setup-server --role runner --profiles /srv/ark-ai/runner-profiles.json --dedicated-runner
sudo python3 FIX_ARK_FULL_V104.py --setup-server --role controller --repo /srv/ark-ai/source --env-file /etc/ark-ai/controller.env --check
sudo python3 FIX_ARK_FULL_V104.py --setup-server --role controller --repo /srv/ark-ai/source --env-file /etc/ark-ai/controller.env
```

Không truyền --root cho mode setup-server; payload cung cấp release tools tin cậy. Chỉ cấp `--repo` tới read-only Git snapshot đã commit, sạch, không chứa secrets, trong `/srv`. Trên controller, tạo user `ark-controller` theo installer; cấp quyền đọc snapshot riêng bằng OS ACL/group theo chính sách của bạn, không chmod toàn bộ repo mở công khai. Nếu snapshot không đọc được, setup dừng; tạo quyền đúng rồi chạy lại. Env root-owned mode 0600 trong /etc/ark-ai, dùng template `--env --group controller --template <new-file>` rồi điền local; không source file, không dán token vào chat. Node runtime đã cài cho syntax gate. Nếu App private key cần cho tùy chọn PR, giữ file trong thư mục root-owned chỉ controller có quyền đọc; không lưu trong repo hoặc runner. 

Controller cài systemd unit và timer nhưng **KHÔNG tự bật**. Kiểm tra env/consent/source scope, token và API; nếu đồng ý tự chạy mỗi ngày: `sudo systemctl enable --now ark-controller.timer`. Dừng bằng `sudo systemctl disable --now ark-controller.timer`. Xem `sudo journalctl -u ark-controller.service --no-pager -n 80`. State `/var/lib/ark-controller` private, có candidate/report và SQLite dedupe. Không sửa state để chạy lại vô hạn; xem lỗi và xử lý thủ công. Controller không fetch source mới tự động; cập nhật read-only snapshot bằng release đã phê duyệt. Runner phải VM riêng; không cài audit/controller/data có credentials trên runner. 

Runtime full-stack test: V103 có `services/ark-runner/ci/test-project.sh` để copy vào approved runtime image tại `/opt/ark-ci/test-project.sh` và chmod executable. Profile `fullstack-test` V102 có sẵn. Image cần Node/npm + Python và dependencies offline; nhận tối đa file/size/time của runner, npm ci offline + npm test, optional build và unittest. Không hỗ trợ live public preview; không mở port hoặc network từ container. Runner profiles digest do operator cung cấp; không coi placeholder là runtime hoạt động.

## Checklist trước khi bật server và production

1. OS/firewall, HTTPS/Tunnel, account access; role riêng và credential tối thiểu. Audit/Data/Runner loopback. Controller chỉ outbound tới feed/provider/GitHub được phép. 
2. Cấu hình D1 0101–0103 staging, R2/Vectorize/binding hiện có; chạy API smoke thật; không tự thay database/secret.
3. Xác minh Docker/runsc: no host mounts, no network, caps, resource limits, cleanup và timeout/cancel. Kiểm tra từng image digest, offline project profile; không public preview. 
4. GitHub App, protected branch, independent CI runner không có production secrets, pin actions, workflow hash, security scanner binaries + reviewed rules. Đặt Security checks là required sau provision. Verify exact head, staging separate project/DB; kiểm thử provider và rollback thật trước production. Scanner wrapper dùng Gitleaks/OSV-Scanner v2/Semgrep; tham khảo https://github.com/gitleaks/gitleaks, https://google.github.io/osv-scanner/usage/scan-source, https://docs.semgrep.dev/customize-semgrep-ce. Không tự chạy remediation/fix.
5. Định kỳ kiểm tra health, log, incident queue; benchmark, chi phí và candidate. Không bật source consent/auto PR cho repository hoặc provider chưa được phép.
6. Mở rộng chưa triển khai: public full-stack preview, GPU/media local inference, toàn bộ runtime image, fine-tuning, Graph RAG/semantic code search, release attestation và tự rollback production. Cần thiết kế, nghiệm thu và xác minh trước khi bật; không có service giả hoặc trạng thái READY giả.

---
## Phụ lục: setup hạ tầng chi tiết kế thừa V102 (dùng mode V103 thay cho file SH riêng)
# ARK AI V102 — Công việc cần thực hiện khi có server

Không cần VPS để chạy các module D1/Agent/Skill/RAG mới hoặc tạo candidate Git trên máy dev. V102 có mã gateway runner thực tế, setup service, profile mẫu, GitHub CLI và CI/CD staging mẫu. Chưa cài gVisor/Docker/ảnh runtime trên VPS hoặc kiểm thử container thật. Không coi hạng mục chỉ có mẫu là đã triển khai production.

## 1. Chia vai trò và chọn máy

- Trusted service VPS: 4–8 vCPU / 8–16 GB RAM, Linux systemd, Audit read-only, Docling/Polars, có thể điều phối jobs tin cậy.
- Dedicated runner VPS/VM: 8 vCPU / 16 GB RAM, NVMe 160 GB tham khảo; không chứa source production, DB, private keys, Cloudflare credentials, GitHub App key hoặc mạng nội bộ nhạy cảm. Docker group của gateway có quyền rất mạnh trên host; do đó phải là máy riêng, không chạy cùng trusted service. Chỉ code trong container runsc, không mount Docker socket.
- GPU/media/model self-host: tùy nhu cầu và VRAM, chưa bắt buộc. Không thuê GPU chỉ để chạy AI provider API.

Một VPS thì ưu tiên trusted service, không tự bật runner trên cùng host. Test tải thực tế trước tăng tài nguyên.

## 2. Chuẩn bị repository và setup trusted services

Dùng checkout trusted đã áp V102 trên `/srv/ark-ai/release-tools`, snapshot Git read-only tại `/srv/ark-ai/source`. Tạo clone với deploy key read-only và không copy credential vào service. `SETUP_ARK_SERVER_V102.sh` wrapper tái sử dụng setup V101.

```bash
bash SETUP_ARK_SERVER_V102.sh --role trusted --check --root /srv/ark-ai/release-tools --repo /srv/ark-ai/source
sudo bash SETUP_ARK_SERVER_V102.sh --role trusted --root /srv/ark-ai/release-tools --repo /srv/ark-ai/source
# Tùy chọn Docling/Polars, đã cài Docker Compose trên TRUSTED host chỉ cho trusted data service:
# sudo bash SETUP_ARK_SERVER_V102.sh --role trusted --root /srv/ark-ai/release-tools --repo /srv/ark-ai/source --with-data
```

Audit loopback 8741, data loopback 8740. Thiết lập token riêng, không in key. Giữ config hiện hữu. Xem chi tiết trusted host V101 ở phụ lục cuối.

## 3. Dedicated runner — chuẩn bị và cài đặt

1. Ubuntu/Debian systemd, SSH key, firewall, cập nhật OS, Docker Engine từ nguồn chính thức. Cài gVisor/runsc theo https://gvisor.dev/docs/user_guide/install/ và cấu hình Docker runtime theo https://gvisor.dev/docs/user_guide/quick_start/docker/ ; chọn release đã review, xác minh checksum/signature. Setup V102 kiểm tra Docker/runsc và image, không tự tải và chạy installer từ Internet hoặc sửa daemon config không có xác nhận.
2. Tạo checkout **trusted release-tools** trên runner (chỉ mã service và test, không production secrets). Có thể chuyển các file cần thiết từ checkout đã áp V102, không cần GitHub key trên runner.
3. Sao chép `config/ark-runner-profiles-v102.example.json` thành file profile root-owned; chỉ giữ runtime cần dùng. Thay tất cả placeholder bằng image digest thật đã audit (không latest tag). Pull/build image trên máy runner lúc provision, từ nguồn tin cậy. Lấy digest từ `docker image inspect`/registry và xác minh, không tự chế digest. Profile là command cố định, chỉ Admin hệ thống quản lý, không nhận từ browser. Có mẫu Python, Node, Rust, Go, C++, Java, fullstack-test. Thêm C#, PHP, Ruby, Kotlin, Swift, Bash, PowerShell, Dart, SQL, R, Julia, v.v. bằng profile riêng đã cài compiler và smoke; chưa cung cấp image đầy đủ mọi ngôn ngữ. Với fullstack-test, build CI image trusted có dependencies offline và `/opt/ark-ci/test-project.sh` cố định, chạy build/test frontend/backend trong container không mở port. Không cài package từ mạng trong job.
4. Kiểm tra và chạy:

```bash
bash SETUP_ARK_SERVER_V102.sh --role runner --root /srv/ark-ai/release-tools --profiles /srv/ark-ai/runner-profiles.json --dedicated-runner --check
sudo bash SETUP_ARK_SERVER_V102.sh --role runner --root /srv/ark-ai/release-tools --profiles /srv/ark-ai/runner-profiles.json --dedicated-runner
sudo systemctl status ark-runner.service
sudo journalctl -u ark-runner.service -n 80 --no-pager
sudo ss -lntp | grep 8742
```

Service bind 127.0.0.1:8742, token trong `/etc/ark-ai/runner.env` mode 0600; root-owned code/profile. `--check` không ghi file, chỉ kiểm tra runtime/image tồn tại. Setup không overwrites token cũ, profile khác phải review thủ công. Runner job tạo container `--runtime runsc`, network none, read-only rootfs, uid 65534, caps drop, no-new-privileges, CPU 1.5, RAM theo profile, PID 128, bounded tmpfs, no published port; source input read-only, work tmpfs, log giới hạn 24KiB, 2 job đồng thời, timeout 1–300s. Job SQLite lưu 7 ngày theo lần submit, cancel/cleanup, restart đánh dấu interrupted. Không coi các cờ này tự động chứng minh cách ly; nếu cleanup_failed cần kiểm tra Docker host ngay. Docker runtime thực tế, cgroup, no-network, mount/privilege, host disk exhaustion, container cleanup phải qua kiểm thử riêng.
5. Tạo Cloudflare Tunnel HTTPS runner riêng, origin http://127.0.0.1:8742. Không mở public port, không expose Docker/Piston admin API. Token bearer riêng và WAF/rate limit; nếu sử dụng Access service token, bridge chưa hỗ trợ Access headers, cần bổ sung trước khi bật policy đó. Đặt `ARK102_RUNNER_URL` và Secret `ARK102_RUNNER_TOKEN` trên Pages. Health chỉ báo runtime/image hiện diện. Chạy smoke từng profile, cả test thành công, failure, timeout, cancel, deny network, memory/PID/CPU cap, restart cleanup, cross-owner auth. Dùng V102 card và kiểm tra output thật. Không đưa credential production vào container.

## 4. GitHub, CI, staging và tự nâng cấp sau khi có server

Có thể cấu hình GitHub ngay trên máy dev, không cần VPS. Trusted host có thể chạy CLI định kỳ sau khi đã có GitHub App, checkout trusted và report V102 phù hợp; chưa có service đồng bộ tự động report từ D1 xuống host. Dùng `cycle` với --send-source; chỉ bật --auto-pr nếu có chính sách an toàn. Không để runner chứa token ghi GitHub. `publish` tạo Draft PR; `check-pr` xác minh check-runs exact SHA, không merge. Mẫu CI và staging nằm trong config; review/pin action SHA, tạo workflow trên branch được bảo vệ. Tách staging Worker/DB/storage/keys/Pages. Required check, source app và approver phải do Admin quản lý ngoài quyền ghi Evolution. Production release cần người duyệt, canary/rollback do release process quản lý. Mẫu chỉ deploy staging Pages, không tự triển khai Worker/migration/provider smoke.

## 5. Ma trận công việc và nghiệm thu còn lại

| P | Hạng mục | V102 đã có | Công việc còn phải hoàn thành |
|---|---|---|---|
| P0 | Repository thật | Installer, merge và test kế thừa | Full build Node24, mọi test và UI trên checkout của bạn |
| P0 | Cloudflare | D1 migration, Admin API, Cron, Worker RAG | Bindings, remote migration, staging/production policy, live provider/Worker/Pages smoke |
| P0 | Runner | Gateway, profile, job/cancel, isolation args | Dedicated VM, runsc/Docker, digest images, smoke, host isolation, artifact retention & load test |
| P0 | GitHub | Source-backed patch, cycle, syntax gate, Draft PR, check-runs | App credentials, branch protection, independent tests and security CI, live GitHub test |
| P0 | Release | Staging workflow template | Staging Worker + D1 + provider smoke, manual production gate, canary & rollback |
| P0 | Security | Owner auth/CAS, restricted path and token scope | Adversarial prompt tests, secrets/OSV/Semgrep/Trivy, signed artifacts, externally protected CI and policy |
| P1 | Agentic RAG | Multi-query hybrid, reconciliation | LLM planner, richer graph/citation evaluation, long-running durable index jobs, orphan vector cleanup reconciliation |
| P1 | Skill | Generate/draft/version/fixture/approval/disabled install | Richer eval datasets, dependency graph, package import/license sandbox, marketplace governance |
| P1 | Self-learning | Admin-attested lessons + scoped Agent context | Verified external CI evidence, long-term memory/privacy/consent, negative memory and quality-based adaptation |
| P1 | Multi-Agent | Persistent DAG allowlisted ops, Planner/Reviewer/Synthesis | Durable orchestration of arbitrary existing Agent tools/projects, broader lifecycle/replanning, user tasks integration |
| P1 | Model gateway | Opt-in transport health & circuit | p95 latency/cost/quality benchmarking, true streaming completion metrics, capability updates, provider smoke |
| P1 | Workspace | Multi-file offline runner | Full-stack multi-process preview, LSP/debugger, ports, project import/artifacts, package mirrors |
| P1 | User tabs | Giữ nguyên 11 tab, UI shared | Hoàn thiện media/creative/document/data pipelines và full production E2E trên repo thật; chưa viết lại toàn bộ |
| P1 | Performance | Kế thừa V97, circuit | Profiling production, lazy load/virtualization, Rust/WASM chỉ tại bottleneck đo được |
| P2 | GPU | Chưa bắt buộc | Model inference/fine-tune/media pipeline nếu có hạ tầng và dataset hợp lệ |

Những mục ở cột cuối gồm cả việc cấu hình **và phát triển mã nguồn chưa hoàn chỉnh**, không phải chỉ chờ có server. Không đưa trạng thái sẵn sàng giả. Với hệ thống tự nâng cấp, CI/policy độc lập không được cho AI tự nới quyền, sửa gate hoặc tự xác nhận test của mình. Không tự thay đổi mục tiêu, secret, quyền, audit log hoặc branch production.

## 6. Checklist trước khi bật tự động

- D1 schema và Admin lock kiểm tra live; không lộ dữ liệu User/secret; không áp User budget cho Admin.
- 11 tab User, Admin/Workspace, toast/dialog, responsive/dark/light đạt E2E repo thực.
- Job queue/retry/cancel/checkpoint/lease/crash được kiểm tra; metrics model và RAG không báo PASS khi unavailable.
- Runner profile thực, deny network, host isolation, cancellation/timeout, image digest pin; không credential/mount nhạy cảm.
- GitHub candidate base SHA exact, check-runs từ app trusted, review và branch protection. Security/eval đầy đủ, CI độc lập. Không kích hoạt auto PR nếu chưa đạt.
- Staging DB/R2/Worker/Pages/keys riêng, live smoke; production chỉ phát hành theo release approval. Giữ commit/release để rollback, không tạo .bak source.

## 7. Phụ lục — thiết lập Audit/Data V101 kế thừa

Các mục dưới mô tả chi tiết dịch vụ trusted đã có trong V101. Khi chạy V102, dùng wrapper setup ở mục 2; installer V102 đã bao gồm source V101. Không dùng phần backlog V101 cũ làm trạng thái mới.

## 2. Chuẩn bị hệ điều hành và mã nguồn

- Ubuntu 24.04 LTS hoặc Debian có systemd, Python 3.10+, Git; SSH key, firewall của nhà cung cấp, cập nhật bảo mật và NTP. Không mở các port dịch vụ trực tiếp ra Internet. Giữ phiên SSH hiện tại khi kiểm tra firewall; tránh tự khóa SSH.
- Tạo snapshot sạch của **repository chính của bạn**, không phải chỉ upload file FIX. Dùng read-only deploy key hoặc GitHub App được cấp quyền đọc để clone; tách private key ra khỏi service audit. Không sao chép `.env`, `.dev.vars`, token, database production, thư mục build hay credentials sang snapshot.
- Đặt source snapshot dưới `/srv/ark-ai/source`. Chỉ checkout commit đã review; không auto-pull branch từ nguồn chưa tin cậy. Service chỉ đọc `HEAD` và Git objects (không đọc file chưa commit). Chỉ cấp quyền đọc/traverse cần thiết cho account `ark-evolution`; không cấp quyền ghi hoặc Docker group. Không dùng `chmod -R 777`.
- Đặt checkout trusted chứa source V101 tại ví dụ `/srv/ark-ai/release-tools`. Áp dụng `python3 FIX_ARK_FULL_V102.py --root /srv/ark-ai/release-tools --skip-install` nếu chưa có code mới. Kiểm tra source và hash trước khi dùng quyền root. `SETUP_ARK_SERVER_V102.sh --role trusted` cần các file mà installer đã tạo, không cần một gói dependency khác.

## 3. Chạy setup

```bash
bash SETUP_ARK_SERVER_V102.sh --role trusted --check --root /srv/ark-ai/release-tools --repo /srv/ark-ai/source
sudo bash SETUP_ARK_SERVER_V102.sh --role trusted --root /srv/ark-ai/release-tools --repo /srv/ark-ai/source
```

Nếu setup báo không đọc được snapshot: kiểm tra permission từng thư mục và quyền Git object; service account có thể đã được tạo nhưng service chưa được kích hoạt. Cấp ACL/quyền đọc đúng phạm vi theo policy của bạn và chạy lại. Không cấp quyền truy cập private key. Kiểm tra:

```bash
sudo systemctl status ark-evolution-audit.service
sudo journalctl -u ark-evolution-audit.service -n 80 --no-pager
sudo ss -lntp | grep 8741
```

Kỳ vọng listen `127.0.0.1:8741` và health authenticated trả `repoReady:true`. Setup tạo `/etc/ark-ai/evolution.env` mode 0600 nếu chưa có, **không in token**, không thay token cũ. Service chạy dưới user không root với giới hạn CPU/RAM/task và `ProtectSystem=strict`; việc systemd áp dụng đủ các cơ chế phụ thuộc hệ điều hành/cgroup. Kiểm tra `systemd-analyze security ark-evolution-audit.service` trên host thật.

JS parser cần Node trên PATH của service (`/usr/local/bin:/usr/bin:/bin`). Cài Node phù hợp dự án (V100 yêu cầu >=24); nếu không có Node thì audit báo `syntaxSkipped`, không ghi PASS cho JS. Audit chỉ parse AST Python và `node --check` trong giới hạn, không chạy chương trình. Phiên bản Python/Node phải khớp runtime mục tiêu trước khi dùng kết quả làm release gate.

### Docling / Polars (tùy chọn)

Cài Docker Engine + Compose plugin theo hướng dẫn chính thức của hệ điều hành. Kiểm tra chưa có service khác đang dùng 8740. Sau đó:

```bash
sudo bash SETUP_ARK_SERVER_V102.sh --role trusted --root /srv/ark-ai/release-tools --repo /srv/ark-ai/source --with-data
sudo docker compose --project-name ark-data-v74 --env-file /etc/ark-ai/data.env -f /opt/ark-ai/data/compose.yaml ps
```

Setup tái dùng V74, tải model Docling vào volume, không sửa Pages secret và không nhận URL tài liệu từ trình duyệt. Phần này có thể cần tải nhiều dữ liệu và RAM; lỗi dependency/model cache không phải lỗi của Pages. Không chọn `--with-data` nếu đã có service V74 đang hoạt động trừ khi đã kiểm tra kế hoạch chuyển đổi.

## 4. Cloudflare Tunnel và biến

Tạo tunnel trong tài khoản Cloudflare của bạn, cài `cloudflared` theo dashboard. Không dán tunnel token vào chat/source. Mỗi hostname có HTTPS và endpoint riêng:

| Public hostname ví dụ | Origin |
|---|---|
| `audit.your-domain.example` | `http://127.0.0.1:8741` |
| `data.your-domain.example` | `http://127.0.0.1:8740` |
| `runner.your-domain.example` | Gateway trên máy runner riêng, chỉ sau khi kiểm thử isolation |

Không dùng hostname ví dụ thật. Dùng domain bạn sở hữu, không bỏ xác minh TLS. Không expose Piston/package management hay Docker socket. Các origin tự xác thực Bearer token; đặt WAF/rate limit, no-cache; nếu dùng Cloudflare Access bắt buộc service token, bridge V101 chưa gửi Access headers, phải tích hợp và kiểm thử trước hoặc chỉ dùng policy mạng + Bearer phù hợp. Không mở truy cập anonymous vào service.

Đọc `ARK_ENV_SETUP.md`, đặt `ARK101_AUDIT_URL`, `ARK101_AUDIT_TOKEN` trên Pages; data sử dụng `ARK74_DATA_SERVICE_URL`, `ARK74_DATA_SERVICE_TOKEN`. Chỉ Admin phía server nhìn thấy token. Không cần đổi `ARK66_SERVICE_SECRET`, `ADMIN_EMAILS` hay model key hiện có chỉ vì cài VPS. Không gửi token vào URL/query.

Tài liệu Cloudflare: https://developers.cloudflare.com/tunnel/get-started/ và https://developers.cloudflare.com/d1/cli-commands/.


# V105 — setup server từ cùng installer

Không cần thuê VPS để apply source hoặc test fixture. Để controller chạy khi máy cá nhân tắt, dùng host Linux tin cậy, Git, Python 3.10+, Node 22+ (ưu tiên Node đã chốt trong installer), systemd, kết nối GitHub và model. Tách host chạy candidate CI/runner không tin cậy khỏi host giữ credentials. Không đưa release tokens vào controller. Có thể tái dùng trusted role đã setup ở V102, không dùng runner VM. Dừng timer V103 trước khi bật V105.

1. Cấu hình root-owned `/etc/ark-ai/upgrade.env` 0600 từ `--env --group upgrade --template ...`, thêm nhóm monitor nếu dùng feed, xem `--docs env`. Tạo file manifest `/etc/ark-ai/upgrade-job.json` root-owned, cho service account đọc (không cho ghi), hoặc chọn monitor. Key file GitHub App phải được service đọc có kiểm soát. Không tạo key mới/ghi đè key cũ. Chú ý EnvironmentFile không phải shell script.
2. Kiểm tra và setup:

```
sudo python3 FIX_ARK_FULL_V105.py --setup-server --role upgrade --env-file /etc/ark-ai/upgrade.env --monitor --check
sudo python3 FIX_ARK_FULL_V105.py --setup-server --role upgrade --env-file /etc/ark-ai/upgrade.env --monitor
sudo systemctl enable --now ark-upgrade.timer
sudo systemctl status ark-upgrade.timer
sudo journalctl -u ark-upgrade.service -n 50 --no-pager
```

Nếu chỉ chạy manifest, thay `--monitor` bằng `--manifest /etc/ark-ai/upgrade-job.json`. Setup không bật timer tự động. State là `/var/lib/ark-upgrade/upgrade.sqlite`; snapshot/private candidate lưu cùng thư mục, không backup source `.bak`. Stop: `sudo systemctl disable --now ark-upgrade.timer`; kiểm tra service đang chạy trước khi sửa config. Admin phải dùng quyền hợp lệ để đọc state, không chmod public. Không dùng token release với unit này.
3. Cài runner CI disposable biệt lập, provision Node/npm, Python Playwright/bs4, Chromium, Git, Gitleaks, OSV-Scanner, Semgrep, scanner rules đã duyệt. Pin image/actions và bảo vệ workflow từ base, không secret trên candidate test. Verify checkout đủ file nền. Review mẫu `config/ark-evolution-ci-v105.yml`, `config/ark-evolution-staging-v105.yml` và kích hoạt GitHub workflow ở protected branch với đúng ID/hash/required steps.
4. Tạo Cloudflare staging account/project/Worker/D1/R2/Vectorize/bindings và synthetic test identity tách production. Adapter root-owned `/opt/ark-ci/deploy-staging` phải lấy artifact đã kiểm tra và SHA được duyệt, áp migration staging, deploy Pages + Worker bằng staging-only token, trả nonzero nếu lỗi. Không chạy script chưa review của candidate với secret. Adapter là phần cần cấu hình theo repo/infra thật, không được cung cấp hoàn chỉnh trong payload này. Viết `/opt/ark-ci/staging-journeys.json`, session synthetic riêng theo `--docs manual`, assert toàn bộ luồng tạo kết quả. Không chạy staging workflow cho PR chưa review. Kiểm tra đúng commit và actual deployment trước kết luận pass. Đừng dùng production token hoặc dữ liệu production trong staging.
5. Canary/rollback do operator trên máy riêng: phải có version-tag, mapping release, telemetry thực từng version, D1 restore bookmark/maintenance window, quy trình data freeze. `--release-control` chỉ áp kế hoạch đã được xác nhận đúng hash; không auto merge/deploy/restore. Cloudflare gradual deployment chỉ Worker traffic, không mặc nhiên canary Pages. D1 có thể mất dữ liệu ghi sau bookmark. Nghiệm thu đầy đủ trước tự động hoá thêm.
6. Optional audit healing: cấu hình local Audit V101 và token, kiểm tra `--quality heal-audit --state ...`, cấp riêng quyền restart unit chính xác nếu thực sự cần; không cấp sudo chung. Kiểm tra restart rate-limit, health và alert; mở rộng các dịch vụ khác chỉ sau khi có runbook và quyền riêng.

Các role setup cũ `trusted`, `runner`, `controller` vẫn tồn tại; dùng `upgrade` thay cho V103 controller nếu muốn chạy vòng lặp V105. Tất cả công cụ đã đóng gói, không cần tải thêm installer; dịch vụ hạ tầng thật, dependency tools, registry, AI key, GitHub, staging adapter và journey fixtures vẫn phải provision. Không khẳng định full production pass trước nghiệm thu.
