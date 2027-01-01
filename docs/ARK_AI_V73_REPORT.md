# ARK AI V73 — Báo cáo sửa lỗi và định hướng nâng cấp

**Ngày: 25/12/2026. Nguồn:** ZIP ARK-DARK-666-AI (2).zip và ảnh giao diện người dùng gửi. Bản sửa được thực hiện trên bản sao mã nguồn; chưa deploy Cloudflare, chưa gọi API ảnh thật bằng secret người dùng. Gói đầu vào có 487 file ngoài `.git`, bao gồm cache và asset nhị phân; kiểm kê toàn gói, rà soát các luồng liên quan và đối chiếu source Workspace thay vì chỉ đọc README cũ.

## A. Kết quả sửa bốn vấn đề

| Vấn đề | Nguyên nhân đã thấy trong source | Thay đổi trong V73 |
|---|---|---|
| Yêu cầu ảnh Bado Retail bị chuyển web | `routeIntent` phụ thuộc model; `dispatch` thấy “giao diện/UI/mockup” lại chuyển sang UI Figma. Những từ mô tả thứ nằm trong ảnh bị hiểu thành sản phẩm đầu ra. | Bộ phân loại `deliverable-intent.js` dùng chung client/server; ảnh thuần, bài viết kèm ảnh và website thật có đường riêng. Prompt gốc là `image`, không phải UI/web. |
| Chat không tạo ảnh cùng bài viết | `genChat` chỉ chạy text, không có bước media và metadata theo message. | Tạo ảnh trực tiếp trong Chat; bài viết kèm ảnh chạy text rồi image qua gateway hiện có. Ảnh lưu IndexedDB, descriptor nằm trong message. Lỗi/cancel giữ phần đã hoàn thành. |
| Yêu cầu đóng gói chỉ nhận văn bản | Engine export ở phần khác chưa nối vào assistant message. | Card tải ZIP/MD/TXT/HTML/DOCX ngay câu trả lời; ZIP có ảnh thật, mã nguồn có tên file, manifest và README. Lệnh xuất lại dùng nội dung trước, không tạo lại hay chạy summarize. |
| Trả lời xong nhảy vị trí | `renderChat` xóa toàn bộ DOM rồi ép scroll; content-visibility dùng chiều cao tạm; live bubble có ngưỡng bám cuối 180 px. | Giữ lại DOM không đổi; snapshot/anchor theo vị trí đọc; bám cuối chỉ khi đang bám cuối; hủy callback trễ khi người dùng cuộn hoặc stream đã dừng. |

Các file trung tâm: `js/modes.js`, `lib/gen/site.js`, `lib/gen/deliverable-intent.js`, `js/chat-images.js`, `js/chat-artifacts.js`, `js/chat-scroll.js`, `js/chat-memory.js`, `js/chat-stream.js`, `lib/gen/chat.js`, `functions/api/generate.js`. `index.html` được cập nhật đúng thứ tự script và cache version.

## B. Kết quả kiểm thử và giới hạn bằng chứng

| Nhóm | Kết quả đã chạy | Phạm vi |
|---|---|---|
| Ý định/routing | 18 ca phân loại và 2 guard server đạt | Có prompt Bado nguyên văn, ảnh + article, phủ định ảnh, giải thích/prompt-only, website/code/Figma, export. Hai guard kiểm tra không gọi AI. |
| Chat orchestration | Các luồng genChat thật với fixture đạt | Ảnh trực tiếp; bài + 2 ảnh; bài thuần; lỗi ảnh giữa chừng; hủy vẫn giữ bài; export-only không gọi model/tóm tắt; không bỏ file mới; đọc lại Blob qua IndexedDB giả lập. |
| Scroll | 8/8 ca trạng thái đạt | Node VM với DOM/hình học giả lập; bám cuối, giữ chỗ đọc, callback trễ, ảnh tăng chiều cao, tạo phiên mới, tái dùng DOM và cập nhật metadata. |
| Artifacts | 19/19 ca đạt | Node VM: ý định xuất file, metadata lỗi, đường dẫn, UTF-8, ảnh bytes, tên Windows, HTML escape, lỗi từng định dạng, thiếu ảnh và file không hỗ trợ. |
| File độc lập | 8/8 ca đạt | Python zipfile, XML, python-docx và Pillow đọc ZIP/DOCX/PNG thật do code tạo. CRC, byte ảnh, code, manifest và tiếng Việt khớp. |
| Cú pháp/phụ thuộc | 281 JS/MJS/CJS + 10 script inline đạt | Không có import tương đối tĩnh hoặc script/CSS nội bộ được tham chiếu trực tiếp ở index/admin/Workspace bị thiếu. Không đồng nghĩa asset tải lười Workspace đã đủ. |
| Browser/live provider | Chưa xác nhận | Chromium binary không có, tải browser bị từ chối; cloud browser không truy cập được server local. Chưa đo layout Chromium/Edge thật, hiển thị Microsoft Word thật, API Cloudflare/provider, chất lượng và kích thước ảnh thật. |

Bộ kiểm thử trình duyệt được giao kèm để chạy ở máy có Chromium. Kết quả Node giả lập không được dùng để khẳng định đã kiểm thử end-to-end trên website đang chạy.

## C. Hành vi mới và cấu hình cần có

Ở Chat, có thể gửi nguyên prompt Bado hoặc “Viết bài marketing Bado Retail kèm 2 ảnh minh họa, tỷ lệ 16:9, đóng gói ZIP và xuất Word”. Nội dung và ảnh nằm cùng một phản hồi. “Đóng gói thành ZIP” hoặc “Xuất bài viết trên thành DOCX” dùng nội dung trước. “Tạo website dashboard Bado Retail bằng React” vẫn vào luồng tạo code/web.

Model văn bản Chat không bị đổi vì yêu cầu ảnh. Chat có lựa chọn riêng **Tạo ảnh trong Chat → Model ảnh**, mặc định theo cấu hình model ảnh đang có. Không thêm secret bắt buộc mới: dùng `ANTHROPIC_API_KEY`, `API_BASE_URL`, `API_FORMAT`, `MODEL_IMAGE`/danh sách gateway hiện có. API ảnh trong source gọi `{API_BASE_URL}/images/generations`; key/gateway phải hỗ trợ endpoint và có model tạo ảnh thật. Một model chỉ sinh văn bản không tự trở thành model ảnh. SVG chỉ dùng khi yêu cầu rõ SVG; lỗi thiếu model hoặc provider hiển thị thật.

Export hỗ trợ trực tiếp ZIP, Markdown, TXT, HTML và DOCX. DOCX hỗ trợ văn bản/tiêu đề/in đậm cơ bản và ảnh; HTML giữ Markdown dưới dạng văn bản an toàn kèm ảnh. PDF/XLSX/PPTX chưa được nối vào Chat và được báo rõ, không ngụy trang bằng đổi đuôi file. Gói ZIP tối đa 64 MiB/200 mục (180 file code); Chat tối đa 8 ảnh/lượt, 32 MiB/ảnh. Bytes ảnh nằm ở trình duyệt tạo ảnh; metadata đồng bộ chưa tự đưa ảnh sang thiết bị khác. Khi thiếu bytes ảnh, ZIP báo lỗi thay vì âm thầm thiếu ảnh.

## D. Áp dụng bản sửa

Gói ZIP đầy đủ giữ thư mục gốc `ARK-DARK-666-AI`. Chép các file vào checkout đang dùng và deploy bằng quy trình hiện tại; giữ nguyên secret, D1/service bindings và file local `.dev.vars`. Gói giao lại loại `.git`, `.dev.vars`, cache `.wrangler`, `__pycache__` và các bản backup. Không có migration DB mới cho bốn sửa lỗi Chat. Hướng dẫn thao tác ở `README_FIX_V73.md`; báo cáo phía dưới phân biệt rõ phần đã viết source và phần cần hạ tầng/build.

Các thư viện GitHub và tối ưu Rust bên dưới là đề xuất sau rà soát, chưa được cài hoặc benchmark trong bản sửa này.

---

# ARK AI — Rà soát Workspace, cấu hình, Rust và hướng tích hợp

Ngày rà soát: 25/12/2026. Phạm vi: mã nguồn trong ZIP người dùng cung cấp; không truy cập môi trường Cloudflare đang chạy, không kiểm tra giá trị secret, không gọi dịch vụ AI tính phí. Các số dòng dưới đây tham chiếu bản nguồn được đọc trong phiên rà soát, có thể dịch chuyển sau bản sửa chat.

## 1. Kết luận chính

Workspace có phần triển khai thực, không chỉ là giao diện. Tuy nhiên, các tab dùng những tầng hạ tầng khác nhau. Work trực tiếp và quản lý Project chạy trên Pages Functions + D1; tính năng cloud đi qua một Worker riêng bằng service binding. Tạo đủ nút trên giao diện hoặc điền một API key chưa làm tất cả các tab hoạt động.

Trong ZIP chưa có các sản phẩm build `js/ark-yjs-v67.js`, `vendor/ark69/data-worker.js`, `vendor/ark69/office.js`, và `/wasm/ark-perf-v58.wasm`. Thư mục `ark66-worker` chỉ có Wrangler mẫu, không có `wrangler.toml` đã cấu hình; root `wrangler.jsonc` chỉ chứa tên dự án và ngày tương thích. Đây là tình trạng của ZIP; không chứng minh rằng binding, secret hoặc asset tương ứng chưa được thiết lập trên Cloudflare Dashboard.

Tài liệu V65/V66 mô tả giới hạn của phiên bản cũ. Mã hiện tại đã ghép thêm V67–V70, nên không thể lấy nguyên nhận định “Work nền chỉ có ba bước” hoặc “Live Artifacts chưa có CRDT” từ tài liệu cũ. Trong bản hiện tại có cả flow cũ lẫn flow mới.

## 2. Từng tab đang làm gì

| Tab | Khả năng có trong mã nguồn | Điều kiện hoạt động | Giới hạn cần hiểu đúng |
|---|---|---|---|
| **Work trực tiếp** | Tạo công việc, lập kế hoạch → thực hiện → kiểm tra; lưu từng checkpoint, tạm dừng/làm lại/xuất Markdown, liên kết Project. | Đăng nhập hiện có, D1 `DB`, migration V65, gateway AI/model. | Ba bước sinh văn bản. Tự chạy các bước còn lại cần trang đang mở. Không có terminal hoặc tool loop thực trong flow này. Brief 3.000 ký tự; context tổng khoảng 10.000 ký tự; mỗi kết quả tối đa 100.000 ký tự. |
| **Research** | V65 tìm Web/GitHub/Crossref; V69 tìm nhiều nguồn nhiều đợt, khử trùng lặp, tổng hợp bằng model, xuất/lưu báo cáo. | Web cần `TAVILY_API_KEY` hoặc `BRAVE_API_KEY`; GitHub/Crossref public có thể dùng không key. V69 cần Cloud Worker. | Metadata/snippet không tương đương đọc toàn văn. Đọc kiểm chứng chỉ thử tối đa ba URL được Browser allowlist. Public GitHub tìm kiếm không dùng token OAuth riêng của user. |
| **Projects & Memory** | Project, ghi chú, file theo chủ sở hữu; Work tự lấy ghi chú và các đoạn file phù hợp. Có thử truy vấn context. | D1; truy vấn context V69 qua Worker. | Không phải bộ nhớ ngữ nghĩa tự áp dụng cho mọi phiên Chat. Work trực tiếp dùng điểm từ khóa; Work nền có RAG ở lượt đầu và tìm từ khóa các lượt tiếp theo. Giới hạn 100 Project/user, 100 file/Project; notes 10.000 ký tự. |
| **Artifacts & Library** | File UTF-8, sửa/lưu/xem 30 phiên bản, phục hồi thành phiên bản mới, tải file, preview HTML cô lập. V69 có editor và xuất DOCX/XLSX/PPTX từ bản nháp. | File text cần D1. Office cần chạy `npm run build:v69` và đưa bundle vào bản deploy. | File text tối đa 180.000 ký tự. Đây chưa là kho file nhị phân chung lưu ảnh/video/PDF bền vững. Office nhận bản nháp `.ark-office.json`, không sửa nguyên trạng tài liệu Office bất kỳ; bảng tính không có engine tính công thức đầy đủ. |
| **Data Analysis** | CSV/TSV/JSON/JSONL; thống kê, nhiều dạng biểu đồ, xuất SVG/PNG/CSV, hồi quy tuyến tính. Với bundle: đọc Excel/ODS/Parquet/SQLite và chạy SQL cục bộ. Có gửi thống kê và mẫu cho AI, chuyển CSV nhỏ sang Sandbox Python. | Phân tích cơ bản chạy trình duyệt, không cần AI key. Binary/SQL cần bundle V69. AI dùng gateway Worker. Python cần Sandbox. | Tối đa 50 MB file, 100.000 dòng/150 cột; đầu vào text còn có trần 12 triệu ký tự. AI chỉ nhận thống kê và tối đa 20 dòng mẫu. Python handoff tối đa 48.000 ký tự CSV. SQL chạy trên dữ liệu cục bộ, không phải kết nối cơ sở dữ liệu production. |
| **Automations** | Lịch tìm kiếm research công khai hằng ngày/tuần/30 ngày; lưu kết quả. V69 có thông báo webhook hoặc email tới kênh Admin cho phép. | Worker Cron cùng D1; key tìm web nếu dùng Web. Kênh qua `ARK69_NOTIFY_CHANNELS`; email cần `ARK69_RESEND_KEY`. | Không chạy tùy ý toàn bộ workflow/agent theo lịch. Mỗi tick lấy tối đa ba lịch đến hạn. Trạng thái gửi không chắc chắn không tự gửi lại. V69 chưa có route xóa automation trong `plus69.js`; flow V65 có. |
| **Voice & Screen** | Nhập giọng nói/đọc văn bản bằng API trình duyệt; chụp một khung hình màn hình đã được cấp quyền. Có flow WebRTC Realtime riêng. | Browser voice không cần app API key; phụ thuộc trình duyệt/quyền mic. Realtime cần `OPENAI_REALTIME_API_KEY`, `ARK66_VOICE_MODELS` trên Worker. | Chụp màn hình chỉ tải PNG xuống, không tự stream màn hình tới AI. Realtime dùng token ngắn hạn và mic trực tiếp; chưa có hội thoại video/screen đa phương thức liên tục. |
| **Work nền** | Flow mới là agent có checkpoint, lịch sử, RAG, Browser, Sandbox, MCP và tạo file đầu ra. Cloudflare Workflow tiếp tục kể cả đóng tab. Flow ba bước V66 cũ còn tồn tại. | Worker + `WORK67`, D1 và gateway; từng tool cần binding/allowlist riêng. | Brief 12.000 ký tự; agent trả file text tối đa 60.000 ký tự/file, câu trả lời tối đa 80.000 ký tự. Mỗi thao tác Sandbox/MCP chờ duyệt trong thiết kế hiện tại. Các đoạn 64 lượt là checkpoint hạ tầng rồi tiếp tục Workflow, không phải trần toàn công việc. |
| **Knowledge** | Chunk file, embedding BGE-M3, tìm Vectorize + keyword; graph quan hệ có xem/duyệt/lưu; hỏi AI với nguồn; V69 tự index Project bằng Cron nếu bật. | `AI` Workers AI + `VECTOR` Vectorize 1.024 chiều, D1, migration; hỏi AI/trích graph cần gateway. | Index file UTF-8 tối đa 60.000 ký tự. Không tự OCR PDF/ảnh, crawl tất cả chat, hay import mọi skill. Graph chưa là graph database chuyên dụng; dữ liệu hiện lưu D1. Xóa Project/file không tự thu gom mọi vector mồ côi, dù truy vấn kiểm tra owner và revision để không trả chúng. |
| **Live Artifacts** | Chia sẻ tài liệu text theo email read/write, lưu phiên bản, AI tạo nháp. V67 thêm Yjs, undo/redo và merge; V69 thêm WebSocket và con trỏ. | D1/Worker, build Yjs; WebSocket cần `COLLAB69` Durable Object + migration. | WebSocket hiện chỉ cấp cho phiên Admin cookie; user thường dùng HTTP polling. Chỉ shared text tối đa 60.000 ký tự và CRDT state tối đa 180.000 ký tự; chưa là editor Office cộng tác đầy đủ. |
| **Cloud Tools** | Kiểm tra cấu hình; browser đọc/điều hướng/chụp ảnh, preview/gửi form allowlist; sandbox nhiều ngôn ngữ; terminal dạng lệnh/kết quả; snapshot text; MCP tools. | `BROWSER`, `SANDBOX67`, container images và các allowlist/secret phù hợp. | Không điều khiển Windows hay trình duyệt cá nhân. Browser session chỉ lưu URL/history, không giữ cookie đăng nhập hoặc tab sống. Sandbox thủ công tối đa 10 phút; sandbox gắn job gia hạn và hết hạn sau 20 phút không dùng. Snapshot chỉ chọn file text, không lưu toàn bộ môi trường/process/binary. |

### Bằng chứng trong source

- Tab/menu: `ark-workspace-v65.html:9`.
- Work trực tiếp, brief, lease và Project: `functions/api/ark-workspace-v65.js:26–48,67–95`; UI tự chạy khi mở trang: `js/ark-workspace-v65.js:25–35`.
- Research V65: `lib/gen/ark65-research.js:4–13`; Research V69, Cron/notify: `ark66-worker/plus69.js:12,15–18,24`; GitHub public không chuyển token: `lib/gen/ark-research-v62.js:27–29`.
- File/phiên bản/owner: `functions/api/ark-workspace-v65.js:68–80`; Office: `js/ark-office-ui-v69.js:6–12`, `ark66-worker/office-entry69.js:1–4`.
- Data: `js/ark-data-core-v69.js:2–10`, `js/ark-data-ui-v69.js:10–15,35–37`, `ark66-worker/data-entry69.js:1–9`.
- Browser Voice/Screen: `js/ark-workspace-v65.js:63–65`; Realtime: `js/ark-cloud-v66.js:39–43`, `ark66-worker/tools.js:12`.
- Work nền: `ark66-worker/agent67.js:11–48`, `ark66-worker/plus69.js:10–11`.
- Knowledge: `ark66-worker/knowledge.js:2–8`, `ark66-worker/worker.js:27–29`, `ark66-worker/plus69.js:17`.
- Live artifacts: `ark66-worker/collab67.js:8–11`, `ark66-worker/collab69.js:4–7`, `functions/api/ark-collab-v69.js:3`, `js/ark-cloud-v67.js:31–36`.
- Cloud Tools: `ark66-worker/browser67.js:5–9`, `browser69.js:4`, `sandbox67.js:4–25`, `mcp67.js:2–8`, `form67.js:3–8`.

## 3. Key, biến cấu hình và binding chính xác

### Tầng Pages hiện có

| Tên | Loại | Dùng cho |
|---|---|---|
| `DB` | D1 binding | User/session, Project/file/checkpoint và các bảng Workspace. |
| `GOOGLE_CLIENT_ID` | OAuth client ID, không phải secret | Kiểm tra Google ID token của user. Origin của web phải khớp cấu hình Google ứng dụng đang dùng. |
| `ADMIN_EMAILS` | Danh sách cấu hình | Xác định người có quyền Admin. Phiên Admin được lưu trong D1 `ark_admin_sessions`, không cần thêm một secret tùy ý tên `ADMIN_SESSION_SECRET` cho flow này. |
| `ANTHROPIC_API_KEY` | Secret | Key gateway mà các module AI hiện gọi; tên biến như vậy kể cả khi gateway hỗ trợ định dạng khác. |
| `API_BASE_URL` | URL cấu hình | Endpoint gateway thực sự được đọc bởi `lib/gen/models.js:15`. **Không dùng `ANTHROPIC_BASE_URL` theo ví dụ cũ V66**, vì hàm `baseOf()` ở source không đọc tên đó. |
| `API_FORMAT` | Cấu hình | `anthropic` hoặc `openai`, theo API gateway thực tế. |
| `CLAUDE_MODEL`, `MODEL_LIST`, các `MODEL_*`/pricing/retry đang có | Cấu hình | Danh sách/lựa chọn model và hành vi hiện hành; giữ ID đúng từ gateway. Không nên tự đổi model khi thêm Workspace. |
| `TAVILY_API_KEY` hoặc `BRAVE_API_KEY` | Secret tùy chọn | Research Web V65 và chat web search. |
| `ARK66_CLOUD` | Service binding | Nối Pages tới Worker `ark-cloud-v66`. Đây không phải API key để dán vào frontend. |
| `ARK66_SERVICE_SECRET` | Secret dùng chung | Cùng giá trị ở Pages và Worker; mã yêu cầu chuỗi tối thiểu 32 ký tự. |

Các bảng auth nền có sẵn và migration Workspace 0065–0069 cần nằm trong đúng D1 đang sử dụng. Không suy ra trạng thái remote từ việc file migration có mặt trong ZIP. Phần auth/bridge kiểm tra session và Origin trước khi lấy owner từ phiên; trình duyệt không được tự chọn owner. Nguồn: `lib/auth.js:29,43`, `lib/admin-session.js:20–39`, `functions/api/ark-cloud-v66.js:8–16`.

### Worker cloud riêng

Worker không tự nhận secret của Pages. Phải cấu hình tại Worker những giá trị nó dùng:

| Tên | Loại | Bắt buộc khi |
|---|---|---|
| `DB` | D1 binding cùng dữ liệu với Pages | Mọi thao tác cloud. |
| `ARK66_SERVICE_SECRET` | Secret | Mọi API giữa Pages và Worker. |
| `ANTHROPIC_API_KEY`, `API_BASE_URL`, `API_FORMAT`, cấu hình model/pricing/fallback hiện có | Secret + cấu hình | AI Work nền, tổng hợp Research, hỏi Knowledge, AI edit, AI Data. |
| `WORK67` | Workflow binding → `ArkAgent67` | Agent nền V68/V69. |
| `WORK` | Workflow binding → `ArkWork66` | Giữ flow ba bước nền V66 cũ. |
| `AI` | Workers AI binding | Embedding Knowledge. Không cần gắn thêm key OpenAI để tạo embedding theo source hiện có. |
| `VECTOR` | Vectorize binding | Knowledge; index mẫu `ark-knowledge-v66`, kích thước 1.024 phù hợp `@cf/baai/bge-m3`. |
| `BROWSER` | Browser Run binding | Browser đọc nguồn, screenshot, đối chiếu nguồn. |
| `ARK66_BROWSER_ORIGINS` | Allowlist origin HTTPS | Quyết định website Browser được đọc. Mã loại URL có query/fragment, credential, địa chỉ nội bộ và một số đường dẫn thao tác. |
| `ARK69_DYNAMIC_ORIGINS` | Allowlist tùy chọn | Cho trang public chạy JavaScript; phải đồng thời thuộc `ARK66_BROWSER_ORIGINS`. |
| `ARK67_FORM_POST_URLS` | Allowlist URL POST cụ thể | Gửi form sau preview và duyệt; không cần nếu chỉ đọc website. |
| `SANDBOX67` | Durable Object + Container | Chạy mã nhiều ngôn ngữ. |
| `ARK67_ENABLE_SANDBOX=1` | Cờ bật | Chỉ có tác dụng khi binding và image đã được cấu hình. |
| Named images `python`, `rust`, `gcc`, `java`, `go` | Registry images/digest | Runtime tương ứng trong sandbox. Node/TS/Shell có fallback managed image trong source. |
| `ARK69_PYTHON_PACKAGES` | Danh sách phiên bản package chính xác | Cài package Python ngoại tuyến từ wheel được CI chuẩn bị sẵn trong image; không tự tải pip từ Internet. |
| `ARK68_WORK_RUNS_PER_DAY` | Quota cấu hình | Mặc định 0 ở code nghĩa là không đặt trần số khởi chạy/tiếp tục tại lớp này. Quota khác vẫn tồn tại. |
| `ARK68_SANDBOX_OPENS_PER_DAY`, `ARK68_SANDBOX_COMMANDS_PER_DAY` | Quota cấu hình | Mặc định 4 lượt mở và 100 thao tác/ngày/user; 0 tắt quota tương ứng ở lớp app. |
| `COLLAB69` | Durable Object → `ArkCollab69` | WebSocket Live Artifacts; thêm migration DO `ark69-collab-v1`. |
| `OPENAI_REALTIME_API_KEY` | Secret | Voice WebRTC realtime. Key API, không phải mật khẩu/phiên ChatGPT. |
| `ARK66_VOICE_MODELS` | Danh sách ID model realtime được phép | Bắt buộc cùng key realtime khi dùng Voice hai chiều. |
| `TAVILY_API_KEY` hoặc `BRAVE_API_KEY` | Secret | Research cloud/Cron dùng nguồn Web. |
| `[triggers] crons` | Cấu hình lịch Worker | Automations và auto-index; ví dụ cũ mỗi 15 phút. Không có Cron thì lưu lịch trong D1 vẫn chưa làm nó được chạy. |
| `ARK69_NOTIFY_CHANNELS` | Secret JSON | Ánh xạ kênh → webhook hoặc email, kèm owner được phép. URL webhook có token phải giữ trong secret. |
| `ARK69_RESEND_KEY` | Secret tùy chọn | Gửi email qua Resend; cần địa chỉ người gửi đã xác minh. |
| `ARK67_MCP_SERVERS` | JSON cấu hình | Các server MCP HTTPS, `users`, danh sách `tools`, trường `secret` trỏ tới tên secret. |
| `ARK67_MCP_TOKEN_<NAME>` | Secret mỗi server | Bearer token cho MCP đã cấu hình. Client hiện không có OAuth đăng nhập MCP tự động. |

Không cần tạo tất cả key trên nếu chưa bật tính năng tương ứng. Không cần Cloudflare account API token trong trình duyệt; binding được cấu hình ở môi trường chạy. Key triển khai CI là chuyện riêng với key runtime của ứng dụng.

Nguồn các tên: `ark66-worker/wrangler.example.toml:7–82`, `ark66-worker/worker.js:18–23`, `tools.js:5–12`, `mcp67.js:2–8`, `sandbox67.js:17–19`, `plus69.js:15–24`.

### MCP cần hoàn thiện gì trước khi quảng bá là chợ tích hợp

Mã hiện thực hiện initialize → tools/list → tools/call qua Streamable HTTP, có bearer secret theo server và allowlist theo user/tool. Nó chỉ kiểm tra trang tools đầu tiên; có trả `nextCursor` nhưng không tự tìm tool qua các trang. Các protocol đang nhận là `2025-11-25`, `2025-06-18`, `2025-03-26`. Chưa có OAuth discovery/refresh theo user, sampling, elicitation, hay tích hợp thư mục Marketplace hoàn chỉnh. Vì vậy thêm một tên GitHub repo vào giao diện không đủ để biến repo đó thành công cụ hoạt động.

## 4. Việc còn thiếu trong gói nguồn

1. **Build frontend phụ thuộc:** `npm run build:v67` tạo Yjs; `npm run build:v69` tạo Office/data-worker và copy SQLite WASM. Không có những asset này thì mở CRDT và xuất Office/đọc dữ liệu nhị phân sẽ báo lỗi từ chính mã UI. `ark66-worker/package.json:6–8`, `build69.mjs:4–7`, `js/ark-cloud-v67.js:31`, `js/ark-office-ui-v69.js:12`, `js/ark-data-ui-v69.js:10`.
2. **Cấu hình và xác minh hạ tầng riêng:** file Wrangler mẫu chứa placeholder, sandbox mặc định tắt, chưa có lịch Cron trong mẫu V66. Không thể bật tất cả chỉ bằng upload root Pages.
3. **Health hiện chỉ kiểm tra presence:** `worker.js:20` và `extension67.js:8` chủ yếu kiểm tra binding/secret tồn tại, một số bảng D1. Chưa kiểm tra thật request AI, Browser, Container, embedding, email. UI nên tách “đã cấu hình” và “đã kiểm tra hoạt động”.
4. **Tích hợp file bền vững:** ảnh/video/PDF nhị phân cần lớp object storage như R2, metadata/owner ở D1 và tải có kiểm tra quyền; hiện thư viện Workspace chủ yếu là text. Đây là phát triển thêm, không phải đã sẵn có.
5. **Tính nhất quán user/admin:** WebSocket chỉ dành Admin; flow người dùng dùng polling dù cả hai nhìn cùng tab. Nên sửa luồng xác thực WebSocket user nếu muốn cùng mức cộng tác.
6. **Làm rõ frontend nhiều lớp:** snapshot gốc `index.html` có 61 script src, 32 CSS link; `admin.html` có 69 script src, 47 CSS link. Tổng byte script nội bộ được tham chiếu trực tiếp lần lượt khoảng 679 KB và 670 KB, chưa gồm inline JS, phụ thuộc CDN và tải lười. Đây là kiểm kê tĩnh, không phải benchmark tải trang.

## 5. Rust nên đặt ở đâu để tăng tốc

### Hiện đã có gì

Chỉ có một file Rust: `rust/ark-perf-v58/lib.rs`, tính CRC32 với buffer 1 MiB cho đóng ZIP. `js/ark-perf-v58.js` tải `/wasm/ark-perf-v58.wasm`, kiểm ABI/test vector và benchmark có tính cả copy JS→WASM; chỉ bật khi nhanh hơn JS tối thiểu khoảng 10%. Tuy nhiên binary này chưa nằm trong ZIP, nên đường chạy bình thường sẽ rơi về JavaScript. Các `.wasm` đi kèm khác là SQLite, esbuild và Pyodide; sự hiện diện WASM không có nghĩa toàn backend viết bằng Rust.

### Thứ tự đầu tư đề nghị

| Ưu tiên | Hạng mục | Cách triển khai phù hợp | Tiêu chí đánh giá |
|---|---|---|---|
| 1 | Giảm tải giao diện và xử lý dữ liệu trên main thread | Một bộ quản lý scroll/render, tải lazy theo tab, xử lý incremental khi streaming, Web Worker cho CSV/JSON/stats. | Long task, thời gian xử lý mỗi frame, số DOM node, memory của phiên chat dài. Việc này không cần chuyển ngôn ngữ. |
| 2 | Data Analysis lớn | Đưa parse/aggregate/quantile vào worker; thử DuckDB-Wasm cho SQL phân tích; nếu workload cần native Rust, dùng Polars trong container/service. | Thời gian với CSV 1/10/50 MB, 10k/100k dòng; peak RAM, p50/p95, độ đúng kiểu số/ngày/UTF-8. |
| 3 | Xuất nhiều file/ZIP lớn | Build CRC WASM hiện có, kiểm soát ngưỡng chuyển engine; nếu bottleneck là nén, thử thư viện nén Rust/WASM streaming trong worker. | Benchmark toàn pipeline export, không chỉ CRC. Với gói nhỏ, copy/khởi tạo WASM có thể mất phần lợi ích. |
| 4 | Ingestion/RAG | Sau khi có parser tài liệu nhị phân, tối ưu chunk/tokenize/normalize/dedup CPU; batch truy vấn D1 đang chạy tuần tự. | Đo tách thời gian CPU, embedding network, D1/Vectorize. Rust không làm dịch vụ embedding bên ngoài chạy nhanh hơn. |
| 5 | Image/document transforms cục bộ | Resize, encode, xử lý ảnh/PDF hoặc parser chuyên dụng trong worker/container nếu profiler chứng minh chậm. | Chất lượng, dung lượng, RAM, ảnh hưởng main thread; giữ model API và auth ngoài phần tối ưu. |

`js/ark-data-ui-v69.js:12–15` gọi parser/stats đồng bộ trên main thread cho text; `js/ark-data-core-v69.js:8` tạo nhiều mảng theo cột và sort để tính quantile. Đây là ứng viên rõ hơn việc viết lại API router. `ark66-worker/knowledge.js:7` lấy các hit vector qua từng truy vấn D1; batch truy vấn và giảm số round-trip có thể có lợi trước Rust.

Không có benchmark end-to-end trước/sau trong cuộc rà soát này, nên không thể cam kết “nhanh hơn 5x/10x”. Tốc độ token, quota/rate limit, latency nhà cung cấp, sai phân loại ảnh/web, hay scroll sai là những vấn đề khác; đổi ngôn ngữ không tự giải quyết.

Cloudflare hỗ trợ Rust qua `workers-rs`/WASM. Giữ JS/TS cho Pages router, auth, stream và Cloudflare bindings, gọi Rust module cho đoạn CPU nặng hoặc dùng một service riêng sẽ giảm rủi ro chuyển toàn app. Giới hạn memory isolate hiện áp dụng cả JS heap và WASM, tài liệu Cloudflare ghi 128 MB; dùng Rust/WASM không vượt được giới hạn này. Nguồn chính thức: [Rust trên Workers](https://developers.cloudflare.com/workers/languages/rust/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [workers-rs](https://github.com/cloudflare/workers-rs).

## 6. GitHub phù hợp để tích hợp

Các mục dưới đây là đề xuất dựa trên cấu trúc ARK hiện có; chưa cài vào sản phẩm, chưa benchmark và chưa thay gateway. Thông tin tính năng/license đọc từ repo/tài liệu chính thức ngày 25/12/2026; cần chốt release/commit và giấy phép của dependency khi thực hiện.

| Dự án | Lợi ích với user/admin | Cách ghép vào ARK | Giấy phép và lưu ý |
|---|---|---|---|
| [TanStack Virtual](https://github.com/TanStack/virtual) | User: chat rất dài và bảng dữ liệu bớt nặng. Admin: log/usage nhiều dòng mượt hơn. | Dùng core JS/TS để chỉ render cửa sổ phần tử đang nhìn; giữ anchor theo message ID, xử lý chiều cao ảnh khi tải xong. | MIT. Đây là bước mở rộng hiệu năng sau khi sửa lỗi scroll; không thay thế logic giữ vị trí. |
| [DuckDB-Wasm](https://github.com/duckdb/duckdb-wasm) | User: SQL phân tích CSV/Parquet/JSON, nhóm/join/filter trong browser. | Tích hợp trong tab Data qua Web Worker, tự host asset, giữ đường fallback hiện có. | MIT. DuckDB là engine C++/WASM, không phải dự án Rust. Bundle/memory và cấu hình extension cần kiểm soát. |
| [Polars](https://github.com/pola-rs/polars) | User: phân tích dữ liệu lớn; Admin: tổng hợp log/usage hoặc báo cáo nhanh trong backend riêng. | Thêm Polars vào image Python đã pin hoặc service Rust/container; gửi dữ liệu theo quyền user. | MIT ở dự án chính; một số dependency có notice riêng. Native runtime hợp hơn việc nhồi toàn engine vào Pages Function. |
| [Docling](https://github.com/docling-project/docling) | User: đọc PDF scan, bảng, DOCX/PPTX để đưa vào Knowledge; Admin: ingestion tài liệu có cấu trúc. | Dịch vụ parser riêng → lưu bản gốc object storage → text/chunks vào Project/Vectorize. | Code MIT; model OCR/VLM có license riêng. Không chạy thư viện Python/ML này bằng cách import thẳng trong Pages JS. |
| [Yjs](https://github.com/yjs/yjs) | User: cùng soạn tài liệu, con trỏ, undo; Admin: theo dõi/kiểm soát tài liệu chia sẻ. | **Đã có source tích hợp**. Ưu tiên build bundle, hoàn thiện auth user WebSocket, editor rich text và snapshot/retention. | MIT. Tính năng thư viện có không đồng nghĩa ARK đã triển khai toàn bộ. |
| [Langfuse](https://github.com/langfuse/langfuse) | Admin: trace request/router/model/tool, thời gian, lỗi, chi phí, đánh giá chất lượng. User: trạng thái tác vụ dễ giải thích hơn. | Gắn instrumentation tại router, client AI và tool loop, truyền request/job ID; triển khai Langfuse riêng hoặc dùng endpoint Cloud. | Core MIT; module Enterprise như một số tính năng audit/SCIM/retention cần license thương mại. Cần lọc secret và lựa chọn dữ liệu prompt được lưu. |
| [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | User/admin: connector tiêu chuẩn, schema tools, auth và transport dễ duy trì. | Thay dần phần MCP tự viết bằng adapter SDK; vẫn giữ allowlist, quyền user, approval, logging; xử lý pagination và token theo user. | Repo hiện ghi đóng góp mới Apache-2.0, code cũ MIT. Chốt major và xem API tương ứng, không copy ví dụ v2 vào dependency v1. |
| [GitHub MCP Server](https://github.com/github/github-mcp-server) | User kỹ thuật: đọc repo/issue/PR. Admin: kiểm tra CI, phân tích lỗi, chuẩn bị bản sửa/draft PR. | Qua MCP đã cấu hình; bắt đầu quyền đọc và các repo đã cấp quyền, thêm thao tác ghi có kiểm soát. | MIT. Remote server hỗ trợ OAuth/PAT; ARK client hiện chỉ có bearer secret/allowlist nên OAuth user cần adapter bổ sung. |
| [Cloudflare Sandbox SDK](https://github.com/cloudflare/sandbox-sdk) | User: files/terminal/preview và lưu dữ liệu sandbox hoàn chỉnh hơn. Admin: quản lý phiên và chi phí cùng hạ tầng đang dùng. | Tham khảo API hiện tại để nâng lớp `SANDBOX67`, thêm file/bucket mount/backup theo tài liệu release, không thay raw container API một cách mù quáng. | Package Sandbox Apache-2.0. Source hiện tại đã đổi kiến trúc so với SDK 0.x; release hiện mô tả DO của ứng dụng tự sở hữu container. |

Ưu tiên phù hợp nhất với lỗi vừa báo: (1) instrumentation bằng request/job ID và Langfuse để thấy ý định được route đến đâu, (2) thống nhất artifact/file metadata giữa Chat và Workspace, (3) build đầy đủ Yjs/Office/data-worker đang có, (4) Docling cho đầu vào tài liệu, (5) Data Worker/DuckDB/Polars khi có workload cần. Không cần thêm một workflow engine lớn để thay Cloudflare Workflows khi flow hiện tại chưa được hoàn thiện.

## 7. Nguồn web đã đối chiếu

- TanStack Virtual repo: https://github.com/TanStack/virtual — tính độc lập framework và MIT.
- DuckDB-Wasm repo: https://github.com/duckdb/duckdb-wasm — SQL/Arrow/CSV/Parquet/JSON/WASM và MIT.
- DuckDB docs: https://duckdb.org/docs/clients/wasm/overview — xử lý browser/worker và đọc dữ liệu theo byte range tùy đường HTTP.
- Polars repo: https://github.com/pola-rs/polars — Rust engine, APIs và MIT.
- Docling repo: https://github.com/docling-project/docling — tài liệu/ingestion, MIT code và model licenses riêng.
- Yjs repo: https://github.com/yjs/yjs và LICENSE — CRDT shared types, ecosystem và MIT.
- Langfuse repo: https://github.com/langfuse/langfuse; licensing: https://github.com/langfuse/langfuse/blob/main/ee/LICENSE; hướng dẫn self-host: https://langfuse.com/faq/all/self-hosting-langfuse.
- MCP TS SDK: https://github.com/modelcontextprotocol/typescript-sdk và LICENSE — SDK và chuyển tiếp MIT/Apache-2.0.
- GitHub MCP Server: https://github.com/github/github-mcp-server — khả năng repo/issue/PR/CI, remote OAuth/PAT, MIT.
- Cloudflare Sandbox SDK: https://github.com/cloudflare/sandbox-sdk; package LICENSE: https://github.com/cloudflare/sandbox-sdk/blob/main/packages/sandbox/LICENSE.
- Cloudflare Rust: https://developers.cloudflare.com/workers/languages/rust/; Workers limits: https://developers.cloudflare.com/workers/platform/limits/.

## 8. Hướng nghiệm thu triển khai sau bản sửa

Đây là đề xuất nghiệm thu, không phải kiểm thử đã chạy trên production:

1. Pages auth và D1: mở Work/Project, tạo một file thử, lưu revision rồi đọc lại đúng user.
2. AI gateway: Work trực tiếp chạy một bước; ghi nhận model thực tế, thời gian và lỗi rõ ràng.
3. Build CI: kiểm tra mọi URL bundle Yjs, Office, data-worker và WASM trả asset đúng MIME, không phải trang HTML fallback.
4. Work nền: tạo job nhỏ, đóng tab, mở lại kiểm tra checkpoint; duyệt một tool và kiểm exit code thật.
5. Knowledge: index file nhỏ, truy vấn câu hỏi có/không có dữ kiện; sửa file và bảo đảm revision cũ không được trả.
6. Live Artifacts: hai phiên khác nhau, một read một write, thử conflict/revoke/reconnect và HTTP fallback của user.
7. Automations: chạy một lịch tới đúng kênh đã chọn, phân biệt sent/failed/uncertain, tránh gửi trùng.
8. Performance: đo p50/p95, time-to-first-token, thời gian provider, render và export riêng; chỉ chuyển module sang Rust khi số đo chứng minh lợi ích.

