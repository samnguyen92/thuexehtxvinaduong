# Hướng dẫn triển khai lên Vercel + Supabase

Đưa **Thuê xe Vinaduong** lên `https://thuexe.vinaduong.com`. Code lấy từ GitHub `samnguyen92/thuexehtxvinaduong`, nhánh `main`. Mỗi lần có commit mới, Vercel tự triển khai lại.

Thời gian làm: khoảng 30–45 phút.

---

## 1. Chuẩn bị

- Tài khoản [Supabase](https://supabase.com) (gói Free đủ để bắt đầu; tối đa 2 project miễn phí).
- Tài khoản [Vercel](https://vercel.com) đăng nhập bằng GitHub. Lưu ý: gói **Hobby** miễn phí chỉ cho mục đích phi thương mại. App bán dịch vụ thật nên dùng gói **Pro**.
- Quyền sửa DNS của tên miền `vinaduong.com` (nơi bạn mua tên miền hoặc Cloudflare).
- Trên máy tính: Node.js 22 trở lên và bản sao repo (đã có ở `~/Projects/thuexehtxvinaduong`).

### Tạo khoá bí mật

Chạy trên máy, mỗi lệnh ra một khoá, lưu vào trình quản lý mật khẩu:

```bash
openssl rand -base64 32
```

```bash
openssl rand -hex 24
```

| Biến | Tạo bằng | Ghi chú |
|---|---|---|
| `SESSION_PASSWORD` | `openssl rand -base64 32` | Mã hoá cookie đăng nhập của admin và tài xế. Đổi khoá thì mọi người phải đăng nhập lại. |
| `CRON_SECRET` | `openssl rand -hex 24` | Bảo vệ đường dẫn tác vụ định kỳ. |

---

## 2. Tạo cơ sở dữ liệu Supabase

1. [supabase.com/dashboard](https://supabase.com/dashboard) → **New project**.
   - **Name:** `thuexe-vinaduong`
   - **Region:** **Northeast Asia (Tokyo)**, cùng khu vực với máy chủ Vercel `hnd1` đặt trong `vercel.json` để trang nhanh.
   - **Database password:** chỉ dùng chữ và số (khỏi phải mã hoá ký tự đặc biệt). Lưu lại.
2. Khi project tạo xong, bấm **Connect** ở đầu trang, sao chép hai chuỗi (thay `[YOUR-PASSWORD]` bằng mật khẩu):
   - **Transaction pooler** (cổng `6543`) → `DATABASE_URL`
   - **Session pooler** (cổng `5432`) → `DIRECT_URL`
3. Khuyến nghị: **Project Settings → Data API** → tắt Data API. App kết nối thẳng Postgres; migration cũng đã bật RLS cho mọi bảng.

## 3. Tạo bảng và tài khoản admin

Trong thư mục repo trên máy, tạo file `.env.supabase` (đã bị `.gitignore` chặn, không lên GitHub):

```bash
DATABASE_URL=<Transaction pooler, cổng 6543>
DIRECT_URL=<Session pooler, cổng 5432>
ADMIN_EMAIL=admin@vinaduong.com
ADMIN_NAME=Quản trị viên
ADMIN_PASSWORD=<mật khẩu đăng nhập admin, ít nhất 8 ký tự>
```

`ADMIN_PASSWORD` chỉ dùng lúc tạo tài khoản lần đầu. Đổi mật khẩu sau này: **Cài đặt → Mật khẩu đăng nhập** trong trang quản trị (sửa file `.env` không có tác dụng).

Chạy:

```bash
ENV_FILE=.env.supabase npm run db:setup
```

Kết quả mong đợi: `✓ Đã chạy migration`, `✓ Đã tạo admin`, `✓ 7 vùng`, `✓ Bảng giá: thêm 36/36 dòng`. **Không** thêm `--demo` trên production.

> Mỗi lần cập nhật code có file mới trong `drizzle/`, chạy `ENV_FILE=.env.supabase npm run db:migrate` **trước** khi Vercel triển khai bản mới.

## 4. Tạo project trên Vercel

1. [vercel.com/new](https://vercel.com/new) → **Import** repo `samnguyen92/thuexehtxvinaduong`.
2. Framework: Next.js (tự nhận). Root directory, build command: để mặc định.
3. **Environment Variables** (áp dụng cho Production và Preview):

   | Biến | Giá trị |
   |---|---|
   | `DATABASE_URL` | Chuỗi **Transaction pooler** (cổng 6543) |
   | `SESSION_PASSWORD` | khoá đã tạo |
   | `CRON_SECRET` | khoá đã tạo |
   | `APP_URL` | `https://thuexe.vinaduong.com` (không có `/` ở cuối) |

   Không cần `DIRECT_URL`, `ADMIN_*` trên Vercel.
4. Bấm **Deploy**. Trang chủ được dựng sẵn lúc build nên build cần kết nối được CSDL: nếu build lỗi kết nối, kiểm tra lại `DATABASE_URL`.
5. Vùng máy chủ đã đặt sẵn là Tokyo (`hnd1`) trong `vercel.json`, cùng vùng với Supabase. Nếu sau này chuyển Supabase sang vùng khác, đổi `regions` cho khớp.

## 5. Gắn tên miền thuexe.vinaduong.com

1. Vercel → project → **Settings → Domains** → thêm `thuexe.vinaduong.com`.
2. Vercel hiện bản ghi DNS cần thêm, thường là:

   | Loại | Tên | Giá trị |
   |---|---|---|
   | `CNAME` | `thuexe` | `cname.vercel-dns.com` (hoặc giá trị Vercel hiển thị) |

3. Thêm bản ghi đó ở nơi quản lý DNS của `vinaduong.com`. Nếu dùng Cloudflare, để **DNS only** (mây xám) để Vercel cấp SSL.
4. Đợi Vercel báo **Valid Configuration** và có SSL (vài phút tới vài giờ).
5. Nếu `APP_URL` lúc đầu đặt khác, sửa lại thành tên miền thật rồi **Redeploy**.

## 6. Tác vụ định kỳ (huỷ đơn quá hạn)

`vercel.json` đã có cron chạy mỗi ngày một lần (giới hạn của gói Hobby). Để đơn quá hạn thanh toán được huỷ đúng giờ và tin Zalo nhắc tăng giá / nhắc chuyến gửi kịp, thêm cron ngoài chạy **mỗi 5 phút**:

1. [cron-job.org](https://cron-job.org) → tạo tài khoản → **Create cronjob**.
2. URL: `https://thuexe.vinaduong.com/api/cron/tick?key=<CRON_SECRET>`
3. Schedule: Every 5 minutes. Lưu.

Không có cron thì việc huỷ vẫn chạy mỗi khi có người mở trang đơn, trang tài xế hoặc trang admin, chỉ là có thể trễ.

## 7. Kiểm tra sau triển khai

| Mở | Mong đợi |
|---|---|
| `https://thuexe.vinaduong.com/api/health` | `{"ok":true,"db":"ok",...}` |
| `https://thuexe.vinaduong.com/` | Trang đặt xe, bảng giá 6 tuyến |
| `https://thuexe.vinaduong.com/admin` | Trang đăng nhập admin |
| `https://thuexe.vinaduong.com/tai-xe` | Trang đăng nhập tài xế |

## 8. Cấu hình trong trang admin

Đăng nhập `/admin` bằng `ADMIN_EMAIL` / `ADMIN_PASSWORD`:

1. **Cài đặt → Thông tin công ty:** tên đầy đủ, mã số thuế, số giấy phép kinh doanh vận tải, địa chỉ, hotline, email, link Zalo OA.
2. **Cài đặt → Tài khoản nhận tiền:** ngân hàng, số tài khoản, tên chủ tài khoản của HTX. Thiếu mục này khách không thấy mã VietQR.
3. **Cài đặt → Luật đặt xe:** kiểm tra phí 10%, trả giá tối đa 100.000đ (có công tắc **Cho khách trả giá**), hạn thanh toán 30 phút, huỷ miễn phí trước 24 giờ, công tắc **Khách phải đặt cọc**.
4. **Vùng & bảng giá:** duyệt lại giá ước tính, sửa theo giá HTX muốn.
5. **Xe:** nhập xe của HTX kèm biển số và **số phù hiệu** (in vào hợp đồng).
6. **Tài xế:** nhập tài xế, đặt mã 6 số cho từng người, gửi cho họ link `https://thuexe.vinaduong.com/tai-xe`.
7. **Zalo OA:** kết nối OA để tự báo đơn cho tài xế và khách, xem [huong-dan-zalo-oa.md](huong-dan-zalo-oa.md).
8. **Thanh toán tự động:** nối Sepay để đơn tự xác nhận khi khách chuyển khoản, xem [huong-dan-sepay.md](huong-dan-sepay.md).
9. **AI đặt xe:** dán key OpenRouter (dùng chung với chatbot) để AI trả lời khách nhắn Zalo OA, xem [huong-dan-ai-dat-xe.md](huong-dan-ai-dat-xe.md).
10. **Telegram:** nối bot để báo việc vào nhóm nhân viên, duyệt tài xế ngay trong nhóm, xem [huong-dan-telegram.md](huong-dan-telegram.md).

## 9. Chạy thử trước khi mở cho khách

1. Đặt một chuyến thật với giá thấp từ điện thoại của bạn.
2. Dùng tài khoản một tài xế nhận đơn.
3. Chuyển khoản số tiền nhỏ đúng nội dung mã đơn, rồi vào admin bấm **Xác nhận đã nhận tiền**.
4. Mở hợp đồng PDF, kiểm tra thông tin công ty, xe, phù hiệu.
5. Huỷ đơn thử trong admin.

## 10. Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Build lỗi `Thiếu biến môi trường DATABASE_URL` | Thêm biến trên Vercel rồi Redeploy. |
| `/api/health` trả `db: error` | Sai chuỗi kết nối hoặc mật khẩu; dùng đúng **Transaction pooler** cổng 6543. |
| Đăng nhập xong vẫn bị đưa về trang đăng nhập | `SESSION_PASSWORD` thiếu hoặc ngắn hơn 32 ký tự. |
| Khách không thấy mã VietQR | Chưa nhập tài khoản nhận tiền ở Cài đặt. |
| Đổi bảng giá/thông tin công ty mà trang chủ chưa đổi | Đợi vài giây rồi tải lại; trang chủ tự làm mới sau khi lưu. |
