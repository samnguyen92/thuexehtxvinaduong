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
- [x] **GĐ 3** – Luật huỷ 24 giờ, hoàn cọc, công nợ tài xế, đưa đơn lại cho tài xế khác (xem [Huỷ đơn, hoàn tiền, công nợ](#huỷ-đơn-hoàn-tiền-công-nợ)).
- [x] **GĐ 4** – Sepay tự xác nhận chuyển khoản ([hướng dẫn](docs/huong-dan-sepay.md)), chuyến tài xế đăng, AI đặt xe qua Zalo ([hướng dẫn](docs/huong-dan-ai-dat-xe.md)).
- [ ] **Telegram** – đã có bot báo nhóm điều hành, nút Duyệt / Từ chối / Tiếp nhận ([hướng dẫn](docs/huong-dan-telegram.md)); nhóm tài xế có nút Nhận đơn, bot nhắn riêng cho tài xế; còn AI đặt xe qua Telegram.

## Các trang

| Đường dẫn | Ai dùng |
|---|---|
| `/` (`/en`) | Khách đặt xe, trả giá (bản tiếng Anh dưới `/en`) |
| `/don/[mã]?t=...` | Khách theo dõi đơn, chọn cọc/thanh toán toàn bộ, quét VietQR, tải hợp đồng |
| `/thue-xe`, `/thue-xe/[tuyến]` | Danh sách tuyến và trang riêng từng tuyến (vd `/thue-xe/hcm-di-vung-tau`), tự tạo từ bảng giá. Đường đi, điểm đón trả của từng nơi ở `src/i18n/zone-guides.ts` |
| `/tra-cuu` | Khách tìm lại đơn bằng mã + SĐT |
| `/chuyen-xe` | Khách xem và giữ chỗ chuyến tài xế đăng ("Chuyến có sẵn", cũng hiện trên trang chủ). `/xe-rong` chuyển về đây |
| `/tai-xe` | Chỉ tài xế đăng nhập (SĐT + mã 6 số) mới thấy đơn đang chờ: nhận đơn ngay, đăng chuyến, bỏ chuyến, bắt đầu/hoàn thành chuyến, xem công nợ |
| `/tai-xe/don/[mã]` | Link từng đơn để gửi nhóm tài xế. Chưa đăng nhập thì chuyển tới trang đăng nhập, không hiện thông tin chuyến |
| `/admin` | Admin điều phối, gán tài xế, xác nhận tiền, huỷ đơn, ghi hoàn tiền |
| `/admin/tai-xe/[id]` | Công nợ từng tài xế: số dư, ghi nộp/chuyển tiền, phí huỷ, điều chỉnh |
| `/admin/zalo` | Kết nối Zalo OA, liên kết Zalo admin, nhật ký tin đã gửi |
| `/admin/thanh-toan` | Sepay: API key, giao dịch tiền vào, gán tay giao dịch chưa khớp đơn |
| `/admin/xe-rong` | Theo dõi, huỷ chuyến tài xế đăng |
| `/admin/chat` | Hộp thư chat website: xem, tiếp nhận, trả lời khách, trả lại cho AI, dạy AI từ câu trả lời |
| `/admin/tai-lieu` | Nạp file (PDF, DOCX, TXT, MD, CSV), link web hoặc văn bản cho AI tra cứu |
| `/admin/ai` | Bật/tắt AI trên website và Zalo, câu chào, hạn mức, câu trả lời mẫu, chi phí, chat thử |

## Khứ hồi

Khách chọn **Khứ hồi** ở form đặt xe và chọn giờ về. Vẫn là một đơn, một tài xế, một hợp đồng (`orders.return_time`); giá =
giá chiều đi + giá chiều về đã giảm (làm tròn xuống 10.000đ), phí HTX tính trên tổng. Xe bị giữ từ giờ đi tới giờ về khi
kiểm tra trùng chuyến. Bật/tắt, mức giảm và số ngày chờ tối đa ở **Cài đặt → Luật đặt xe**. Chuyến có sẵn chỉ đi một chiều.

## Cẩm nang

Bài viết cho khách tìm trên Google, ở `/cam-nang` (chỉ tiếng Việt). Admin soạn ở **Cẩm nang**, có khung xem trước; bài nháp
không ai ngoài admin thấy. Bài gắn với một nơi đến thì hiện giá đang áp dụng của tuyến đó, và trang tuyến dẫn lại bài. Đừng gõ
giá vào nội dung bài. Địa chỉ trang được giữ cố định sau lần đăng đầu. Hình bìa chọn
theo nơi đến, hình trong bài chèn bằng nút **Chèn hình vào bài**; thêm hình mới thì đặt vào `public/hinh/cam-nang` và khai
báo ở `src/lib/guide-images.ts`. `npm run db:guides` nạp các bài nháp trong
`scripts/guides/`, bỏ qua bài đã có.

## Đánh giá sau chuyến

Chuyến hoàn thành thì khách chấm 1–5 sao và viết nhận xét ngay trên trang đơn (trong 30 ngày, sửa được). Khách đã liên kết
Zalo được nhắn mời; khách khác thì admin bấm **Sao chép lời mời đánh giá** ở trang đơn để gửi tay. Nhận xét chỉ lên web khi
khách đồng ý và admin duyệt ở **Đánh giá**; khách sửa thì phải duyệt lại. Điểm trung bình tính trên mọi đánh giá, kể cả
nhận xét không đăng, và chỉ hiện khi có từ 5 đánh giá.

## Đặt cọc

Mặc định khách phải cọc (= phí HTX) hoặc trả toàn bộ thì chuyến mới chốt. Tắt **Cài đặt → Luật đặt xe → Khách phải
đặt cọc** thì đơn mới không cần cọc: có tài xế là chốt, khách trả tài xế, phí HTX ghi vào công nợ tài xế khi chuyến
hoàn thành. Đơn đã đặt trước khi đổi công tắc giữ nguyên cách thanh toán cũ.

## Huỷ đơn, hoàn tiền, công nợ

| Trường hợp | Tiền của khách |
|---|---|
| Khách huỷ khi còn ≥ 24 giờ (sửa ở Cài đặt → Luật đặt xe), hoặc chưa có tài xế | Hoàn toàn bộ |
| Khách huỷ khi đã có tài xế, còn dưới 24 giờ | HTX giữ khoản cọc (= phí HTX), hoàn phần trả thêm |
| HTX huỷ, hoặc quá giờ đón chưa có tài xế | Hoàn toàn bộ |
| Tài xế bỏ chuyến (tự bỏ hoặc admin gỡ) | Đơn mở lại cho tài xế khác, giữ nguyên giá và tiền khách đã trả. Tài xế bị ghi phí huỷ = phí HTX (tự động nếu đã xác nhận chuyến; admin chọn khi gỡ) |

Hoàn tiền làm tay: khách nhập tài khoản ở trang theo dõi đơn, admin mở tab **Cần hoàn tiền**, quét VietQR
chuyển khoản rồi bấm **Ghi nhận đã hoàn tiền** (khách nhận tin Zalo).

Công nợ tài xế: số dương là tài xế nợ HTX (phí huỷ, phí HTX của đơn không cọc), số âm là HTX đang giữ tiền chuyến của tài xế (khách
thanh toán toàn bộ cho HTX). Admin ghi mỗi lần hai bên chuyển tiền ở `/admin/tai-xe/[id]`.

## Chuyến tài xế đăng

Tài xế đăng chuyến của mình (tuyến, xe, ngày giờ chạy, giá đề xuất). Trên website chuyến hiện như một chuyến có sẵn,
không gọi là "xe rỗng" và không so với giá bảng giá. Giá phải nằm trong khoảng `% thấp nhất` (Cài đặt → Luật đặt xe,
mặc định 50%) đến giá bảng giá. Khách đón đúng giờ tài xế đăng. Khách đặt là đơn vào thẳng trạng thái chờ
thanh toán với tài xế đó; khách huỷ hoặc quá hạn thanh toán thì chuyến mở lại nếu còn kịp giờ, tài xế bỏ chuyến thì
đơn thành đơn thường chờ tài xế khác.

## Đặt xe

- Chỉ nhận xe 4 chỗ và 7 chỗ (`VEHICLE_TYPES` trong `src/lib/labels.ts`). Giá Limousine 9 chỗ cũ vẫn trong CSDL nhưng không hiện.
- Giờ đón chọn theo mốc 15 phút (ngày + danh sách giờ).
- Khách gõ thẳng giá muốn trả hoặc bấm − + (bước 50.000đ), trong khoảng giá thấp nhất đến giá tham khảo.
- Mỗi vùng có địa chỉ mặc định (admin → Vùng & bảng giá), điền sẵn ở ô địa chỉ đón/trả; khách sửa nếu muốn đón tận nơi.

## Tiếng Anh

- Trang khách có bản tiếng Anh dưới `/en` (`/en`, `/en/chuyen-xe`, `/en/don/[mã]`, `/en/tra-cuu`, `/en/chinh-sach`).
  Tiếng Việt vẫn là mặc định, không có tiền tố; `/vi/...` chuyển về đường dẫn không tiền tố. Nút VI/EN ở đầu trang.
- Chữ trên trang nằm ở `src/i18n/vi.ts` và `src/i18n/en.ts` (bản tiếng Anh phải có đủ khoá như bản tiếng Việt).
  Thông báo lỗi từ server được dịch qua `src/i18n/errors.ts`; câu chưa có trong bảng sẽ hiện tiếng Việt.
- Tên vùng tiếng Anh sửa ở admin → Vùng & bảng giá (để trống thì dùng tên tiếng Việt). Địa chỉ mặc định giữ tiếng Việt vì tài xế đọc.
- Đơn lưu ngôn ngữ khách dùng khi đặt (`orders.locale`); link theo dõi trong tin Zalo mở đúng ngôn ngữ đó.
- Admin, trang tài xế, tin Zalo và hợp đồng PDF chỉ có tiếng Việt.

## Tác vụ định kỳ

Gọi `GET /api/cron/tick?key=<CRON_SECRET>` mỗi 5 phút (cron-job.org) để huỷ đơn quá hạn thanh toán
và đơn quá giờ đón chưa có tài xế, gửi tin Zalo nhắc tăng giá / nhắc chuyến, chạy chiến dịch tìm khách tới giờ. Không có cron thì việc huỷ vẫn chạy mỗi khi có người mở
trang đơn / tài xế / admin, nhưng tin nhắc Zalo chỉ gửi khi cron chạy.

## Tìm khách

Xem [docs/huong-dan-tim-khach.md](docs/huong-dan-tim-khach.md). Mã ở `src/lib/leads`, tiện ích Chrome ở `extension/`.

## Ghi chú

- Bảng giá trong seed là **ước tính**, admin sửa lại ở `/admin/bang-gia`.
- Tiền lưu bằng số nguyên (đồng). Mã đơn không có dấu `-` để dùng làm nội dung chuyển khoản.
- Migration `0001_enable_rls` bật RLS cho mọi bảng để khoá REST API công khai của Supabase.
