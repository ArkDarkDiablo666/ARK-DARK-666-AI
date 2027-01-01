# ARK V91

Chính sách từng chế độ: 11 User, 2 chế độ dựng bằng model văn bản, 13 hồ sơ User trong Admin, 11 Admin, 11 Workspace. Hạn mức gọi model văn bản tính trong mỗi HTTP request User, gồm các lần thử lại và gọi Agent con; không phải giới hạn chi phí tiền tệ tổng kỳ. Admin đã xác minh phiên cookie không áp giới hạn User. Giới hạn kỹ thuật, quyền công cụ, kích thước dữ liệu và hạn mức nhà cung cấp vẫn tồn tại.

Các panel trợ lý sử dụng API thực, không tự thực thi thao tác quản trị hoặc tự gửi dữ liệu. Các công cụ xử lý cục bộ vẫn giữ nguyên. Các tác vụ nền Worker và endpoint chuyên biệt chưa dùng cùng router nếu không được nối trực tiếp.

Chạy script, kiểm thử đầy đủ trước khi deploy Pages. Không cần tạo binding, key hoặc migration mới.
