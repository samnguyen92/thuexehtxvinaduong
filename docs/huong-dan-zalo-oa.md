# Kết nối Zalo OA

App tự nhắn qua Zalo OA riêng của app đặt xe (không dùng chung OA chatbot):

| Người nhận | Khi nào |
|---|---|
| Tài xế đã liên kết | Có đơn mới, khách tăng giá, đơn mở lại sau khi đổi tài xế |
| Khách đã liên kết đơn | Có tài xế nhận (kèm link thanh toán), HTX đã nhận tiền (kèm SĐT tài xế, hợp đồng), chờ lâu chưa có tài xế (gợi ý tăng giá), nhắc chuyến trước giờ đón, đổi tài xế, đơn bị huỷ (kèm số tiền hoàn), HTX đã hoàn tiền |
| Tài xế của chuyến | Có khách đặt chuyến mình đã đăng, khách đã thanh toán (kèm SĐT khách), nhắc chuyến, chuyến bị huỷ, xác nhận bỏ chuyến (kèm phí huỷ) |
| Admin đã liên kết | Đơn mới, có tài xế nhận, đơn chờ lâu chưa có tài xế, tài xế bỏ chuyến, khách/hệ thống huỷ đơn, khách gửi tài khoản nhận hoàn tiền, khách chuyển thiếu/dư, tiền vào chưa rõ đơn, khách cần nhân viên (AI báo) |

Tài xế đã liên kết Zalo nhắn **DON** vào OA để xem các đơn đang chờ.

## Tài xế xin nhận đơn qua Zalo

1. HTX gửi mã đơn cho tài xế; tài xế nhắn `NHAN TX...` vào OA. Trang `/tai-xe` chỉ dành cho tài xế đã đăng nhập.
2. Người chưa có tài khoản được hỏi họ tên, SĐT, biển số, loại xe. Đủ SĐT thì admin nhận tin Zalo kèm link đơn.
3. Admin mở chi tiết đơn → **Tài xế đăng ký** → **Duyệt** (chọn tài xế, xe) hoặc **Từ chối**. Tài xế mới phải được thêm ở mục Tài xế và Xe trước. Chỉ chọn **Gắn Zalo này với tài xế** sau khi đã gọi kiểm tra đúng người.
4. Khách nhận link thanh toán, tài xế được duyệt và những người không được chọn đều nhận tin.

Đơn vẫn mở cho tài xế khác đến khi admin duyệt. Trong lúc chờ duyệt, tin nhắn của người đăng ký không đi qua AI để nhân viên trả lời trên OA.

## Giới hạn của Zalo cần biết

- OA chỉ nhắn được cho người **đã nhắn OA trong 7 ngày gần nhất** (tin tư vấn). Quá 7 ngày Zalo từ chối; app ghi "Bỏ qua" trong nhật ký.
  - Khách: liên kết lúc đặt xe nên thường nằm trong 7 ngày. Chuyến đặt trước lâu có thể không nhận được tin nhắc chuyến.
  - Tài xế/admin: app tự nhắc khi gần hết 7 ngày; chỉ cần nhắn DON (hoặc bất kỳ) vào OA.
- Phí: theo chính sách của Zalo, 8 tin đầu trong 48 giờ kể từ lần người dùng nhắn gần nhất là miễn phí, sau đó Zalo tính phí từng tin (vài chục đồng/tin). Kiểm tra bảng giá hiện hành trong trang quản lý OA.
- OA **không đăng được vào nhóm Zalo cá nhân**. Muốn báo nhóm tài xế, vẫn dùng nút **Sao chép tin đăng** ở trang admin Đơn đặt xe.

## 1. Chuẩn bị

- Zalo OA của app đặt xe, đã xác thực doanh nghiệp (HTX).
- App đã chạy trên tên miền thật (`APP_URL` = `https://thuexe.vinaduong.com`). Zalo không gửi webhook về `localhost`.
- Đã cài cron-job.org gọi `/api/cron/tick` mỗi 5 phút (xem `huong-dan-trien-khai.md` mục 6): việc nhắc tăng giá, nhắc chuyến chạy theo cron.

## 2. Tạo ứng dụng Zalo

1. [developers.zalo.me](https://developers.zalo.me) → đăng nhập bằng Zalo quản trị OA → **Tạo ứng dụng mới**.
2. Trong ứng dụng, mục **Official Account** → liên kết với OA của app đặt xe.
3. Ghi lại **App ID** và **Secret Key** (mục Thông tin ứng dụng).

## 3. Xác thực tên miền

1. Ứng dụng Zalo → **Xác thực domain** → nhập `thuexe.vinaduong.com` → chọn cách **thẻ meta**, sao chép thẻ.
2. Trang admin → **Zalo OA** → điền App ID, Secret Key, dán thẻ meta vào **Mã xác thực tên miền** → **Lưu**.
3. Quay lại Zalo bấm **Xác thực**.

## 4. Webhook

1. Ứng dụng Zalo → **Webhook** → URL: `https://thuexe.vinaduong.com/api/zalo/webhook` (có nút sao chép ở trang admin Zalo OA).
2. Bật các sự kiện: **Người dùng gửi tin nhắn văn bản** (`user_send_text`), **Người dùng quan tâm OA** (`follow`), **Bỏ quan tâm** (`unfollow`).
3. Sao chép **OA Secret Key** ở trang Webhook → dán vào ô **OA Secret Key** trong admin → **Lưu**.

## 5. Cấp quyền cho app

1. Ứng dụng Zalo → **Official Account** → **Callback URL**: `https://thuexe.vinaduong.com/api/zalo/callback`.
2. Trang admin **Zalo OA** → **Kết nối với Zalo** → đăng nhập, chọn OA, **Cho phép**. Trở về admin sẽ thấy "Đã kết nối".

Token tự làm mới. Nếu admin thấy lỗi "Không làm mới được token", bấm **Kết nối lại**.

## 6. Liên kết người nhận

- **Admin:** trang Zalo OA → mục *Zalo của bạn* → nhắn mã 6 ký tự vào OA → bấm **Gửi tin thử cho tôi**.
- **Tài xế:** đăng nhập `/tai-xe` → khung *Nhận báo đơn mới qua Zalo* → nhắn mã vào OA. Danh sách tài xế đã liên kết ở trang Zalo OA.
- **Khách:** trang theo dõi đơn hiện khung *Nhận thông báo qua Zalo* với mã riêng của đơn.
- Nên điền **Link Zalo OA** ở Cài đặt → Thông tin công ty (`https://zalo.me/<OA ID>`) để nút *Mở Zalo OA* mở đúng OA.

## 7. Kiểm tra

Đặt thử một đơn, liên kết đơn bằng Zalo của bạn, rồi xem mục **Tin đã gửi gần đây** ở trang Zalo OA và mục **Tin Zalo** trong chi tiết đơn.

## Chạy thử trên máy

Đặt `ZALO_DRY_RUN=1` trong `.env.local`: app không gọi Zalo, chỉ in tin ra terminal và ghi nhật ký. Webhook giả lập bằng cách POST JSON (có `app_id` khớp App ID đã lưu, chữ ký `X-ZEvent-Signature: mac=sha256(appId + body + timestamp + OA Secret Key)`) tới `/api/zalo/webhook`.
