# ARK AI — Self-Review Code Workspace V3

## Mục tiêu
Sau khi AI đề xuất sửa các lỗi trong tab Phân tích / Self-Review, hiển thị **một khung xem mã giống tab Code** với file tree, tìm kiếm, preview, thống kê dòng, nút sao chép/tải từng file và tải ZIP.

## Cài đặt
```
cd F:\ARK-DARK-666-AI
python fix_ark_sr_code_workspace.py --check
python fix_ark_sr_code_workspace.py
```
Deploy lại Cloudflare Pages và nhấn Ctrl+F5.

## Sử dụng
1. Mở Admin → Phân tích → Self-Review, chọn source và chạy review.
2. Khi review hoàn tất, khung mới có tùy chọn **Hỏi tạo script sau khi review xong**. Khi bật, hệ thống kích hoạt luồng hỏi xác nhận của bản tạo gói V2; chỉ sau khi đồng ý mới gọi AI để sinh patch.
3. Có thể nhấn **Tạo script sửa lỗi** bất cứ lúc nào sau khi review để yêu cầu tạo gói. Với V2, AI sinh theo từng phát hiện; với luồng legacy, nút tương đương **Đề xuất sửa tất cả lỗi**.
4. Mở file `apply_ark_fixes.py`, `README.md`, `FINDINGS.md`, `manifest.json` hoặc `patched/...` từ cây file bên trái. Xem nội dung / khác biệt / thông tin bên phải.
5. Dùng **Tải toàn bộ ZIP** để lưu lại. Nội dung preview giữ trong bộ nhớ tab hiện tại; tải ZIP trước khi đóng/tải lại trang.

## Quy định an toàn
- **Review phát hiện lỗi không tự sinh code sửa**. Nếu chưa gọi bước patch hoặc API thất bại, workspace hiện thông báo chưa có bản vá, không tự báo hoàn thành.
- Script `apply_ark_fixes.py` được tạo từ mẫu cố định, xác minh SHA-256 file nguồn trước khi ghi, chỉ ghi khi chạy `--apply`, không tự deploy/migration.
- `manual_sql/` và `DATABASE_README.md` được tách khỏi script áp dụng. Không chạy SQL trên production từ preview.
- Chế độ `Thay đổi` chỉ là phép so sánh theo vị trí dòng, **không phải unified diff chính xác**, có giới hạn phần hiển thị.
- Patch AI là bản đề xuất, chưa được đảm bảo vượt qua build, test E2E hay security review.
- Không thêm endpoint API, database, dependency, token hay quyền mới.

## Vì sao trước đây không thấy script?
Bản Self-Review V2 hiển thị các nút theo mức độ và tự tải ZIP sau khi tạo, nhưng không có khu vực preview các entry ZIP. Bản V3 lắng nghe quá trình tạo gói, lấy danh sách entry được sinh ra và hiển thị file ngay trong giao diện. Với các bản sửa legacy, module đọc trạng thái `state.patches` thông qua API snapshot chỉ dùng trong trang Admin.

## Kiểm tra
Mở F12 Console:
```
window.ARKSRCodeWorkspaceV3?.version
window.ARKSRCodeWorkspaceV3?.state()
```
Phiên bản cần xuất hiện: `ARK_SR_CODE_WORKSPACE_V3`.
Nếu gói trống, xem `FINDINGS.md`. Nếu nút tạo bị khóa, hãy chọn file, hoàn tất review hoặc kiểm tra `js/ark-self-review-fix-packages-v2.js` có nạp đúng hay không.
