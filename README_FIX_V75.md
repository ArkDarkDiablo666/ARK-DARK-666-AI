# ARK AI V75 — ảnh thật nằm trong bài viết

Bản V75 sửa luồng Chat từ nhận diện yêu cầu, lấy lại bài cũ, gọi model ảnh đến hiển thị và xuất file. Giữ các tích hợp V74, thiết kế/theme và toast hiện có. Không thay gateway, secret hoặc cấu hình Cloudflare thật.

## Chạy một script

Đặt `FIX_ARK_FULL_V75.py` tại thư mục gốc dự án rồi chạy:

```powershell
python FIX_ARK_FULL_V75.py
```

Script tự nhận thư mục dự án, kiểm tra xung đột trước khi ghi, cài dependency, build và kiểm thử. Hỗ trợ bản ZIP gốc, V73 và V74 đã phát hành. Chạy lại không chèn trùng code; giữ chỉnh sửa riêng không xung đột. Không tạo `.bak`, `.backup` hoặc thư mục backup, không sửa `.env`, `.dev.vars` hoặc `.git`. Không tự deploy production.

Cần Python 3.10 trở lên. Nếu thiếu Node phù hợp, dùng Node 24.24.0 portable chính thức trong `.ark74-tools`; không đổi Node toàn hệ thống. Cần Internet khi tải Node hoặc dependency. Các tùy chọn `--check`, `--skip-install`, `--start-services` giữ hành vi như V74.

## Những điểm sửa

- Nhận đúng “chèn/đưa/gắn/thêm ảnh vào bài”, “với hình ảnh minh họa”, “tôi muốn một bài viết…”. “Đừng chỉ viết prompt” không còn tắt yêu cầu ảnh; “không SVG” không bật SVG. Giữ yêu cầu chỉ viết prompt, không dùng ảnh hoặc viết code riêng.
- Ảnh thật được đặt giữa các khối nội dung thay vì luôn nối gallery sau toàn bộ bài. Cùng bố cục dùng cho Chat và xuất file.
- Yêu cầu thêm ảnh vào bài trước lấy lại bài thực và brief gốc, bỏ qua câu trả lời chỉ hướng dẫn prompt, từ chối tạo ảnh hoặc đề xuất HTML như ảnh chụp lỗi.
- Ảnh bổ sung kế thừa tỷ lệ đã yêu cầu. Tỷ lệ mới ở lượt hiện tại được ưu tiên và lưu cho các lần chèn sau.
- Model văn bản viết bài; công cụ ảnh sinh ảnh riêng. Nếu model trả prompt/HTML thay bài, có tối đa một lượt sửa nội dung cùng model. Nếu vẫn sai, báo phần bài chưa hoàn tất và giữ ảnh thực đã tạo.
- Khi chỉ yêu cầu chèn ảnh đã tạo hoặc ảnh đính kèm, tái sử dụng bytes ảnh; không tự tạo ảnh mới tính phí. Thiếu ảnh/bài được tham chiếu thì báo rõ.
- Model ảnh đã chọn không còn trong danh sách sẽ báo lỗi, không tự đổi model. Thiếu model ảnh thật thì báo thiếu cấu hình, không thay bằng SVG trừ khi yêu cầu SVG.
- Client thiếu module dừng trước khi gọi model. Backend nhận yêu cầu ảnh nhưng thiếu handshake công cụ trả `CHAT_IMAGE_PIPELINE_REQUIRED` thay cho prompt/HTML. Client không retry nhiều model cho lỗi này.

## Cách dùng trong Chat

Bài mới:

> Viết bài marketing Bado Retail và chèn 2 ảnh minh họa trực tiếp vào từng phần, tông xanh dương và trắng, tỷ lệ 16:9, không dùng logo giả. Không chỉ đưa prompt.

Bổ sung vào bài cũ:

> Chèn 2 ảnh trực tiếp vào bài viết ở trên, giữ nguyên nội dung.

Dùng ảnh có sẵn:

> Chèn những ảnh vừa tạo vào bài ở trên, không tạo ảnh mới.

Model có thể đặt `[[ARK_IMAGE_1]]` đến `[[ARK_IMAGE_8]]` để chỉ vị trí; đó không phải URL hoặc kết quả ảnh. Frontend bỏ marker ngoài khối code rồi gắn ảnh đã tạo. Nếu không có marker, dùng ranh giới đoạn/mục. Metadata bố cục được kiểm tra theo ID ảnh và ranh giới khối; không chèn HTML tùy ý từ model.

Ảnh hoàn tất hiển thị dần trong bài. Lỗi/hủy giữ nội dung và ảnh hoàn thành, không báo đủ ảnh khi chưa xong. Dùng toast và cơ chế giữ vị trí cuộn hiện có.

## File và lưu trữ

- ZIP chứa ảnh thật và bài HTML/Markdown liên kết đúng vị trí.
- HTML và DOCX nhúng ảnh theo thứ tự bài.
- Markdown đơn dùng data URI để giữ một file. Một số trình đọc Markdown không hiển thị kiểu ảnh này; khi đó dùng HTML/DOCX hoặc giải nén ZIP.
- TXT là văn bản, chỉ có nhãn ảnh ở vị trí tương ứng.
- Thiếu bytes ảnh sẽ báo lỗi khi xuất, không tạo gói tưởng như đầy đủ.

Giới hạn: 8 ảnh mỗi bài trả lời, 32 MiB mỗi ảnh, gói xuất tối đa 64 MiB. Bytes ảnh lưu ở IndexedDB của thiết bị tạo ảnh. Đồng bộ metadata hội thoại chưa tự chuyển bytes ảnh sang thiết bị khác.

## Deploy sau khi script hoàn tất

Nếu đã deploy V74 đầy đủ, sửa Chat V75 chỉ cần deploy lại Pages. Không thêm migration D1 hoặc binding mới cho lần sửa ảnh này.

```powershell
npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=main
```

`main` phải là nhánh production thực; thay bằng nhánh đang dùng nếu khác. Lệnh dùng `.ark74-dist`, giữ tên output V74 để tương thích quy trình hiện có, bao gồm frontend và Pages Functions. Không deploy thư mục gốc dự án.

Các URL module/CSS Chat đổi sang V75; tài nguyên Chat có cache revalidation. Tải lại trang sau deploy để nhận giao diện mới. Gateway/model ảnh vẫn cần hoạt động và đủ hạn mức. Cloud Worker, Docling/Polars, Langfuse, MCP và Sandbox giữ cấu hình theo `README_FIX_V74.md`; V75 không tự điền API key hoặc khởi động dịch vụ cloud.

## Kiểm thử

```bash
npm --prefix ark66-worker run test:v75
```

Bộ test gồm nhận diện và phủ định, guard backend, lấy bài qua câu trả lời lỗi đúng nội dung screenshot, đường gửi/thử lại, chèn ảnh trong DOM với formatter thật, model lỗi/cancel/ảnh đã có, lưu/khôi phục bố cục, bytes và vị trí ảnh trong ZIP/HTML/Markdown/DOCX. Giữ các kiểm thử V73/V74 và compile toàn dự án.

Các suite dùng Node, Happy DOM và phản hồi model mô phỏng; không phải kiểm thử trình duyệt thật hoặc provider production. Không dùng khóa provider của người dùng hoặc phát sinh lượt tạo ảnh thật khi kiểm tra bản sửa.
