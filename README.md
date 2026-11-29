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

## Deploy miễn phí lên Cloudflare Pages
Cách 1 – upload trực tiếp (không cần Git):
```powershell
npx wrangler login
npx wrangler pages deploy . --project-name=prompt-to-video
npx wrangler pages secret put ANTHROPIC_API_KEY --project-name=prompt-to-video
# (tuỳ chọn) chống người lạ dùng ké quota:
npx wrangler pages secret put ACCESS_CODE --project-name=prompt-to-video
# (tuỳ chọn) dùng model rẻ hơn:
npx wrangler pages secret put CLAUDE_MODEL --project-name=prompt-to-video
```
Sau khi đặt secret, chạy lại lệnh `deploy` một lần để áp dụng.

Cách 2 – kết nối repo GitHub/GitLab.com trong Cloudflare Dashboard → Workers & Pages → Create → Pages. Build command để trống, output directory là `/`. Thêm biến môi trường ở Settings → Variables and Secrets.
(GitLab tự host như gitlab.paptech.co không kết nối trực tiếp được, hãy dùng Cách 1 hoặc mirror sang GitHub.)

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