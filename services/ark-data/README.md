# ARK Data V74 · DuckDB, Polars và Docling

Bản này có các đường xử lý thật, cùng giao diện/thông báo/auth/Project của ARK AI. Không có tài khoản hoặc API key của bên thứ ba được hard-code.

## Những thao tác đã nối

| Nơi dùng | Thao tác | Nơi xử lý / dữ liệu gửi đi |
|---|---|---|
| Data → Đọc file / dữ liệu dán | CSV/TSV/JSON/JSONL, thống kê, OLS, xuất CSV/JSON | Web Worker cục bộ; không gửi file lên server |
| Data → SQL | DuckDB-Wasm cho bảng hiện tại; SQL.js cho SQLite gốc | WASM trong trình duyệt; SELECT/WITH, chặn external access và tự tải extension |
| Data → Xem dữ liệu | Toàn bộ bảng cuộn bằng TanStack Virtual; phân trang dự phòng | DOM chỉ dựng các dòng cần xem |
| Data → Polars | Thống kê toàn bộ file; group-by count/sum/mean/min/max | Chỉ file user đã duyệt gửi qua Pages bridge đến service do Admin cấu hình |
| Data → Polars → Nạp kết quả / Tải | Nạp tối đa 1.000 dòng kết quả vào Data, tải CSV preview hoặc JSON gồm thống kê toàn bộ | Có số dòng nguồn/kết quả/xem trước và cờ `truncated`; không gọi AI |
| Knowledge → Docling | PDF, DOCX/PPTX/XLSX và ảnh → Markdown; OCR Tesseract tiếng Việt/Anh tùy chọn | Service chuyển đổi file tạm; không nhận URL từ user |
| Knowledge → Lưu vào Project | Chia Markdown thành phần ≤58.000 ký tự; lưu qua API V65 | Project đã chọn ở Auto Index, luôn kiểm tra owner bằng phiên hiện có |
| Knowledge → Lập chỉ mục ngay | Dùng `rag-index` hiện có cho từng phần đã lưu | Workers AI + Vectorize hiện có; có lựa chọn và xác nhận riêng |

OCR PDF scan/ảnh có checkbox riêng, mặc định tắt. Khi bật dùng Tesseract CLI `eng` + `vie` tại service; không gửi tới nhà cung cấp OCR ngoài. Polars không chạy mã Python hoặc SQL user cung cấp. Docling không bật remote services, plugin ngoài hay fetch tài nguyên nhúng. OCR có thể lâu hơn và lỗi nhận dạng vẫn cần người dùng kiểm tra. Tác vụ bị giới hạn 90 giây và chạy trong process riêng; file tạm được xóa sau khi process kết thúc. Nút Hủy chờ dừng chờ ở trình duyệt, không hứa đã dừng tác vụ HTTP tại server.

## Build assets Data

Trong `ark66-worker`, dùng lệnh build V74 của gói tổng. Các dependency trực tiếp được pin:

- `@duckdb/duckdb-wasm@1.33.1-dev57.0`: đây là tag `latest` thực trên npm tại thời điểm kiểm tra 25/12/2026; tên chứa `dev` do cách upstream phát hành.
- `hyparquet-compressors@1.1.5`: thêm ZSTD/GZIP/Brotli/LZ4 cho Parquet browser; dùng `asyncBufferFromBlob`, không dùng API filesystem Node.
- `apache-arrow@17.0.0`: cùng major với dependency của DuckDB này.
- `@tanstack/virtual-core`: phiên bản trong lockfile V74 do module virtual table quản lý.

Worker entry vẫn là `data-entry69.js` và output `/vendor/ark69/data-worker.js`. Build V74 phải tạo:

```
/vendor/ark74/duckdb-browser-mvp.worker.js
/vendor/ark74/duckdb-browser-eh.worker.js
/vendor/ark74/duckdb-mvp.wasm.gz
/vendor/ark74/duckdb-eh.wasm.gz
```

Hai file WASM được gzip lúc build để đáp ứng giới hạn kích thước asset Pages; client dùng `DecompressionStream('gzip')` và Blob URL. **Không đặt `Content-Encoding: gzip` cho các file `.wasm.gz` này** vì trình duyệt phải nhận bytes gzip nguyên gốc. Giữ MIME `.gz` mặc định hoặc `application/gzip`. Runtime cần Web Workers, WebAssembly, Blob URL, DecompressionStream; browser không hỗ trợ nhận thông báo rõ. Không cần SharedArrayBuffer/COOP/COEP cho bundle đơn luồng đang dùng.

`ark-workspace-v65.html` cần nạp module `/js/ark-data-services-v74.js?v=74` sau các script base workspace. Module tự gắn Docling vào Knowledge; Polars được Data module gắn khi người dùng mở Data. V74 vẫn dùng CSS component/biến màu và toast chung.

## Chạy service tùy chọn

Service là container Python, **không chạy trong Cloudflare Pages/Worker**. Deploy riêng trên máy có Docker; đặt HTTPS reverse proxy hoặc tunnel do Admin quản lý trỏ vào `127.0.0.1:8740`. Service bắt buộc Bearer token cả `/health`, không bật CORS công khai và không nhận URL đích từ frontend.

Đặt `ARK74_DATA_SERVICE_TOKEN` bằng secret manager hoặc biến môi trường riêng, ít nhất 32 ký tự ngẫu nhiên. Không ghi token vào file source, git, screenshot hoặc log. Từ thư mục này:

```bash
docker compose build
docker compose up -d data
```

`constraints-cpu.txt` pin PyTorch `2.16.0+cpu` và torchvision `0.29.2+cpu` từ index chính thức của PyTorch, tránh tải CUDA vào container CPU. Requirements trực tiếp: FastAPI 0.168.4, uvicorn 0.58.0, python-multipart 0.0.37, Polars 2.2.0, Docling 2.159.2. Dependency chuyển tiếp do pip giải trong phạm vi constraints; không tuyên bố đây là lockfile hash của toàn bộ hệ Python.

DOCX/PPTX/XLSX dùng parser của Docling. Docker cài `tesseract-ocr`, `tesseract-ocr-eng`, `tesseract-ocr-vie`; ảnh hoặc PDF scan cần chọn OCR ở UI. Với PDF/ảnh, chuẩn bị model cache một lần khi có mạng:

```bash
docker compose --profile setup run --rm models
```

Model cache nằm ở Docker volume `models`, mount read-only vào service. Runtime dùng `HF_HUB_OFFLINE=1`; thiếu model phải chuẩn bị lại bằng profile setup, không âm thầm tải trong request. Profile setup chỉ tải `layout` và `tableformer`, khớp layout Heron và TableFormer ACCURATE mặc định đã đọc từ Docling 2.159.2; không tải thêm OCR/VLM/ASR. Tesseract dùng gói eng/vie từ apt. Dung lượng model vẫn phụ thuộc upstream; kiểm tra giấy phép model trước khi phân phối lại. Mã Docling MIT và model weights có thể có giấy phép riêng.

Cấu hình ở **Cloudflare Pages**, nơi route `/api/ark-data-v74` chạy:

| Biến | Kiểu / ý nghĩa |
|---|---|
| `ARK74_DATA_SERVICE_URL` | URL HTTPS gốc của service, có thể chứa prefix path. Không chứa credentials, query hoặc fragment. |
| `ARK74_DATA_SERVICE_TOKEN` | Secret giống token container; không phải OpenAI key, không đưa ra trình duyệt. |
| `GOOGLE_CLIENT_ID` | Dùng auth Google hiện có cho user. |
| `ADMIN_EMAILS` + binding D1/session hiện có | Dùng phiên Admin hiện có; service không có cơ chế login riêng cho user. |

Knowledge cần bindings D1/Workers AI/Vectorize hiện có nếu muốn lưu/index. Chuyển đổi, tải Markdown, phân tích Polars không cần gọi model trả phí. Nếu không đặt service URL/token, SQL cục bộ và các tab cũ vẫn hoạt động; nút service trả trạng thái chưa cấu hình.

Sau deploy, mở Knowledge hoặc Data → **Kiểm tra service**. Trạng thái `modelCachePresent` chỉ xác nhận thư mục model có dữ liệu, không xác nhận mọi model đã đủ hoặc một PDF cụ thể sẽ thành công. Health còn trả `ocr` và `ocrLanguages`; `ocr=true` nghĩa Tesseract CLI nhận đủ eng/vie, chưa chứng minh model cache hoàn chỉnh. Chuyển thử file nhỏ để kiểm tra model thực tế.

## Giới hạn và dữ liệu

- Browser: 50 MB/file, văn bản tối đa 12 triệu ký tự, 100.000 dòng, 150 cột. Thời gian chờ Worker 90 giây. SQL dùng bảng `data` hiện tại; kết quả query trở thành bảng hiện tại. SQLite vẫn query database gốc được chọn.
- Service: 20 MB/file, 100.000 dòng, 150 cột; tối đa 1.000 dòng preview. Thống kê luôn tính trên toàn bộ số dòng được nhận. File quá giới hạn bị từ chối, không cắt file rồi báo đã phân tích toàn bộ.
- Docling: 50 trang PDF; ảnh PNG/JPG/JPEG/TIF/TIFF một khung, tối đa 16 triệu pixel; tối đa 1 triệu ký tự Markdown; Office ZIP tối đa 100 MB giải nén và 30 MB/thành phần. Kết quả `partial_success` luôn báo cần kiểm tra.
- Project: 100 file/project theo V65; kiểm tra chỗ trống trước khi lưu. Import dở giữ các phần đã lưu; thử lại cùng nội dung/Project trong phiên sẽ tiếp tục, không tạo lại các phần đã thành công. Auto Index có thể chạy theo cấu hình Project dù không chọn index ngay.
- Service dùng tối đa hai process một lúc; compose mặc định 2 CPU, 4 GB RAM, thư mục tạm 256 MB, user không phải root. Cần điều chỉnh tài nguyên theo tài liệu thực tế. Không bảo đảm một file giới hạn lớn luôn xử lý xong trong 90 giây.
- Thống kê browser suy luận số từ văn bản; SQL/JSON chuyển số nguyên vượt độ chính xác JS sang chuỗi. Polars có kiểu riêng (được trả trong báo cáo), nên dtype/missing của file nguồn có thể khác với bảng browser đã chuẩn hóa.

## Kiểm thử

Tại root repo, sau cài dependency npm:

```bash
node scripts/data_v74_test.mjs
```

Suite Node chạy parser/bounds/query guard/chunk Markdown/Pages bridge và **DuckDB-Wasm thật** qua binding Node, Arrow → SQL SUM/GROUP BY/CTE, kiểm tra external access tắt. Đây không phải browser E2E.

Tại `services/ark-data`, môi trường Python có requirements và công cụ test HTTP:

```bash
python test_service.py
```

Suite Python chạy **Polars thật** trên CSV/JSON/JSONL/Parquet và FastAPI + subprocess thật, lỗi input/auth/disabled; phần Docling adapter được mock để kiểm tra contract/limits/status mà không tải model. TestClient cần `httpx` hoặc `httpx2` tương thích Starlette, không phải dependency runtime của service. Suite đã có thêm contract OCR: opt-in, eng/vie, full-page OCR, không remote service, ảnh phải bật OCR và giới hạn pixel. Không dùng mock để tuyên bố OCR/PDF model conversion đã chạy trực tiếp.

Trong môi trường đầy đủ dependencies, suite Office thực:

```bash
python test_docling_actual.py
```

Đã chạy Docling 2.159.2 thật với DOCX tiếng Việt có bảng, PPTX, XLSX và endpoint upload DOCX → subprocess → Markdown. Suite bật `HF_HUB_OFFLINE=1`; PDF thiếu cache báo lỗi đúng. 5/5 test này không tải model hoặc gọi AI/provider. OCR/PDF có model cache chưa được chạy end-to-end trong môi trường kiểm thử này.

## Nguồn API và giấy phép

- DuckDB-Wasm (MIT): https://github.com/duckdb/duckdb-wasm · https://duckdb.org/docs/1.4/clients/wasm/instantiation
- Apache Arrow (Apache-2.0): https://github.com/apache/arrow
- Polars (MIT): https://github.com/pola-rs/polars · https://docs.pola.rs/api/python/stable/reference/io.html
- Docling (MIT code, kiểm tra model riêng): https://github.com/docling-project/docling · https://docling-project.github.io/docling/reference/document_converter/
- Docling CPU installation: https://docling-project.github.io/docling/getting_started/installation/
- FastAPI: https://github.com/fastapi/fastapi
