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

## Lộ trình

- [x] **GĐ 0** – Lược đồ dữ liệu, đăng nhập admin, quản lý tài xế, xe, vùng & bảng giá, cài đặt công ty / VietQR / luật đặt xe.
- [ ] **GĐ 1** – Trang đặt xe (trả giá), trang theo dõi đơn, trang tài xế nhận đơn, VietQR, admin xác nhận thanh toán, PDF hợp đồng, chia SĐT sau khi cọc.
- [ ] **GĐ 2** – Zalo OA riêng: thông báo cho khách và tài xế, nhắc tăng giá.
- [ ] **GĐ 3** – Luật huỷ 24 giờ, hoàn cọc, công nợ tài xế, đưa đơn lại cho tài xế khác.
- [ ] **GĐ 4** – Sepay tự xác nhận chuyển khoản, chuyến xe rỗng giá rẻ, AI đặt xe qua Zalo.

## Ghi chú

- Bảng giá trong seed là **ước tính**, admin sửa lại ở `/admin/bang-gia`.
- Tiền lưu bằng số nguyên (đồng). Mã đơn không có dấu `-` để dùng làm nội dung chuyển khoản.
- Migration `0001_enable_rls` bật RLS cho mọi bảng để khoá REST API công khai của Supabase.
