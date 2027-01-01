# ARK AI V74 — một script sửa lỗi và tích hợp

Ngày 25/12/2026. Bản này nối các tính năng vào mã nguồn hiện có, giữ thiết kế, đăng nhập, phân quyền, gateway AI và cơ chế toast của ARK AI. Không có lời cam kết mọi dịch vụ cloud đã kết nối chỉ vì source build thành công.

## Chạy script duy nhất

Đặt `FIX_ARK_FULL_V74.py` trong thư mục dự án có `index.html`, `js`, `functions`, `ark66-worker`, rồi chạy:

```bash
python FIX_ARK_FULL_V74.py
```

Không cần truyền đường dẫn. Script tự tìm từ thư mục hiện tại hoặc thư mục đặt script. Cần Python 3.10 trở lên. Nếu thiếu Node.js 24/npm phù hợp, script tải Node 24.24.0 portable từ nodejs.org, kiểm tra SHA256 và đặt trong `.ark74-tools`; không thay Node toàn hệ thống.

Script kiểm tra toàn bộ payload và xung đột trước khi ghi, áp dụng V73 + V74, cài dependency chính thức đã chốt phiên bản, build các bundle còn thiếu và chạy bộ kiểm thử. Không tạo `.bak`, `.backup`, thư mục backup, hoặc bản sao mã nguồn cũ. File tạm dùng để ghi nguyên tử được dọn. Source mới, node_modules và output build là thành phần cần cho ứng dụng, không phải bản sao lưu.

- Giữ `.env`, `.dev.vars`, `.git`, secret và cấu hình triển khai không thuộc bản sửa.
- Chạy lại không chèn trùng code. Khi source khác bản gốc/V73, chỉ ghép các hunk có context rõ ràng. Xung đột thật sẽ dừng trước khi ghi; không ghi đè mù vì không có backup.
- Nếu cài/build lỗi, script trả mã lỗi khác 0; có thể sửa lỗi mạng/runtime rồi chạy lại. Không báo hoàn tất toàn bộ khi mới sửa được source.
- `--check`: xem thay đổi mà không ghi hoặc cài gì.
- `--skip-install`: chỉ sửa source, thông báo rõ chưa build.
- `--start-services`: thêm build/mở Docling/Polars bằng Docker Compose, cần Docker và `ARK74_DATA_SERVICE_TOKEN` trong môi trường. Lệnh này cũng chuẩn bị model cache; bước tải model có thể lâu và lớn.

## Sửa lỗi Chat

1. Bộ nhận diện frontend/backend dùng chung, ưu tiên sản phẩm đầu ra. Prompt ảnh Bado Retail có dashboard/laptop/16:9 không thành yêu cầu tạo web.
2. Tạo ảnh trực tiếp hoặc bài marketing kèm ảnh trong Chat; dùng model ảnh riêng qua gateway đang có. Bài viết và ảnh đã xong được giữ lại khi lỗi/hủy.
3. Xuất file thật ZIP/MD/TXT/HTML/DOCX; câu tiếp nối “đóng gói ở trên” dùng nội dung đã có, không đóng gói câu xác nhận. File thiếu ảnh báo rõ. Chat chưa xuất trực tiếp PDF/XLSX/PPTX; Office Workspace là luồng riêng.
4. Giữ DOM/vị trí đọc khi stream kết thúc; bám cuối chỉ khi người dùng đang ở cuối; ảnh tải muộn không kéo người đang đọc phía trên.

Ảnh Chat vẫn lưu bytes trong IndexedDB của thiết bị tạo ảnh. Đồng bộ metadata hội thoại chưa đồng bộ bytes sang thiết bị khác. ZIP tối đa 64 MiB/200 mục; ảnh tối đa 8/lượt và 32 MiB/ảnh.

## Tích hợp thực tế

| Thành phần | Đường dùng đã nối | Điều kiện |
|---|---|---|
| TanStack Virtual 3.22.2 | Data preview toàn bộ bảng, điều hướng dòng, DOM giới hạn, phân trang dự phòng | Build frontend; giữ nguyên scroll Chat V73 |
| DuckDB-Wasm 1.33.1-dev57.0 | SQL SELECT/WITH trên bảng Data, Arrow, group/join/filter trong Worker | Build worker + 2 worker runtime + WASM gzip; không cần API key |
| Polars 2.2.0 | Phân tích file, thống kê, group-by, tải/nạp kết quả Data | Container Python và Pages bridge có token |
| Docling 2.159.2 | Chuyển tài liệu thành Markdown, xem/sửa/tải, lưu nhiều phần vào Project, index khi được chọn | Container, model/cache hoặc OCR runtime tùy định dạng; xem README dịch vụ |
| Yjs 13.6.27 | Hợp nhất văn bản/cursor/undo, HTTP fallback, WebSocket cho user và admin | Build Yjs, COLLAB69; kiểm tra ACL mỗi phiên/thay đổi |
| Langfuse OTLP | Trace router/model/ảnh/MCP, thời gian/kết quả/token, xuất nền của request streaming | Cấu hình Langfuse v4; không đưa prompt, output, email hay secret vào trace |
| MCP Client SDK 2.6.0 | Handshake, pagination, schema validation cho Workers, list/call có deadline và giới hạn | Server HTTPS, quyền user/tool và bearer secret |
| GitHub MCP Server | Preset GitHub dùng server chính thức; default read-only, allowlist | PAT được phép + config mẫu; chưa có OAuth theo từng user |
| Cloudflare Sandbox SDK 1.0.3 | Files read/write/list trong sandbox hiện có, giữ owner/quota/approval | Image có sandbox-shim cùng phiên bản; dùng exec cũ khi auto không thấy helper |

Dependencies JS được chốt bằng package.json và package-lock.json. Langfuse dùng giao thức OTLP/HTTP JSON được hỗ trợ, không nhúng toàn bộ backend Langfuse vào Pages. GitHub dùng MCP server chính thức, không clone repo chỉ để hiển thị tên tích hợp. Dịch vụ Python có constraints CPU, không đưa CUDA vào image mặc định; dependency chuyển tiếp Python chưa phải lockfile hash toàn bộ.

## Thiết kế, toast và đồng bộ

- Dùng component `.actions`, `.muted`, `.entry`, các biến màu/theme sẵn có; không tạo hệ màu hoặc hộp thoại native riêng.
- Các thao tác mới có toast đang chạy/thành công/lỗi/hủy, trạng thái bận và chống gửi lặp.
- Mutation Project/file phát metadata event để cập nhật các danh sách và tab khác. BroadcastChannel không chứa nội dung, email, token hoặc key.
- Không tự thay nội dung editor chưa lưu. Giữ lựa chọn Project nếu còn hợp lệ; bỏ phản hồi cũ đến trễ.
- Đã sửa lưu notes làm mất bản nháp file và các nhánh báo hủy thành lỗi/thành công sai.
- Bổ sung “Xóa lịch” cho Automations: hộp xác nhận/toast hiện có, chống gửi lặp, đồng bộ danh sách; backend kiểm tra chủ sở hữu và chặn xóa lịch đang chạy hoặc còn lease.
- Cloud Tools có bảng **Tích hợp hệ thống**, phân biệt asset đã có, cấu hình còn thiếu và dịch vụ chưa xác minh. User không nhận secret/config nội bộ; Admin xem tên cấu hình còn thiếu.

## Cấu hình mới

Giữ gateway `ANTHROPIC_API_KEY`, `API_BASE_URL`, `API_FORMAT`, model và mọi binding hiện tại. Tên `API_BASE_URL` mới là biến mã đang đọc; ví dụ sai `ANTHROPIC_BASE_URL` cũ đã được sửa.

| Tên | Đặt ở đâu | Ý nghĩa |
|---|---|---|
| `LANGFUSE_SECRET_KEY` | Secret Pages và/hoặc Cloud Worker | Secret key Langfuse |
| `LANGFUSE_PROJECT_ID` | Pages và/hoặc Cloud Worker | ID Project Langfuse, không phải public key |
| `LANGFUSE_BASE_URL` | Pages/Worker tùy chọn | Mặc định `https://cloud.langfuse.com` |
| `LANGFUSE_ENABLED` | Pages/Worker tùy chọn | `0` tắt, đủ cấu hình thì hoạt động |
| `LANGFUSE_ENVIRONMENT` | Pages/Worker tùy chọn | Mặc định `production` |
| `ARK74_DATA_SERVICE_URL` | Pages | HTTPS URL dịch vụ Docling/Polars riêng |
| `ARK74_DATA_SERVICE_TOKEN` | Secret Pages và env của container | Cùng một secret ít nhất 32 ký tự; không đưa ra frontend |
| `ARK67_MCP_SERVERS` | Cloud Worker | JSON server/preset + user/tool allowlist, mẫu `config/mcp-v74.example.json` |
| `ARK67_MCP_TOKEN_GITHUB` | Secret Cloud Worker | PAT GitHub phù hợp repo/quyền cần dùng |
| `ARK74_SANDBOX_FILES` | Cloud Worker tùy chọn | `auto` kiểm tra helper, `1` bắt buộc Files SDK, `0` giữ exec |

Pages và Worker không tự chia sẻ secret. Script không thể tạo token hợp lệ cho tài khoản dịch vụ của bạn. Khi chưa cấu hình, tính năng phụ thuộc hiển thị trạng thái thiếu; Chat/gateway hiện tại và chức năng cục bộ vẫn dùng đường sẵn có.

Bảng ticket cộng tác V74 được tạo bằng `CREATE TABLE IF NOT EXISTS` sau request đã xác thực. Có migration `0074_collab_tickets.sql` để CI quản lý schema. Không xóa/đổi bảng cũ. Worker vẫn cần `COLLAB69`, D1 và migration DO đang dùng.

Sandbox: Dockerfile mẫu ở `ark66-worker/containers74/Dockerfile` chép sandbox-shim 1.0.3. Build image cho runtime cần dùng rồi cấu hình named image/digest theo Wrangler hiện tại; script không tự đoán account/registry hoặc đổi Container đang chạy.

## Build và triển khai

Script đã gọi build. Nếu cần chạy lại trong CI:

```bash
npm --prefix ark66-worker install --ignore-scripts --no-audit --no-fund
npm --prefix ark66-worker run build:all
npm --prefix ark66-worker run test:v74
```

Build gồm Yjs, Office, Data, TanStack, DuckDB và compile Pages Functions/Cloud Worker. Hai WASM DuckDB gốc lớn hơn giới hạn asset Pages nên được gzip; trình duyệt tự giải nén. Không đặt `Content-Encoding: gzip` cho file `.wasm.gz`.

Output công khai nằm ở `.ark74-dist`, gồm tài nguyên frontend và Pages Worker đã compile. Thư mục này loại server source, secret, script cài đặt và node_modules khỏi tài nguyên công khai. Không deploy cả gốc dự án có `.env`/source server.

Sau khi kiểm tra preview, triển khai bằng quy trình hiện tại hoặc:

```bash
npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai
```

Worker cloud cần deploy riêng bằng config thật đang dùng, để nhận MCP/Sandbox/tracing và header expiry cộng tác. Script không tự deploy production, đổi binding, chạy migration cũ hoặc push Git.

Nếu dùng Node portable, có thể gọi script lại để build/test; khi chạy lệnh npm riêng, dùng terminal có Node/npm hoặc thêm thư mục portable vào PATH của terminal đó.

## Kiểm thử và giới hạn

Các suite Node trong `test-all74.mjs` dùng mã thật với fixture cho DOM/Google/Cloud binding/provider. Có test actual TanStack + Happy DOM, SQLite + Yjs, DuckDB-Wasm + Arrow, Parquet ZSTD, MCP SDK + fetch fixture, OTLP stream/error/privacy, file bytes và các luồng V73. Bộ Python dịch vụ kiểm tra Polars/FastAPI và adapter Docling riêng, không cần chạy trong mỗi lần cài bản frontend.

Đã build frontend, Pages Functions và Cloud Worker thành công trong môi trường rà soát. Chưa có browser E2E, Cloudflare production, live image provider, GitHub token hoặc Langfuse key thật. Các test fixture không được gọi là kết quả kết nối live. Phạm vi Docling/OCR thực đã chạy được ghi trong README dịch vụ và kết quả test tương ứng.

## Nguồn API chính thức

- Langfuse OTLP: https://langfuse.com/integrations/native/opentelemetry
- Langfuse migration: https://langfuse.com/faq/all/deprecated-api-migration
- MCP client: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/clients/connect.md
- GitHub MCP: https://github.com/github/github-mcp-server/blob/main/docs/server-configuration.md
- Cloudflare Files: https://developers.cloudflare.com/sandbox/reference/files/
- TanStack: https://tanstack.com/virtual/latest/docs/api/virtualizer
- Yjs: https://docs.yjs.dev/api/document-updates
- DuckDB-Wasm: https://github.com/duckdb/duckdb-wasm
- Polars: https://github.com/pola-rs/polars
- Docling: https://github.com/docling-project/docling
