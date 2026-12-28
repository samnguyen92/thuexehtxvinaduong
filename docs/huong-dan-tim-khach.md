# Hướng dẫn tìm khách

Mục **Tìm khách** trong trang quản trị gom khách tiềm năng từ nhiều nơi, để AI xếp loại, tính giá theo bảng giá HTX và báo vào nhóm Telegram. Nhân viên tự liên hệ khách, hệ thống không tự nhắn cho ai.

## Khách đến từ đâu

| Nguồn | Cách vào hộp thư |
|---|---|
| Quét web | Chiến dịch chạy mỗi ngày theo giờ, hoặc bấm **Quét ngay**. Tìm công ty, khách sạn, đơn vị có thông tin liên hệ công khai. |
| Tiện ích Chrome | Bôi đen bài trên Facebook, bấm chuột phải, chọn **Gửi cho bot**. |
| File CSV | Nút **Nhập CSV**, tối đa 1000 dòng mỗi file, mã UTF-8. |
| Nhập tay | Nút **Thêm khách**, dán nội dung bài. |
| Chat website | Khách để lại số điện thoại nhưng chưa đặt xe, sau 30 phút không nhắn thêm. |

## Cài đặt lần đầu

1. **AI đặt xe**: đã có API key OpenRouter.
2. **Telegram → Nhóm liên hệ khách**: bấm **Liên kết nhóm liên hệ khách**, thêm bot vào nhóm rồi gửi lệnh `/lienket` hiện trên trang.
3. **Tìm khách → Cài đặt**: xem mức chi mỗi ngày, mô tả bài nào là khách, rồi bật **Tự động tìm khách**.
4. **Tìm khách → Chiến dịch quét web**: tạo chiến dịch, bấm **Quét ngay** để xem kết quả trước khi để chạy hằng ngày.
5. Cài tiện ích Chrome theo các bước ở trang Cài đặt. Mã kết nối chỉ hiện một lần.

Chiến dịch chạy đúng giờ khi cron-job.org gọi `/api/cron/tick` mỗi 5 phút. Nếu chỉ có cron của Vercel thì chiến dịch chạy lúc 03:00.

## Quy tắc dữ liệu

- Khách chưa chốt bị xoá sau 30 ngày không cập nhật (đổi được), bài AI loại sau 7 ngày. Tin đã gửi trong nhóm Telegram không tự xoá.
- Bấm **Khách từ chối**: số điện thoại, email được lưu dạng băm để lần sau tự bỏ qua, kể cả khi dữ liệu khách đã xoá.
- Hết mức chi trong ngày thì AI dừng; bài gửi vào vẫn được lưu ở mục Ấm.

## Sửa tiện ích Chrome

Mã nguồn ở `extension/`. Sửa xong tăng `version` trong `manifest.json` rồi chạy:

```bash
npm run ext:zip
```
