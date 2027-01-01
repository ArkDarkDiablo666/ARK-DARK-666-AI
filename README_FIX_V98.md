# ARK AI V98 — Biên dịch: đổi ngôn ngữ và tạo file độc lập

- Tích lũy V97, chỉ thay đổi UI/logic dự án cục bộ và test. Không tạo backup, không sửa secret.
- Đổi ngôn ngữ trên thanh editor: xác nhận danh sách file mã nguồn ngôn ngữ cũ trong dự án hiện tại, xóa đúng danh sách đã xác nhận; hủy hoặc project/file thay đổi trong lúc hỏi thì không xóa. Tài nguyên, cấu hình, header `.h` dùng chung và cell được giữ nguyên. Chuyển C# Mono/.NET hoặc NASM cùng họ runtime không xóa file. Không ghi đè file có sẵn.
- Chọn ngôn ngữ file mới trên thanh dự án, nhập tên file hoặc đường dẫn tương đối. Có thể gõ đuôi khác; đuôi file quyết định ngôn ngữ. Giữ file đang mở, mở file mới từ cây file khi cần. Thao tác mở file không kích hoạt xóa.
- Tên ngôn ngữ bỏ hậu tố trạng thái runtime; xem trạng thái tại dòng thông tin hoặc Kiểm tra runtime. Giữ phân biệt C# Mono và .NET vì là runtime khác nhau.
- V98 không bổ sung runtime mới, không tự mua VPS hoặc deploy. Cần runner Linux Piston thực cho C/C++/C#/Java và các ngôn ngữ server. Không mở public API execute/package của Piston; dùng gateway xác thực Bearer, giới hạn tài nguyên, tách server không tin cậy khỏi dữ liệu nội bộ. ARK_CODE_RUNNER_URL là HTTPS origin, ARK_CODE_RUNNER_TOKEN là secret trên Pages. V97 vẫn cần Worker deploy nếu chưa deploy.
- Test: node scripts/test-compiler-v98.mjs; Python scripts/test-ui-v98.py (Chromium + IndexedDB thực, API runner và xác nhận mô phỏng). Các test trước được giữ nguyên.
