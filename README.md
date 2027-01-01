# Bản cập nhật V76 — sửa import trên Windows, giữ ảnh trong bài viết

Xem [README_FIX_V76.md](README_FIX_V76.md) để sửa lỗi `ERR_UNSUPPORTED_ESM_URL_SCHEME` khi chạy script ở ổ đĩa Windows và dùng lệnh deploy đúng thư mục `.ark74-dist`. V76 bao gồm các bản sửa V75/V74, không tạo file backup và không thêm migration database.

Xem [README_FIX_V75.md](README_FIX_V75.md) cho bản sửa nhận diện yêu cầu ảnh, chèn ảnh giữa nội dung, dùng lại bài/ảnh và giữ bố cục khi xuất file. V75 giữ toàn bộ phần tích hợp V74; output triển khai vẫn là `.ark74-dist`.

Xem [README_FIX_V74.md](README_FIX_V74.md) cho bản sửa Chat, tích hợp repo, đồng bộ, toast, key/binding và cách build/triển khai. Quy trình V74 dùng output `.ark74-dist`; hướng dẫn deploy gốc dự án trong tài liệu cũ phía dưới đã được thay thế.

> **Cập nhật V73 (25/12/2026):** hướng dẫn bản sửa Chat/tạo ảnh/xuất file/cuộn ở [README_FIX_V73.md](README_FIX_V73.md); cấu hình Workspace và lộ trình Rust/GitHub ở [báo cáo V73](docs/ARK_AI_V73_REPORT.md). Phần README phía dưới là tài liệu nền của các phiên bản trước.

# Prompt → Video & Code

Web app có 4 chế độ:
- **Chat**: hỏi đáp nhiều lượt, có nhớ ngữ cảnh, chọn vai trò/giọng điệu.
- **Ảnh**: Claude vẽ ảnh vector SVG (2D hoặc kiểu 3D bằng đổ bóng), tải SVG/PNG.
- **Video**: nhập mô tả → Claude viết kịch bản chuyển động (JSON) → trình duyệt dựng bằng Canvas → xuất `.webm`.
- **Code**: nhập yêu cầu (và ngôn ngữ/công nghệ nếu muốn) → Claude viết code nhiều file → xem theo tab, sao chép, tải từng file hoặc tải `.zip`.

## Đính kèm file (mọi chế độ)
Tải lên, kéo thả hoặc dán (Ctrl + V) tối đa 10 file: ảnh/ảnh chụp màn hình (tự thu nhỏ ≤1600px), PDF, và file văn bản/code/CSV/JSON/log… (docx, xlsx: lưu thành PDF hoặc CSV trước). PDF chỉ đọc được với `API_FORMAT=anthropic`.

## Video 2D & 3D
Ô "Loại/phong cách video" vừa chọn sẵn vừa tự nhập. Chọn có chữ "3D" thì kịch bản có thêm phần tử `mesh` (box, sphere, torus, cone, cylinder, icosahedron) dựng bằng Three.js (tải từ cdnjs) rồi ghép vào canvas nên vẫn xuất được `.webm`.

## Giao diện
- Chế độ sáng/tối (nút ở góc trên phải, tự theo hệ thống ở lần đầu).
- Gợi ý nhanh dưới ô nhập; `Ctrl + Enter` để tạo.
- Timeline: bấm vào từng cảnh để nhảy tới cảnh đó. Khi xuất video, khung ngắm hiện đèn "Đang ghi".
- Font Be Vietnam Pro và JetBrains Mono tải từ Google Fonts; mất mạng thì tự dùng font hệ thống.

## Các file có thể xuất
| Chế độ | File | Cách |
|---|---|---|
| Video | `.webm` (hoặc `.mp4` nếu trình duyệt hỗ trợ) | nút "Xuất video" |
| Video | `kich-ban-*.json` | nút "Tải kịch bản"; mở lại bằng "Mở kịch bản" mà không tốn token |
| Code | từng file nguồn | nút "Tải file này" |
| Code | `code-claude.zip` | nút "Tải tất cả" (ZIP tạo ngay trên trình duyệt) |

> Lưu ý: Claude API không sinh pixel video trực tiếp. Dự án này cho Claude đóng vai đạo diễn (chữ, emoji, hình khối, hoạt ảnh, chuyển cảnh), phù hợp video giới thiệu, thông báo, slide chuyển động, mạng xã hội.

## Cấu trúc
```
index.html                 # giao diện + trình dựng video (Canvas + MediaRecorder)
functions/api/generate.js  # backend serverless, giữ API key an toàn, gọi Claude
.dev.vars.example          # mẫu biến môi trường khi chạy local
```

## Chạy local (Windows PowerShell)
```powershell
copy .dev.vars.example .dev.vars     # rồi sửa ANTHROPIC_API_KEY
npx wrangler pages dev .
# mở http://localhost:8788
```

## Triển khai lên Cloudflare Pages

Chạy `python FIX_ARK_FULL_V76.py` tại thư mục dự án. Sau khi source, build và toàn bộ kiểm thử hoàn tất, deploy bằng Wrangler đã cài trong dự án:

```powershell
npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=production
```

Lệnh sử dụng `.ark74-dist`, gồm tài nguyên công khai và Pages Functions đã build. `production` là nhánh trong log triển khai hiện tại; nếu dự án Pages đặt nhánh production khác thì dùng đúng tên đó. Không thêm dấu `.` vào lệnh trên. Giữ API key/binding hiện có; hướng dẫn cấu hình dịch vụ nằm trong [README_FIX_V74.md](README_FIX_V74.md).

Nếu dùng CI, chạy bước cài dependency/build/test tương ứng và đặt output là `.ark74-dist`; xem quy trình đầy đủ trong [README_FIX_V76.md](README_FIX_V76.md).

## Dùng gateway / API trung gian (base URL tuỳ chỉnh)
Đặt thêm các biến môi trường (xem `.dev.vars.example`):

| Biến | Ví dụ | Ý nghĩa |
|---|---|---|
| `ANTHROPIC_API_KEY` | key do gateway cấp | luôn đặt dạng **secret**, không ghi vào code |
| `API_BASE_URL` | `https://api.xah.io/v1` | mặc định `https://api.anthropic.com/v1` |
| `API_FORMAT` | `anthropic` hoặc `openai` | `anthropic` gọi `{base}/messages`; `openai` gọi `{base}/chat/completions` |
| `CLAUDE_MODEL` | `claude-opus-4.6` | đúng tên model mà gateway liệt kê |

Thử `anthropic` trước; nếu gateway báo 404/401 hoặc sai định dạng thì đổi sang `openai`.
Lên Cloudflare: `npx wrangler pages secret put API_BASE_URL --project-name=prompt-to-video` (tương tự với các biến còn lại), rồi deploy lại.

## Khoá truy cập bằng mật khẩu
Đặt biến `SITE_PASSWORD` thì cả trang lẫn `/api` bị khoá: ai vào cũng thấy màn hình nhập mật khẩu trước (ghi nhớ 30 ngày trên trình duyệt đó). Không đặt thì trang mở tự do.
```powershell
npx wrangler pages secret put SITE_PASSWORD --project-name=prompt-to-video
npx wrangler pages deploy . --project-name=prompt-to-video
```
Chạy local: thêm `SITE_PASSWORD=...` vào `.dev.vars` (trên http://localhost cookie `Secure` có thể không lưu, chỉ cần để trống khi test local). Đổi mật khẩu sẽ đăng xuất mọi người. `ACCESS_CODE` cũ vẫn dùng được như lớp thứ hai nhưng thường không cần nữa.

## Chi phí
- Hosting Cloudflare Pages + Functions: gói Free (100.000 request/ngày).
- Claude API: tính theo token. Video khoảng vài nghìn token; chế độ Code mặc định tối đa 8.000 token đầu ra mỗi lần (chỉnh bằng `MAX_TOKENS_CODE`, video bằng `MAX_TOKENS_VIDEO`). Đây là khoản duy nhất không miễn phí; đặt `ACCESS_CODE` và giới hạn chi tiêu trong Anthropic Console.

## Mở rộng
- Thêm giọng đọc: dùng Web Speech API (`speechSynthesis`) hoặc TTS ngoài, trộn audio vào `captureStream`.
- Xuất MP4: chạy `ffmpeg.wasm` trên file webm.
- Thêm loại element mới (ảnh, biểu đồ) trong `drawElement()` và cập nhật `SYSTEM_PROMPT`.
