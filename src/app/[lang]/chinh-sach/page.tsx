import type { Metadata } from "next";
import { formatVnd } from "@/lib/labels";
import { getSetting } from "@/lib/settings";
import { dict, isLocale } from "@/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/chinh-sach">): Promise<Metadata> {
  const { lang } = await params;
  return { title: dict(isLocale(lang) ? lang : "vi").policy.metaTitle };
}

const ARTICLE =
  "rounded-2xl border bg-background p-6 text-[15px] leading-relaxed [&_h2]:mt-6 [&_h2]:font-heading [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5";

export default async function PolicyPage({ params }: PageProps<"/[lang]/chinh-sach">) {
  const { lang } = await params;
  const [rules, company] = await Promise.all([getSetting("booking_rules"), getSetting("company")]);
  if (lang === "en") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <article className={ARTICLE}>
          <h1 className="font-heading text-2xl font-bold">Booking & cancellation policy</h1>
          <p className="mt-2 text-muted-foreground">Applies to every trip booked on the website of {company.name}.</p>

          <h2>Prices and offers</h2>
          <ul>
            <li>Prices shown are one-way fares for the whole car, including fuel, tolls and the driver.</li>
            <li>You may offer up to {formatVnd(rules.maxDiscount)} below the reference fare. The lower the offer, the longer it may take to find a driver, or none may accept.</li>
            <li>If no driver accepts within {rules.noDriverRemindMinutes} minutes, you can raise your offer on the booking page.</li>
          </ul>

          <h2>Payment</h2>
          <ul>
            <li>Booking is free. You only pay once a driver accepts and you agree.</li>
            <li>You choose a {rules.feePercent}% deposit or the full fare, paid by bank transfer to the cooperative&apos;s account with the VietQR code within {rules.paymentTimeoutMinutes} minutes. If the time runs out, the booking is cancelled automatically so the driver can take other trips.</li>
            <li>If you pay a deposit, you pay the rest directly to the driver on the day.</li>
            <li>After paying you receive an electronic transport contract and the driver&apos;s phone number. For a VAT invoice, please call our hotline{company.hotline && ` ${company.hotline}`}.</li>
          </ul>

          <h2>Cancellation</h2>
          <ul>
            <li>Cancelling before payment: free.</li>
            <li>Cancelling {rules.freeCancelHours} hours or more before pickup: full refund of what you paid.</li>
            <li>
              Cancelling within {rules.freeCancelHours} hours of pickup: the cooperative keeps the deposit ({rules.feePercent}% of the fare) to
              compensate the driver who held the time. If you paid in full, the rest is refunded.
            </li>
            <li>
              If the driver cannot make the trip, we find another driver at the same fare, keeping what you already paid. If you
              would rather not wait, you can cancel for a full refund.
            </li>
            <li>If the cooperative cancels, or no driver accepts before pickup: full refund.</li>
            <li>Refunds are sent by bank transfer to the account you enter on the booking page.</li>
          </ul>

          <h2>Personal information</h2>
          <p>Your name, phone number and addresses are used only to carry out the trip and draw up the transport contract. Your phone number is shared with the driver only after you have paid.</p>
          <p className="mt-2">While your booking waits for a driver, its code, route, pickup time, car type, number of passengers and fare are shown publicly so drivers can apply. Your name, phone number, addresses and notes are not shown there.</p>
          <p className="mt-2">Messages you send in the website chat are stored so we can help you. They are processed by an AI service to write replies, and our staff can read them.</p>
        </article>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <article className={ARTICLE}>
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
        <p className="mt-2">Trong lúc chờ tài xế, mã đơn, tuyến, giờ đón, loại xe, số khách và giá được hiện công khai để tài xế đăng ký. Họ tên, số điện thoại, địa chỉ và ghi chú của bạn không hiện ở đó.</p>
        <p className="mt-2">Tin nhắn bạn gửi ở khung chat website được lưu để hỗ trợ bạn, được gửi tới dịch vụ AI để soạn câu trả lời, và nhân viên HTX có thể đọc.</p>
      </article>
    </main>
  );
}
