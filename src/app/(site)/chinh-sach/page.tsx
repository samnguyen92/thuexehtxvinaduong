import type { Metadata } from "next";
import { formatVnd } from "@/lib/labels";
import { getSetting } from "@/lib/settings";

export const metadata: Metadata = { title: "Chính sách đặt xe & huỷ chuyến" };

export default async function PolicyPage() {
  const [rules, company] = await Promise.all([getSetting("booking_rules"), getSetting("company")]);
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <article className="rounded-2xl border bg-background p-6 text-[15px] leading-relaxed [&_h2]:mt-6 [&_h2]:font-heading [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="font-heading text-2xl font-bold">Chính sách đặt xe & huỷ chuyến</h1>
        <p className="mt-2 text-muted-foreground">Áp dụng cho mọi chuyến đặt qua website của {company.name}.</p>

        <h2>Giá và trả giá</h2>
        <ul>
          <li>Giá hiển thị là giá trọn gói một chiều, đã gồm xăng, phí cầu đường và tài xế.</li>
          <li>Bạn có thể đề xuất giá thấp hơn giá tham khảo tối đa {formatVnd(rules.maxDiscount)}. Giá càng thấp càng có thể lâu mới có tài xế nhận, hoặc không có.</li>
          <li>Sau {rules.noDriverRemindMinutes} phút chưa có tài xế nhận, bạn có thể tăng giá trên trang theo dõi đơn.</li>
        </ul>

        <h2>Thanh toán</h2>
        <ul>
          <li>Đặt xe chưa mất tiền. Chỉ khi có tài xế nhận đơn và bạn đồng ý, bạn mới thanh toán.</li>
          <li>Bạn chọn cọc {rules.feePercent}% giá chuyến hoặc thanh toán toàn bộ, chuyển khoản vào tài khoản của HTX bằng mã VietQR trong {rules.paymentTimeoutMinutes} phút. Quá hạn, đơn tự huỷ để tài xế nhận chuyến khác.</li>
          <li>Nếu cọc, phần còn lại bạn thanh toán trực tiếp cho tài xế khi đi.</li>
          <li>Sau khi thanh toán, bạn nhận hợp đồng vận chuyển điện tử và số điện thoại tài xế. Cần hoá đơn VAT, vui lòng liên hệ hotline{company.hotline && ` ${company.hotline}`}.</li>
        </ul>

        <h2>Huỷ chuyến</h2>
        <ul>
          <li>Huỷ khi chưa thanh toán: không mất phí.</li>
          <li>Huỷ trước giờ đón từ {rules.freeCancelHours} giờ trở lên: được hoàn toàn bộ tiền đã chuyển.</li>
          <li>
            Huỷ trong vòng {rules.freeCancelHours} giờ trước giờ đón: HTX giữ khoản cọc ({rules.feePercent}% giá chuyến) để bù cho tài xế
            đã giữ lịch. Nếu bạn đã thanh toán toàn bộ, phần còn lại được hoàn.
          </li>
          <li>
            Tài xế không chạy được chuyến: HTX tìm tài xế khác, giữ nguyên giá và số tiền bạn đã trả. Nếu bạn không muốn chờ, bạn
            huỷ và được hoàn toàn bộ.
          </li>
          <li>HTX huỷ hoặc không có tài xế nhận trước giờ đón: hoàn toàn bộ tiền đã chuyển.</li>
          <li>Tiền hoàn được chuyển khoản vào tài khoản bạn nhập trên trang theo dõi đơn.</li>
        </ul>

        <h2>Thông tin cá nhân</h2>
        <p>Họ tên, số điện thoại và địa chỉ chỉ dùng để thực hiện chuyến đi và lập hợp đồng vận chuyển. Số điện thoại chỉ chia sẻ cho tài xế sau khi bạn đã thanh toán.</p>
      </article>
    </main>
  );
}
