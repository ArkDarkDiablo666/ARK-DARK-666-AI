# ARK AI — Connector Setup Wizard V1

## Cài

Tại thư mục gốc ARK AI (chứa `admin.html`, `connections.html`, `lib/gen/connector-hub.js`):

```powershell
python fix_ark_connector_wizard.py --check
python fix_ark_connector_wizard.py
```

Script **không backup ra đĩa**, không ghi D1, không cài biến Secrets, không tự deploy. Trước khi ghi, kiểm tra toàn bộ file và cú pháp JS; nếu thao tác ghi lỗi, khôi phục những file đã sửa trong lượt chạy (từ dữ liệu lưu trong bộ nhớ).

## Thành phần

- `functions/api/admin/connector-setup.js` — GET read-only, dùng cookie Admin, trả tên biến và cờ `present` không có giá trị Secret, trạng thái danh mục/adapter và thời điểm kiểm tra.
- `lib/gen/connector-hub.js` — dùng chung `GOOGLE_CONNECT_CLIENT_ID` / `GOOGLE_CONNECT_CLIENT_SECRET` cho 12 ID Google, bao gồm nền tảng custom override; `FIGMA_CLIENT_ID` / `FIGMA_CLIENT_SECRET` chính xác cho Figma.
- `js/ark-connector-setup-wizard-v1.js` — wizard 5 bước, tìm trong toàn bộ danh mục, sao chép tên biến/lệnh/redirect, chẩn đoán, thử đọc bằng token của **chính người dùng** (không sử dụng cookie Admin làm OAuth).
- `css/ark-connector-setup-wizard-v1.css` — modal responsive, danh sách cuộn riêng, đồng bộ dark theme và toast hiện có.
- `connections.html` — nạp CSS/JS mới.

## 4 trạng thái bắt buộc

1. **Trong danh mục:** tồn tại trong catalog ARK AI.
2. **OAuth đã cấu hình:** Secrets OAuth hiện diện và `CONNECT_ENCRYPTION_KEY` đúng base64 của 32 byte và adapter / endpoints cơ bản khai báo. Không chứng minh nhà cung cấp đã chấp nhận cấu hình.
3. **Có adapter:** adapter gốc hoặc manifest OAuth2 đã duyệt với thao tác đọc và endpoint trên allowlist.
4. **Kết nối hoạt động:** chỉ đánh dấu sau khi lời gọi `POST /api/admin/connector-setup` (cookie Admin, chỉ thử quyền đọc trên **tài khoản OAuth của chính Admin**) **thực sự thành công** trong phiên trình duyệt hiện tại. Không lưu trạng thái vào D1; mỗi lần làm mới cấu hình sẽ xóa trạng thái thử của phiên, không coi token lưu trữ là bằng chứng.

Nền tảng `draft` vẫn hiển thị nhưng không được nhận là adapter hay kết nối hoạt động, ngay cả khi dùng chung một OAuth Client với Google.

## Vận hành

1. Deploy lại đúng Pages project cùng thư mục `functions`.
2. Admin đăng nhập cookie: `GET /api/admin/session` -> 200.
3. Vào **Admin → Kết nối ứng dụng**. Nhấn **Thiết lập OAuth / Adapter** ở phía trên.
4. Chọn nền tảng, xem Redirect URI và scopes, sao chép tên biến, thêm Secret vào **Cloudflare Pages → Settings → Variables and Secrets**, môi trường **Production** và **Encrypt**, deploy lại.
5. Kiểm tra trạng thái. Nền tảng chưa có adapter phải thiết lập và duyệt trong thẻ nền tảng; không tự bật.
6. Admin tự kết nối OAuth cho tài khoản Admin để kiểm thử, rồi dùng **Kiểm tra kết nối thật (chỉ đọc)**. Figma yêu cầu fileKey; connector động có thể yêu cầu tham số. Các user khác vẫn tự OAuth riêng và không bị kiểm thử trên tài khoản của họ.

Không có migration D1 mới. API `GET/POST /api/admin/connector-setup` chỉ sử dụng phiên cookie Admin hợp lệ. POST chỉ thử đọc và trả trạng thái, không trả dữ liệu từ nền tảng.

## Giới hạn

- Giá trị Secret không bao giờ được trả về trình duyệt. `present` chỉ xác nhận `env.KEY` có giá trị, không xác nhận Cloudflare đã chọn thuộc tính Encrypt.
- Một số nhà cung cấp yêu cầu scopes, app-review, API enable hoặc redirect bổ sung. Wizard không tự khai báo thay bạn.
- Adapter gốc không có phương thức đọc thử chung trong `/api/connectors/read`; wizard báo rõ cần kiểm tra riêng.
- OAuth được dùng chung theo nhóm Google nếu provider hỗ trợ và đã cấu hình adapter; không suy diễn rằng mọi dịch vụ trong catalog đều đã có API.
