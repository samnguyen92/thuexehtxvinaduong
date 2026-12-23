# Kết nối Telegram

Bot Telegram báo việc vào **nhóm điều hành** của nhân viên HTX. Nhân viên duyệt tài xế và tiếp nhận khách ngay trong nhóm. Chạy độc lập với Zalo OA: chỉ dùng Telegram cũng được.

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

## Sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| "Bot không còn trong nhóm" | Thêm lại bot vào nhóm, bấm **Gửi tin thử**. |
| Gửi `/lienket` mà bot im lặng | Dùng đúng dòng đã sao chép (có `@tenbot`), và kiểm tra bot đã ở trong nhóm. |
| Lộ token | Trong @BotFather gửi `/revoke`, lấy token mới rồi dán vào trang quản trị. |
