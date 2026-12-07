# Tự xác nhận chuyển khoản bằng Sepay

[Sepay](https://sepay.vn) theo dõi tài khoản ngân hàng của HTX và báo cho app mỗi khi có tiền vào. Nội dung chuyển khoản có mã đơn (vd `TX261208001`, khách quét VietQR là có sẵn) thì đơn tự xác nhận: khách nhận SĐT tài xế và hợp đồng ngay, admin không cần bấm "Ghi nhận thanh toán".

## 1. Đăng ký Sepay

1. Tạo tài khoản ở [my.sepay.vn](https://my.sepay.vn), chọn gói phù hợp số giao dịch mỗi tháng.
2. **Ngân hàng** → thêm đúng tài khoản nhận tiền đang nhập ở admin **Cài đặt → Tài khoản nhận tiền**. Làm theo hướng dẫn liên kết của Sepay cho ngân hàng đó.

## 2. Tạo API key trong app

Trang admin → **Thanh toán tự động** → **Tạo API key**. Trang hiện:

- **Webhook URL**: `https://thuexe.vinaduong.com/api/sepay/webhook`
- **API key**: chuỗi ngẫu nhiên, bấm nút sao chép.

## 3. Tạo webhook trong Sepay

my.sepay.vn → **Tích hợp WebHooks** → **Thêm webhooks** (tên các ô có thể hơi khác tuỳ phiên bản giao diện Sepay):

| Ô | Điền |
|---|---|
| Bắn WebHooks khi | Có tiền vào |
| Tài khoản ngân hàng | Tài khoản nhận tiền của HTX |
| Gọi đến URL | Webhook URL ở bước 2 |
| Là WebHooks xác thực thanh toán? | Đúng |
| Gọi lại WebHooks khi | HTTP Status Code không nằm trong phạm vi 200 đến 299 |
| Kiểu chứng thực | API Key |
| API Key | API key ở bước 2 |
| Request Content type | application/json |

Lưu, rồi bấm **Gửi thử** (nếu có) hoặc chuyển thử 2.000đ với nội dung bất kỳ. Trang **Thanh toán tự động** hiện "Sepay đang hoạt động" và giao dịch nằm ở tab **Chưa khớp đơn**: bấm **Bỏ qua**.

## 4. Cách app xử lý tiền vào

| Trường hợp | App làm |
|---|---|
| Đủ số cần thanh toán (cọc hoặc toàn bộ) | Xác nhận đơn, nhắn Zalo khách và tài xế |
| Khách chọn cọc nhưng chuyển đủ giá chuyến | Tự đổi sang thanh toán toàn bộ, ghi công nợ HTX giữ hộ tài xế |
| Chuyển thiếu | Ghi số đã nhận, đơn chưa xác nhận; nhắn khách số còn thiếu, báo admin |
| Chuyển dư | Xác nhận đơn, ghi phần dư vào **Đơn đặt xe → Cần hoàn tiền**; khách được nhắc nhập tài khoản nhận hoàn |
| Chuyển vào đơn đã huỷ (vd quá hạn 30 phút) | Ghi toàn bộ số đó vào **Cần hoàn tiền** |
| Nội dung không có mã đơn | Giữ ở tab **Chưa khớp đơn**, báo admin qua Zalo. Admin bấm **Gán đơn** và nhập mã đơn, hoặc **Bỏ qua** nếu không phải tiền đặt xe |

Sepay gửi lại cùng một giao dịch thì app bỏ qua lần sau (theo mã giao dịch Sepay), không cộng trùng.

## Đổi API key

Bấm **Đổi API key** rồi dán key mới vào webhook trong Sepay ngay. Trong lúc chưa dán, Sepay gửi sẽ bị từ chối (Sepay tự gửi lại sau), không mất giao dịch.
