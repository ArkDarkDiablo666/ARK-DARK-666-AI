# ARK AI V76 — sửa lỗi import Windows

V76 giữ phần tạo ảnh/chèn ảnh/xuất file V75 và các tích hợp V74. Bản sửa này giải quyết lỗi trong log Windows: `ERR_UNSUPPORTED_ESM_URL_SCHEME`, `Received protocol 'f:'`, ở `scripts/data_v74_test.mjs`.

## Nguyên nhân và thay đổi

`require.resolve()` trả đường dẫn hệ điều hành. Trên Windows, truyền trực tiếp đường dẫn như `F:\...` vào `import()` khiến Node hiểu ký tự ổ đĩa là giao thức URL. Hai module `hyparquet` và `hyparquet-compressors` được đổi sang `pathToFileURL(require.resolve(...)).href` trước khi import.

Giữ nguyên kiểm thử đọc Parquet ZSTD, DuckDB-Wasm và toàn bộ suite Chat/Workspace. Thêm kiểm tra hồi quy cho đường dẫn Windows và ký tự cần mã hóa URL. Không bỏ test để báo hoàn tất.

## Chạy một script

Đặt `FIX_ARK_FULL_V76.py` vào thư mục ARK AI rồi chạy:

```powershell
python FIX_ARK_FULL_V76.py
```

Script tự nhận thư mục dự án, kiểm tra xung đột, cập nhật source, cài dependency, build và kiểm thử. Hỗ trợ bản gốc/V73/V74/V75, kể cả V75 đã cập nhật source và build nhưng dừng ở test như log hiện tại. Chạy lại không chèn trùng code. Không tạo `.bak`, `.backup` hoặc thư mục backup; giữ `.env`, `.dev.vars`, `.git` và chỉnh sửa riêng không xung đột.

Node 24.18.0 trong log đáp ứng yêu cầu của dự án. Lỗi này được sửa trong code import, không cần đổi ổ đĩa hoặc cài lại Node. Nếu thiếu Node phù hợp, script vẫn dùng cơ chế Node portable của V74.

## Deploy đúng output

Chờ dòng `HOÀN TẤT SOURCE + BUILD + KIỂM TRA` rồi chạy:

```powershell
npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=production
```

Lệnh gọi Wrangler được chốt trong `ark66-worker/node_modules` và deploy `.ark74-dist`. Không thêm dấu `.` hoặc đường dẫn thư mục khác vào lệnh này. `production` là nhánh thấy trong log; nếu production branch trên Pages được đặt tên khác thì dùng đúng tên đó.

Log cũ đã dùng `npx wrangler pages deploy .`, nghĩa là chọn thư mục gốc. Bản build được chuẩn bị để triển khai từ `.ark74-dist`, nơi đã giới hạn tài nguyên công khai và có Pages Functions đã biên dịch. Tên output được giữ từ V74 để tương thích pipeline.

Cảnh báo `wrangler.jsonc` thiếu `pages_build_output_dir` trong log cho biết Wrangler đã bỏ qua file cấu hình đó. V76 không tự đổi cấu hình Worker/Pages hoặc binding của bạn. Nếu đang dùng cấu hình dashboard như lần deploy trong log, tiếp tục dùng cấu hình đó. Chỉ thêm cấu hình Pages vào file khi đã đối chiếu đủ binding/vars của dự án.

Không thêm migration D1, API key hoặc dịch vụ mới cho bản sửa Windows này. Không cần deploy lại Cloud Worker riêng vì V76 không thay mã Cloud Worker. Các cấu hình V74 hiện có vẫn được giữ.

## Kiểm thử riêng nếu cần

```powershell
node scripts/test-windows-imports-v76.mjs
node scripts/data_v74_test.mjs
npm --prefix ark66-worker run test:v76
```

Các bài test sử dụng Node và fixture đã định nghĩa; không gọi provider ảnh, deploy cloud hoặc dùng khóa người dùng. Kiểm tra đường dẫn Windows bằng API Node không thay thế việc chạy native Windows; log của người dùng là bằng chứng tái hiện lỗi ban đầu trên Windows.

Nếu CI đã có bước cài dependency, có thể dùng các lệnh hiện có:

```bash
npm --prefix ark66-worker install --ignore-scripts --no-audit --no-fund
npm --prefix ark66-worker run build:all
npm --prefix ark66-worker run test:v76
```

Sau đó triển khai `.ark74-dist`. Hướng dẫn dùng ảnh trong Chat nằm trong `README_FIX_V75.md`; cấu hình Workspace và dịch vụ nằm trong `README_FIX_V74.md`.
