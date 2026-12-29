import type { ReactNode } from "react";
import type { Metadata } from "next";
import { CalendarCheck2, CalendarX2, ChevronDown, HandCoins, QrCode, ShieldCheck, Tag, Wallet, type LucideIcon } from "lucide-react";
import { formatVnd } from "@/lib/labels";
import { maxDiscountOf, returnOfferOf } from "@/lib/pricing";
import { getSetting, type BookingRules } from "@/lib/settings";
import { dict, isLocale, type Locale } from "@/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/chinh-sach">): Promise<Metadata> {
  const { lang } = await params;
  return { title: dict(isLocale(lang) ? lang : "vi").policy.metaTitle };
}

/** Một mục điều khoản, bấm để mở. */
function Terms({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <details className="group rounded-2xl border bg-background">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-heading text-lg font-semibold [&::-webkit-details-marker]:hidden">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" />
        </span>
        <h3 className="flex-1">{title}</h3>
        <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-5 pb-5 text-[15px] leading-relaxed sm:pl-[4.25rem] [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5">{children}</div>
    </details>
  );
}

/** Tiêu đề trang và các ý chính kèm icon, theo đúng cài đặt cọc, huỷ trong quản trị. */
function PolicyBrief({ rules, company, lang }: { rules: BookingRules; company: string; lang: Locale }) {
  const t = dict(lang).policy;
  const b = t.brief;
  const items: { icon: LucideIcon; text: string[]; bad?: boolean }[] = rules.depositRequired
    ? [
        { icon: HandCoins, text: b.free },
        { icon: QrCode, text: b.deposit(rules.feePercent) },
        { icon: CalendarCheck2, text: b.early(rules.freeCancelHours) },
        { icon: CalendarX2, text: b.late(rules.freeCancelHours), bad: true },
      ]
    : [
        { icon: HandCoins, text: b.noDeposit },
        { icon: Wallet, text: b.payAfter },
        { icon: CalendarCheck2, text: b.cancelFree },
      ];
  return (
    <>
      <h1 className="font-heading text-2xl font-bold sm:text-3xl">{t.title}</h1>
      <p className="mt-2 text-muted-foreground">{t.scope(company)}</p>
      <ul className={`mt-6 grid gap-3 sm:gap-4 ${items.length > 3 ? "grid-cols-2" : "sm:grid-cols-3"}`}>
        {items.map(({ icon: Icon, text: [title, note], bad }) => (
          <li key={title} className="flex flex-col items-center gap-1 rounded-2xl border bg-background p-4 text-center sm:p-6">
            <span className={`mb-2 grid size-14 place-items-center rounded-full ${bad ? "bg-brand-black text-white" : "bg-primary text-primary-foreground"}`}>
              <Icon className="size-7" />
            </span>
            <b className="font-heading leading-snug sm:text-lg">{title}</b>
            <span className="text-sm text-muted-foreground">{note}</span>
          </li>
        ))}
      </ul>
      <h2 className="mt-10 font-heading text-xl font-bold sm:text-2xl">{t.detail}</h2>
    </>
  );
}

export default async function PolicyPage({ params }: PageProps<"/[lang]/chinh-sach">) {
  const { lang } = await params;
  const [rules, company] = await Promise.all([getSetting("booking_rules"), getSetting("company")]);
  const maxDiscount = maxDiscountOf(rules);
  const returnOffer = returnOfferOf(rules);
  if (lang === "en") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <PolicyBrief rules={rules} company={company.name} lang={lang === "en" ? "en" : "vi"} />
<div className="mt-4 grid gap-3">
<Terms icon={Tag} title={maxDiscount > 0 ? "Prices and offers" : "Prices"}>
          <ul>
            <li>Prices shown are one-way fares for the whole car, including fuel, tolls and the driver.</li>
            {returnOffer && (
              <li>
                Round trip: the same car and driver take you both ways on one booking{returnOffer.discountPercent > 0 && `, with ${returnOffer.discountPercent}% off the return fare`}. The
                return pickup must be within {returnOffer.maxDays} {returnOffer.maxDays === 1 ? "day" : "days"} of the first. The cancellation terms below count from the first pickup.
              </li>
            )}
            {maxDiscount > 0 && (
              <>
                <li>You may offer up to {formatVnd(maxDiscount)} below the reference fare. The lower the offer, the longer it may take to find a driver, or none may accept.</li>
                <li>If no driver accepts within {rules.noDriverRemindMinutes} minutes, you can raise your offer on the booking page.</li>
              </>
            )}
          </ul>
</Terms>
<Terms icon={Wallet} title="Payment">
          <ul>
{rules.depositRequired ? (
<>
            <li>Booking is free. You only pay once a driver accepts and you agree.</li>
            <li>You choose a {rules.feePercent}% deposit or the full fare, paid by bank transfer to the cooperative&apos;s account with the VietQR code within {rules.paymentTimeoutMinutes} minutes. If the time runs out, the booking is cancelled automatically so the driver can take other trips.</li>
            <li>If you pay a deposit, you pay the rest directly to the driver on the day.</li>
            <li>After paying you receive an electronic transport contract and the driver&apos;s phone number. For a VAT invoice, please call our hotline{company.hotline && ` ${company.hotline}`}.</li>
</>
) : (
<>
<li>No deposit is needed. Your trip is confirmed when a driver accepts.</li>
<li>You pay the driver directly at the end of the trip, exactly the agreed fare.</li>
<li>Once confirmed you receive an electronic transport contract and the driver&apos;s phone number. For a VAT invoice, please call our hotline{company.hotline && ` ${company.hotline}`}.</li>
</>
)}
          </ul>
</Terms>
<Terms icon={CalendarX2} title="Cancellation">
          <ul>
{rules.depositRequired ? (
<>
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
</>
) : (
<>
<li>Cancelling before pickup is free. Please cancel as early as you can so the driver can take another trip.</li>
<li>If the driver cannot make the trip, we find another driver at the same fare.</li>
</>
)}
          </ul>
</Terms>
<Terms icon={ShieldCheck} title="Personal information">
          <p>Your name, phone number and addresses are used only to carry out the trip and draw up the transport contract. Your phone number is shared with the driver only once the trip is confirmed.</p>
          <p className="mt-2">While your booking waits for a driver, its code, route, pickup time, car type, number of passengers and fare are shown to the cooperative&apos;s drivers so they can accept it. Signed-in drivers also see the pickup and drop-off addresses and your notes, but not your name or phone number.</p>
          <p className="mt-2">If you review a trip, the cooperative sees your review with your booking. A comment is published on the website only if you agree, with your short name and the route, never your phone number. To have it removed, contact us.</p>
          <p className="mt-2">Messages you send in the website chat are stored so we can help you. They are processed by an AI service to write replies, and our staff can read them.</p>
</Terms>
</div>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <PolicyBrief rules={rules} company={company.name} lang={lang === "en" ? "en" : "vi"} />
<div className="mt-4 grid gap-3">
<Terms icon={Tag} title={maxDiscount > 0 ? "Giá và trả giá" : "Giá chuyến"}>
        <ul>
          <li>Giá hiển thị là giá trọn gói một chiều, đã gồm xăng, phí cầu đường và tài xế.</li>
          {returnOffer && (
            <li>
              Khứ hồi: một đơn, cùng một xe và tài xế chạy cả hai chiều{returnOffer.discountPercent > 0 && `, chiều về giảm ${returnOffer.discountPercent}% giá bảng`}. Giờ về cách
              giờ đi tối đa {returnOffer.maxDays} ngày. Thời hạn huỷ bên dưới tính theo giờ đón chiều đi.
            </li>
          )}
          {maxDiscount > 0 && (
            <>
              <li>Bạn có thể đề xuất giá thấp hơn giá tham khảo tối đa {formatVnd(maxDiscount)}. Giá càng thấp càng có thể lâu mới có tài xế nhận, hoặc không có.</li>
              <li>Sau {rules.noDriverRemindMinutes} phút chưa có tài xế nhận, bạn có thể tăng giá trên trang theo dõi đơn.</li>
            </>
          )}
        </ul>
</Terms>
<Terms icon={Wallet} title="Thanh toán">
        <ul>
{rules.depositRequired ? (
<>
          <li>Đặt xe chưa mất tiền. Chỉ khi có tài xế nhận đơn và bạn đồng ý, bạn mới thanh toán.</li>
          <li>Bạn chọn cọc {rules.feePercent}% giá chuyến hoặc thanh toán toàn bộ, chuyển khoản vào tài khoản của HTX bằng mã VietQR trong {rules.paymentTimeoutMinutes} phút. Quá hạn, đơn tự huỷ để tài xế nhận chuyến khác.</li>
          <li>Nếu cọc, phần còn lại bạn thanh toán trực tiếp cho tài xế khi đi.</li>
          <li>Sau khi thanh toán, bạn nhận hợp đồng vận chuyển điện tử và số điện thoại tài xế. Cần hoá đơn VAT, vui lòng liên hệ hotline{company.hotline && ` ${company.hotline}`}.</li>
</>
) : (
<>
<li>Không cần đặt cọc. Có tài xế nhận là chuyến được chốt.</li>
<li>Bạn trả trực tiếp cho tài xế khi kết thúc chuyến, đúng giá đã chốt.</li>
<li>Khi chuyến chốt, bạn nhận hợp đồng vận chuyển điện tử và số điện thoại tài xế. Cần hoá đơn VAT, vui lòng liên hệ hotline{company.hotline && ` ${company.hotline}`}.</li>
</>
)}
        </ul>
</Terms>
<Terms icon={CalendarX2} title="Huỷ chuyến">
        <ul>
{rules.depositRequired ? (
<>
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
</>
) : (
<>
<li>Huỷ trước giờ đón không mất phí. Vui lòng huỷ sớm nhất có thể để tài xế nhận chuyến khác.</li>
<li>Tài xế không chạy được chuyến: HTX tìm tài xế khác, giữ nguyên giá.</li>
</>
)}
        </ul>
</Terms>
<Terms icon={ShieldCheck} title="Thông tin cá nhân">
        <p>Họ tên, số điện thoại và địa chỉ chỉ dùng để thực hiện chuyến đi và lập hợp đồng vận chuyển. Số điện thoại chỉ chia sẻ cho tài xế sau khi chuyến được chốt.</p>
        <p className="mt-2">Trong lúc chờ tài xế, mã đơn, tuyến, giờ đón, loại xe, số khách và giá được gửi tới tài xế của HTX để họ nhận chuyến, không hiện công khai trên website. Tài xế đã đăng nhập xem thêm được địa chỉ và ghi chú, nhưng không thấy họ tên và số điện thoại của bạn.</p>
        <p className="mt-2">Khi bạn đánh giá chuyến đi, HTX xem được đánh giá kèm đơn của bạn. Nhận xét chỉ được đăng lên website khi bạn đồng ý, kèm tên rút gọn và tuyến đã đi, không kèm số điện thoại. Muốn gỡ xuống, bạn liên hệ HTX.</p>
        <p className="mt-2">Tin nhắn bạn gửi ở khung chat website được lưu để hỗ trợ bạn, được gửi tới dịch vụ AI để soạn câu trả lời, và nhân viên HTX có thể đọc.</p>
</Terms>
</div>
    </main>
  );
}
