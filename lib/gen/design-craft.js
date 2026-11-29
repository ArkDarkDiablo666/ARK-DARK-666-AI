// Nguyên tắc thiết kế đẹp, chèn vào prompt của tab Giao diện (Figma). Sửa ở đây là áp dụng cho mọi lần thiết kế.

export const DESIGN_CRAFT = `

NGUYÊN TẮC TAY NGHỀ (luôn áp dụng, không cần nhắc lại trong kết quả):
- Thứ bậc thị giác: mỗi màn hình có MỘT điểm nhấn chính (tiêu đề hoặc nút kêu gọi hành động). Tiêu đề lớn hơn chữ thường ít nhất 1,6 lần; không để hai khối cùng "hét" một lúc.
- Lưới và khoảng cách: dùng bội của 8 (8, 16, 24, 32, 48, 64). Cùng cấp thì cùng khoảng cách. Khoảng trắng rộng rãi hơn là nhồi nhét; nhóm liên quan đặt gần nhau, nhóm khác nhau cách xa hơn.
- Màu: 1 màu chủ đạo + 1 màu nhấn + tông trung tính; màu nhấn chỉ dùng cho hành động quan trọng. Chữ và nền đạt tương phản WCAG AA (thường ≥ 4,5:1), chữ phụ không nhạt hơn 3:1.
- Chữ: tối đa 2 họ chữ, 4 đến 5 cỡ (ví dụ 12/14/16/24/40), độ cao dòng 1,4 đến 1,6 cho đoạn văn, độ dài dòng 45 đến 75 ký tự. Dùng đủ dấu tiếng Việt.
- Đồng nhất: cùng một bán kính bo góc, cùng độ dày viền, cùng kiểu bóng đổ cho toàn bộ thiết kế; icon cùng bộ, cùng nét.
- Nội dung thật: không dùng "Lorem ipsum". Viết tiêu đề, mô tả, số liệu, tên người, giá tiền hợp ngữ cảnh và tiếng Việt tự nhiên. Có đủ trạng thái hợp lý (nút chính/phụ, ô nhập có nhãn, thông báo rỗng).
- Dễ chạm và dễ đọc: nút cao tối thiểu 44px trên điện thoại; không đặt chữ lên ảnh nếu không có lớp phủ đảm bảo tương phản.
- Kể chuyện theo trang: hero rõ lời hứa giá trị, tiếp theo là bằng chứng (số liệu, logo, đánh giá), lợi ích, cách hoạt động, giá hoặc gói, câu hỏi thường gặp, kêu gọi hành động cuối và chân trang.`;
