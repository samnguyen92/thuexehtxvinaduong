# Thuê xe Vinaduong

Web đặt xe đường dài của HTX Vận tải Vinaduong (`thuexe.vinaduong.com`): khách đặt xe và tự trả giá,
tài xế HTX nhận đơn, khách cọc hoặc thanh toán qua VietQR, hệ thống xuất hợp đồng vận chuyển PDF.

Stack: Next.js 16 (App Router) · TypeScript · Tailwind 4 + shadcn (Base UI) · Drizzle ORM · PostgreSQL (Supabase).

## Chạy trên máy

```bash
docker compose up -d          # Postgres ở cổng 54330
cp .env.example .env.local    # điền SESSION_PASSWORD, ADMIN_PASSWORD...
npm install
npm run db:migrate
npm run db:seed -- --demo     # --demo: thêm 3 tài xế + 3 xe mẫu (không dùng trên production)
npm run dev
```

Trang quản trị: `/admin` (đăng nhập bằng ADMIN_EMAIL / ADMIN_PASSWORD).

Triển khai: xem [docs/huong-dan-trien-khai.md](docs/huong-dan-trien-khai.md).

## Lộ trình

- [x] **GĐ 0** – Lược đồ dữ liệu, đăng nhập admin, quản lý tài xế, xe, vùng & bảng giá, cài đặt công ty / VietQR / luật đặt xe.
- [x] **GĐ 1** – Trang đặt xe (trả giá), trang theo dõi đơn, trang tài xế nhận đơn, VietQR, admin xác nhận thanh toán, PDF hợp đồng, chia SĐT sau khi cọc.
- [x] **GĐ 2** – Zalo OA riêng: báo đơn mới cho tài xế, thông báo cho khách và admin, nhắc tăng giá, nhắc chuyến ([hướng dẫn](docs/huong-dan-zalo-oa.md)).
- [ ] **GĐ 3** – Luật huỷ 24 giờ, hoàn cọc, công nợ tài xế, đưa đơn lại cho tài xế khác.
- [ ] **GĐ 4** – Sepay tự xác nhận chuyển khoản, chuyến xe rỗng giá rẻ, AI đặt xe qua Zalo.

## Các trang

| Đường dẫn | Ai dùng |
|---|---|
| `/` | Khách đặt xe, trả giá |
| `/don/[mã]?t=...` | Khách theo dõi đơn, chọn cọc/thanh toán toàn bộ, quét VietQR, tải hợp đồng |
| `/tra-cuu` | Khách tìm lại đơn bằng mã + SĐT |
| `/tai-xe` | Tài xế đăng nhập (SĐT + mã 6 số), nhận đơn, bắt đầu/hoàn thành chuyến |
| `/admin` | Admin điều phối, gán tài xế, xác nhận tiền, huỷ đơn |
| `/admin/zalo` | Kết nối Zalo OA, liên kết Zalo admin, nhật ký tin đã gửi |

## Tác vụ định kỳ

Gọi `GET /api/cron/tick?key=<CRON_SECRET>` mỗi 5 phút (cron-job.org) để huỷ đơn quá hạn thanh toán
và đơn quá giờ đón chưa có tài xế, gửi tin Zalo nhắc tăng giá / nhắc chuyến. Không có cron thì việc huỷ vẫn chạy mỗi khi có người mở
trang đơn / tài xế / admin, nhưng tin nhắc Zalo chỉ gửi khi cron chạy.

## Ghi chú

- Bảng giá trong seed là **ước tính**, admin sửa lại ở `/admin/bang-gia`.
- Tiền lưu bằng số nguyên (đồng). Mã đơn không có dấu `-` để dùng làm nội dung chuyển khoản.
- Migration `0001_enable_rls` bật RLS cho mọi bảng để khoá REST API công khai của Supabase.
