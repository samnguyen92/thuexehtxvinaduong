# Kết nối Telegram

Bot Telegram báo việc vào **nhóm điều hành** của nhân viên HTX và đăng đơn mới vào **nhóm tài xế**. Tài xế bấm **Nhận đơn**, nhân viên bấm **Duyệt**, bot nhắn riêng kết quả cho tài xế. Chạy độc lập với Zalo OA: chỉ dùng Telegram cũng được.

## 1. Tạo bot

1. Trong Telegram, mở **@BotFather**, gửi `/newbot`, đặt tên và tên người dùng (kết thúc bằng `bot`).
2. BotFather gửi lại **token** dạng `123456789:AA...`. Đây là khoá bí mật, không gửi cho ai.

Dùng bot **riêng** cho trang đặt xe. Mỗi bot chỉ nối được với một hệ thống, nên app từ chối bot đang nối với trang khác (ví dụ bot của trang CSKH).

## 2. Kết nối

**Trang quản trị → Telegram → Bot Telegram**: dán token, bấm **Kết nối bot**. App tự đăng ký webhook `https://thuexe.vinaduong.com/api/telegram/webhook`, không phải khai báo gì thêm. Chỉ kết nối được trên website thật vì Telegram cần địa chỉ https.

Đổi tên miền (`APP_URL`) thì bấm **Lưu và kết nối lại**, để trống ô token.

## 3. Liên kết Telegram của bạn

**Telegram của bạn → Liên kết Telegram → Mở Telegram và bấm Start.** Mỗi quản trị viên làm một lần. Chưa liên kết thì vẫn xem được tin trong nhóm nhưng không bấm được nút.

## 4. Liên kết nhóm điều hành

1. Tạo nhóm Telegram cho nhân viên, thêm bot vào nhóm.
2. Trang quản trị → **Liên kết nhóm mới**, sao chép dòng `/lienket@tenbot MÃ` rồi gửi vào nhóm. Mã dùng một lần, hết hạn sau 30 phút.
3. Bot trả lời "Đã liên kết nhóm". Bấm **Gửi tin thử** để kiểm tra.

Mỗi nhóm chọn được loại tin muốn nhận. Chỉ thêm nhân viên HTX: tin báo có tên và số điện thoại tài xế, nội dung khách chat.

## 5. Dùng nút trong nhóm

| Tin | Nút |
|---|---|
| Tài xế HTX xin nhận đơn | **Duyệt** → chọn xe → đơn được giao. **Từ chối** → bấm lần nữa để chắc chắn. |
| Người chưa có tài khoản xin nhận đơn | Chỉ có **Từ chối**. Muốn nhận thì thêm họ ở mục Tài xế, rồi duyệt trong trang quản trị. |
| Khách chat cần nhân viên | **Tiếp nhận**: AI ngừng trả lời, bạn trả lời khách ở mục Chat khách hàng. |

Việc đã xử lý (từ Telegram hay trang quản trị) thì tin tự gỡ nút và ghi ai làm, lúc nào.

## 6. Nhóm tài xế

1. Tạo một nhóm Telegram **khác** với nhóm điều hành, thêm bot và các tài xế.
2. Trang quản trị → Telegram → **Liên kết nhóm tài xế**, sao chép dòng `/lienket@tenbot MÃ` rồi gửi vào nhóm đó.
3. Từ đó đơn mới, đơn khách tăng giá và đơn mở lại tự đăng vào nhóm kèm nút **Nhận đơn**. Đơn đã có tài xế hoặc đã huỷ thì tin tự gỡ nút.

Tin trong nhóm chỉ có tuyến, giờ đón, hạng xe, số khách và tiền. Địa chỉ, ghi chú, tên và số điện thoại khách không đưa vào nhóm.

## 7. Tài xế liên kết Telegram

Thêm tài xế ở mục **Tài xế** trước, đúng số điện thoại họ dùng cho Telegram. Rồi gửi họ đường dẫn trong mục **Nhóm tài xế** (`https://t.me/tenbot?start=taixe`): bấm **Start**, bấm **Chia sẻ số điện thoại**. Số khớp danh sách là liên kết xong, chỉ làm một lần.

| Việc | Chuyện gì xảy ra |
|---|---|
| Tài xế đã liên kết bấm **Nhận đơn** | Yêu cầu vào nhóm điều hành, chờ **Duyệt**. Đơn chưa giữ cho họ đến lúc đó. |
| Người chưa liên kết bấm **Nhận đơn** | Telegram mở chat riêng với bot để chia sẻ số. Số chưa có trong danh sách thì HTX nhận tên và số để gọi lại. |
| HTX duyệt hoặc từ chối | Bot nhắn riêng kết quả. |
| Khách thanh toán | Bot nhắn riêng tên, số điện thoại khách và địa chỉ đón, trả. |
| Trước giờ đón, đơn huỷ, đổi tài xế | Bot nhắn riêng cho tài xế của chuyến. |
| Gửi `/don` cho bot | Xem các đơn đang chờ, bấm nhận ngay. |

Trên website, trang `/tai-xe` chỉ hiện đơn cho tài xế đã đăng nhập. Người chưa liên kết chỉ thấy mã đơn khi nhắn bot, không thấy tuyến và giờ đón.

Tài xế chặn bot thì liên kết tự gỡ; họ mở lại đường dẫn trên để liên kết lại. Telegram của tài xế dùng số khác số trong danh sách: duyệt yêu cầu của họ trong trang quản trị và tích ô **Gắn Telegram này với tài xế** sau khi đã gọi kiểm tra.

## Sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| "Bot không còn trong nhóm" | Thêm lại bot vào nhóm, bấm **Gửi tin thử**. |
| Gửi `/lienket` mà bot im lặng | Dùng đúng dòng đã sao chép (có `@tenbot`), và kiểm tra bot đã ở trong nhóm. |
| Lộ token | Trong @BotFather gửi `/revoke`, lấy token mới rồi dán vào trang quản trị. |
