# ARK Quiz XLA V2 — User / Admin

## Phân quyền
- index.html: người dùng xác thực Google bằng token hiện có `ptv_gid`; server gọi `lib/auth.js::verifyGoogle`. Người dùng chỉ có đề đã xuất bản, luyện tập, thử thách, thi thử cá nhân, 100 biến thể thẻ trợ giúp (10 cơ chế × 10 cấp), lịch sử, đánh dấu, luyện sai và đồng bộ riêng theo tài khoản. Không có sửa/xuất bản ngân hàng, không có API quản trị trong bundle user.
- admin.html: tab Quản lý Quiz trong router hiện có; dùng phiên admin HttpOnly (`userFromAdminCookie`) hoặc token Google đã xác thực nếu request có header. `isAdmin` kiểm tra allowlist server mỗi request. Thêm/sửa/xóa câu trong bản nháp, nhập/xuất JSON, lọc, kiểm tra cấu trúc/trùng, lưu bản nháp, hủy nháp, xuất bản phiên bản bất biến, tạm đóng/mở Quiz, xem số tài khoản/hồ sơ có tiến độ. Không có chức năng đọc chi tiết bài làm người dùng khác.
- API tách `/api/quiz-v2` và `/api/admin/quiz-v2`. Mọi ghi dữ liệu yêu cầu JSON và Origin cùng site, không chấp nhận owner do client cung cấp. Kiểm soát xung đột bằng revision. D1 chuẩn bị tham số bind. Audit admin lưu best-effort; nếu audit ghi lỗi không hủy thay đổi chính.
- Các phiên bản ngân hàng cũ giữ nguyên; chọn phiên bản trong User để xem/luyện tiếp đề cũ. Nút Đồng bộ / tải lại cập nhật danh sách phiên bản. Khi mở trang lần đầu sẽ tải bản mới nhất.
- 500 câu ban đầu giữ nguyên V1, gồm 50 câu gốc, 197 câu lý thuyết, 253 câu vận dụng, 3 hình gốc. Admin có thể quản lý 1–1000 câu; mỗi đề tối đa 500 câu. Chỉ hỗ trợ ba ảnh có sẵn; không có tải ảnh mới.

## Cài đặt
Yêu cầu Python 3.10+, Node.js 22.13+ (test SQLite). Đặt t.py ở thư mục gốc có index.html, admin.html, lib/auth.js, lib/admin-session.js. Nếu anchor hoặc export không khớp, script dừng trước khi ghi. Không tạo .bak, không thay auth cũ, không tự chạy migration, không deploy. Kiểm tra `python t.py --check`, chạy `python t.py --test` nếu có Playwright Chromium, hoặc `python t.py` để kiểm tra cú pháp/API/math rồi cài. Cài browser: `python -m pip install playwright`; `python -m playwright install chromium`.

Tạo bảng trước khi dùng Quiz (chỉ tạo bảng mới):
```
npx wrangler d1 execute ark-ai --local --file=db/ark_quiz_v2.sql
npx wrangler pages dev . --port 8788
```
Chạy Google auth trên local/staging theo cấu hình ARK. Sau khi kiểm tra user và admin, chạy migration trên đúng DB remote và deploy theo quy trình dự án. Không dùng production trước khi thử staging.
```
npx wrangler d1 execute ark-ai --remote --file=db/ark_quiz_v2.sql
npx wrangler pages deploy . --project-name=ark-dark-666-ai --branch=production
```
D1 binding phải là DB; GOOGLE_CLIENT_ID và ADMIN_EMAILS sử dụng cấu hình ARK hiện có. Nếu middleware/route filter của phiên bản mới không cho API mới hoạt động, kiểm tra `_routes.json` và middleware chính thức; không tắt xác thực để khắc phục.

## Giới hạn và kiểm thử
- Bản Quiz dùng cho ôn tập, không dùng làm kỳ thi chống gian lận: đáp án đã xuất bản và điểm tự chấm nằm ở client. Điểm/hồ sơ không phải chứng nhận đáng tin cậy.
- D1 lưu tối đa 30 lịch sử mỗi tài khoản/phiên bản. Tiến độ V1 localStorage dùng chung không tự nhập vào V2 để tránh lộ dữ liệu qua tài khoản. File JS bank V1 có thể vẫn tồn tại nhưng không còn được index tải; không có thông tin bản nháp trong static assets.
- Khi lỗi mạng hoặc xung đột, UI cảnh báo chưa đồng bộ; dữ liệu chưa gửi thành công có thể mất khi đóng trang, đổi tài khoản hoặc chọn tải lại. Không có offline sync. Đóng Quiz từ admin chặn lần truy cập/lưu mới; không thu hồi ngay dữ liệu đã tải trong browser.
- API test chạy SQL thật trong Node SQLite với D1 adapter và auth giả lập, không phải Cloudflare/Google thật. Chromium test dùng fixture và fetch/storage giả lập. Các file tham chiếu index/auth từ 05/11 và admin từ 21/11; chưa có toàn bộ dự án hiện tại để test hồi quy. `--no-mobile` tắt lớp CSS thử sửa mobile của index cũ, Quiz vẫn responsive. Không thể cam kết toàn bộ lỗi mobile admin/index ngoài Quiz đã hết.
- Không có tác vụ AI trả phí, không gọi LLM. Kiểm tra cấu trúc câu hỏi không thay cho duyệt chuyên môn.

Audit layout thực tế (không thay thế test nghiệp vụ và cần đăng nhập riêng nếu trang yêu cầu):
```
python scripts/ark_quiz_mobile_audit.py --url http://localhost:8788 --report ark-mobile-audit.json
python scripts/ark_quiz_mobile_audit.py --url http://localhost:8788/admin.html --report ark-admin-mobile-audit.json
```
