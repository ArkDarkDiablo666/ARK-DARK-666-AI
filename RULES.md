# RULES.md — Quy tắc code cho ARK AI

File này là "luật chung" để người hoặc AI sửa/nối code sau này luôn đúng khuôn. Khi đổi cấu trúc, hãy cập nhật file này trước.
Bước review tự động (`lib/gen/review.js`) chấm code theo đúng checklist ở mục 6.

## 1. Cấu trúc

```
index.html              Khung HTML. Không viết CSS/JS dài ở đây.
css/*.css               Mỗi file một khối giao diện (base, toast, studio, features...).
js/*.js                 Mỗi file một tác vụ hoặc một mảng chức năng (xem mục 3).
functions/api/generate.js   CHỈ là router: kiểm tra đăng nhập, đọc body, chọn model, gọi module tác vụ.
lib/auth.js, lib/usage.js   Đăng nhập Google, đếm token và chi phí.
lib/gen/<tác vụ>.js     Logic từng tác vụ phía server (chat, code, image, ui, video, site, studio, review).
lib/gen/<dùng chung>.js common, models, client, agent, web, context, research, design-craft.
```

- Mọi file trong `functions/` tự thành một URL. Vì vậy module KHÔNG đặt trong `functions/`, chỉ đặt ở `lib/`.
- `generate.js` không chứa prompt hay logic tác vụ. Thêm tính năng thì thêm module, rồi thêm đúng một dòng route.

## 2. Server (lib/gen)

- Một tác vụ = một file. Prompt của tác vụ nằm cùng file với hàm dùng nó.
- Chỉ `export` những gì file khác cần. Phụ thuộc chỉ đi theo hướng: tác vụ → dùng chung (`common`, `models`, `client`, `context`) → `auth`/`usage`. Dùng chung không import ngược về tác vụ.
- Gọi AI luôn qua `callClaude` hoặc `agentStream`, không `fetch` thẳng nhà cung cấp, để chi phí và thử lại model luôn được tính.
- Mọi đầu vào từ người dùng phải cắt độ dài và ép kiểu ở router trước khi vào module.
- Lỗi trả về dạng `json({ error, detail }, status)`. Không ném lỗi trần ra ngoài.
- Biến môi trường mới: ghi vào khối chú thích đầu `generate.js` (tên, ý nghĩa, mặc định) và vào `RULES.md` mục 7.

## 3. Giao diện (js/, css/)

- `js/*.js` là script thường, KHÔNG phải module: chúng dùng chung phạm vi toàn cục, nạp theo thứ tự trong `index.html`.
- Quy tắc thứ tự nạp: một câu lệnh chạy ngay lúc nạp (gọi hàm, `addEventListener(..., tênHàm)`) chỉ được dùng hàm/biến ở file đã nạp trước. Cần hàm ở file sau thì bọc `(e) => tênHàm(e)`. Sau khi đổi thứ tự hoặc thêm file, chạy lại trang và xem Console không có lỗi.
- Tên file theo tác vụ: `code-mode.js`, `image-mode.js`, `film.js`, `figma-*.js`, `chat-*.js`, `site-builder.js`. Thêm tab mới: tạo `js/<tab>.js`, thêm nút chế độ, thêm khối CSS và màu `--accent` cho `data-mode` tương ứng.
- Màu: dùng biến CSS (`--accent`, `--surface`, `--line`...). Không gán mã màu cứng cho thành phần theo tab. Mọi ô chọn (`checkbox`, `radio`) đã tự theo `--accent` ở `css/features.css`; không đặt `accent-color` riêng.
- Văn bản do AI trả về luôn gán bằng `textContent`, không dùng `innerHTML` (tránh XSS).
- Lưu cục bộ: bọc `localStorage` bằng `try/catch`. Khoá mới đặt tiền tố `ark_`.

## 4. Phong cách

- Chú thích và chuỗi hiển thị bằng tiếng Việt có dấu đầy đủ; tên biến và hàm bằng tiếng Anh ngắn gọn.
- Chú thích giải thích LÝ DO, không lặp lại điều code đã nói.
- Hàm làm một việc; trên khoảng 60 dòng thì cân nhắc tách. Không dùng "số ma thuật": đặt hằng số có tên.
- Không để lộ khoá/bí mật trong code hay log. Khoá chỉ nằm ở biến môi trường (secret).

## 5. Tự nâng cấp

a) Báo model/thư viện mới
- Model: `js/model-picker.js` nhớ lần đầu thấy mỗi model (`ark_models_seen`). Model mới xuất hiện sau lần đầu hiện nhãn "Mới" 7 ngày và một thông báo.
- Thư viện: mục "Nên cân nhắc nâng cấp" trong bước review nêu thư viện/API đã cũ. Khi thêm thư viện, ghi rõ phiên bản và lý do.

b) File quy tắc chung: chính là file này. Khi AI hoặc người sửa code, đọc file này trước; khi thêm quy ước mới, bổ sung vào đây.

c) Tự review khi đưa code vào
- Tab Code: sau khi sinh xong tự gọi `mode: "review"` (tắt/bật bằng ô "Tự review code sau khi sinh"; có nút "Review code" để chạy tay).
- Dùng model rẻ qua `MODEL_REVIEW`. Kết quả gồm điểm, vấn đề theo mức độ, gợi ý cải tiến và gợi ý nâng cấp.
- Khi sửa repo bằng AI: yêu cầu AI tự chạy checklist mục 6 trước khi đưa kết quả.

## 6. Checklist trước khi gộp

1. Chạy được: import/phụ thuộc đủ, đúng tên hàm, lệnh chạy khớp cấu trúc file, Console không lỗi lúc nạp trang.
2. Bảo mật: không lộ khoá, kiểm tra đầu vào, không `innerHTML` với dữ liệu ngoài, route có xác thực khi `REQUIRE_LOGIN=1`.
3. Xử lý lỗi: lỗi mạng/IO được bắt, có trạng thái rỗng/đang tải/lỗi, mọi promise được `await` hoặc `.catch`.
4. Chất lượng: không lặp code, tên rõ nghĩa, hằng số có tên, chú thích ở chỗ khó.
5. Hiệu năng và truy cập: không tải thừa, có nhãn cho ô nhập, tương phản đủ, dùng được trên điện thoại.
6. Hiện đại hoá: thư viện/API không bị loại bỏ; có lựa chọn mới tốt hơn thì ghi chú.
7. Cập nhật tài liệu: biến môi trường mới và quy ước mới đã ghi vào file này.

## 7. Biến môi trường thêm trong đợt tách file

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `MODEL_REVIEW` | Model dùng để review code (nên chọn model nhỏ, rẻ) | `MODEL_ROUTE`, rồi model chat |
| `MAX_TOKENS_REVIEW` | Trần token cho một lần review | 1500 |
| `TAVILY_API_KEY` / `BRAVE_API_KEY` | Khoá tìm web, dùng cho Chat và agent tham khảo thiết kế | trống = tắt |
| `RESEARCH_TTL_MIN` | Phút nhớ kết quả tham khảo theo chủ đề | 30 |
| `RESEARCH_READ` | Số trang đọc sâu mỗi lần tham khảo (0 đến 3) | 2 |

Các biến cũ (`CLAUDE_MODEL`, `MODEL_*`, `MAX_TOKENS_*`, `PRICE_JSON`, `USD_VND`...) giữ nguyên, xem khối chú thích đầu `functions/api/generate.js`.
