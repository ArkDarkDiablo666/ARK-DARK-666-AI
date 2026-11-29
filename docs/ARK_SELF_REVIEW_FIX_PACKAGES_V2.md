# ARK AI — Self-Review Fix Packages V2

## Chức năng
- Toast tiến trình **không tự đóng** trong lúc review; cập nhật file hoàn thành, file đã chạy, đoạn thành công và API lỗi.
- Giao diện tạo bản vá theo mức độ nghiêm trọng/cao/trung bình/thấp hoặc toàn bộ phát hiện.
- AI chỉ tạo đề xuất (không sửa source trên máy). Tải gói ZIP có `apply_ark_fixes.py`, `manifest.json`, `README.md`, `FINDINGS.md`, `patched/` và `manual_sql/` (nếu có SQL).
- Bản vá SQL và DB cần thực hiện qua migration mới, xem `DATABASE_README.md` trong gói.

## Cài đặt
Chạy `python install_ark_review_fix_packages.py --check`, sau đó `python install_ark_review_fix_packages.py` tại thư mục ARK AI, deploy Cloudflare Pages rồi Ctrl+F5.

## Sử dụng
1. Chọn folder mã nguồn và chạy AI review (ưu tiên hoàn thành 100%).
2. Theo dõi toast: `Đã xong X/Y file`, `đã chạy A/Y file`, `B/T đoạn thành công`, `lỗi API`.
3. Khi review dừng/hoàn tất, tại khung "Tạo script khắc phục lỗi theo mức độ" chọn nút tương ứng.
4. Xác nhận chi phí token, chờ AI tạo patch và tải ZIP.
5. Giải nén ZIP, đọc README và findings, kiểm tra `patched/`, chạy `--check`. `--apply` chỉ sau khi đã kiểm tra thủ công.

## An toàn
- Không có database, secret hay API key mới để cấu hình cho giao diện này; không thêm migration tự động.
- Không có thay đổi nào được deploy hoặc áp dụng chỉ bằng nhấn "Tạo script".
- SQL/DB không được tự động chạy hay ghi đè; chỉ xuất bản nháp để tạo migration.
- Review chưa hoàn tất: gói chỉ có các vấn đề đã phát hiện.
- Test Lab là kiểm tra tĩnh, không thay thế kiểm thử runtime/security.
- Backend API /api/admin/self-review giới hạn tối đa 3 edit cho mỗi yêu cầu. Một phát hiện có thể không tạo được bản sửa.
- Nếu mã nguồn trên máy đã khác bản được chọn, apply script sẽ từ chối ghi đè.

## Khắc phục sự cố
- Nút bị khóa: chưa có phát hiện ở mức đó, AI Review vẫn đang chạy, hoặc chưa nạp module JS.
- Gói 0 file sửa được: xem `FINDINGS.md`, API patch có thể thất bại hoặc evidence cũ.
- Toast không hiện: kiểm tra `window.ARKAdminToast`, `window.ARKSelfReview?.resumeVersion` trong Console và cache deploy.
- Không chạy migrate trên DB production trước khi kiểm tra / backup. Mọi hướng dẫn database được để trong từng ZIP.
