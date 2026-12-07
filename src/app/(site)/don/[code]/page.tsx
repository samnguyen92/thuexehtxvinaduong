import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  Car,
  CircleCheck,
  FileText,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Users,
  XCircle,
} from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { CopyButton } from "@/components/copy-button";
import { Countdown } from "@/components/countdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ORDER_STATUS_LABELS, VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { expireOverdueOrders, loadOrderForCustomer } from "@/lib/orders";
import { formatPhone } from "@/lib/phone";
import { priceBreakdown } from "@/lib/pricing";
import { getSetting } from "@/lib/settings";
import { formatDateTime, nowMs } from "@/lib/time";
import { transferContent, vietQrImageUrl } from "@/lib/vietqr";
import { getZalo, oaChatUrl, zaloReady } from "@/lib/zalo/client";
import { ensureLinkCode } from "@/lib/zalo/link";
import { ZaloLinkCard } from "@/components/zalo-link-card";
import { cancelSettlement } from "@/lib/cancel-policy";
import { CancelOrder, PaymentChoice, RaisePrice, RefundAccountForm } from "./customer-controls";

export const metadata: Metadata = { title: "Đơn đặt xe", robots: { index: false, follow: false } };

export default async function OrderPage({ params, searchParams }: PageProps<"/don/[code]">) {
  const { code } = await params;
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  const isNew = sp.moi === "1";

  await expireOverdueOrders();
  const order = await loadOrderForCustomer(code, token);
  if (!order) notFound();
  const [bank, company, rules, zalo] = await Promise.all([
    getSetting("bank"),
    getSetting("company"),
    getSetting("booking_rules"),
    getZalo(),
  ]);
  // Mời khách nhận thông báo qua Zalo khi đơn còn đang xử lý.
  const zaloInvite =
    zaloReady(zalo) && !order.zaloUserId && ["PENDING_DRIVER", "DRIVER_ASSIGNED", "CONFIRMED"].includes(order.status)
      ? await ensureLinkCode("ORDER", order.id)
      : null;

  const s = order.status;
  const live = s === "PENDING_DRIVER" || s === "DRIVER_ASSIGNED";
  const waitingMinutes = (nowMs() - order.createdAt.getTime()) / 60_000;
  const content = transferContent(order.code);
  const unpaid = order.amountDue - order.amountPaid;
  const qr = s === "DRIVER_ASSIGNED" && unpaid > 0 ? vietQrImageUrl(bank, unpaid, content) : null;
  const deposit = priceBreakdown(order.totalPrice, order.feePercent, "DEPOSIT").amountDue;
  const payDriver = order.totalPrice - order.amountPaid;
  const settle = cancelSettlement(order, "CUSTOMER", rules.freeCancelHours, nowMs());
  const cancelWarning =
    order.amountPaid > 0
      ? settle.forfeit > 0
        ? `Còn dưới ${rules.freeCancelHours} giờ tới giờ đón: HTX giữ ${formatVnd(settle.forfeit)} tiền cọc${settle.refund > 0 ? `, hoàn lại ${formatVnd(settle.refund)}` : ""}.`
        : `Bạn được hoàn toàn bộ ${formatVnd(settle.refund)} đã chuyển.`
      : undefined;
  const refundLeft = order.refundAmount - order.refundedAmount;
  const contractUrl = `/don/${order.code}/hop-dong?t=${token}`;

  return (
    <main className="mx-auto grid max-w-xl gap-4 px-4 py-6">
      {live && <AutoRefresh seconds={20} />}

      {isNew && s === "PENDING_DRIVER" && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="flex items-center gap-2 font-medium">
            <CircleCheck className="size-4" /> Đã gửi yêu cầu đặt xe
          </p>
          <p className="mt-1">
            Hãy <b>lưu lại trang này</b> (hoặc nhớ mã đơn <b>{order.code}</b> và SĐT) để theo dõi. Trang tự cập nhật khi có tài
            xế nhận.
          </p>
        </div>
      )}

      {/* Thông tin chuyến */}
      <section className="rounded-2xl border bg-background p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            Mã đơn <span className="font-semibold text-foreground">{order.code}</span>
          </p>
          <Badge
            variant={s === "CANCELLED" ? "destructive" : "default"}
            className={s === "CONFIRMED" || s === "COMPLETED" ? "bg-emerald-600" : undefined}
          >
            {ORDER_STATUS_LABELS[s]}
          </Badge>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-2 font-heading text-xl font-semibold">
          {order.originZone.name} <ArrowRight className="size-4 text-muted-foreground" /> {order.destinationZone.name}
        </p>
        <ul className="mt-3 grid gap-2 text-sm">
          <li className="flex gap-2">
            <CalendarClock className="size-4 shrink-0 text-muted-foreground" /> {formatDateTime(order.pickupTime)}
          </li>
          <li className="flex gap-2">
            <MapPin className="size-4 shrink-0 text-muted-foreground" />
            <span>
              Đón: {order.pickupAddress}
              <br />
              Trả: {order.dropoffAddress}
            </span>
          </li>
          <li className="flex gap-2">
            <Users className="size-4 shrink-0 text-muted-foreground" /> {VEHICLE_LABELS[order.vehicleType]} · {order.passengerCount}{" "}
            khách
          </li>
        </ul>
        <div className="mt-3 flex items-baseline justify-between border-t pt-3">
          <span className="text-sm text-muted-foreground">Giá trọn gói</span>
          <span className="font-heading text-xl font-bold tabular-nums">{formatVnd(order.totalPrice)}</span>
        </div>
      </section>

      {zaloInvite && (
        <ZaloLinkCard code={zaloInvite} oaUrl={oaChatUrl(zalo, company.zaloOaUrl)} title="Nhận thông báo qua Zalo">
          Báo ngay khi có tài xế nhận, khi HTX nhận được tiền và trước giờ đón, không cần mở lại trang này.
        </ZaloLinkCard>
      )}
      {order.zaloUserId && live && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <MessageCircle className="size-4" /> Đã bật thông báo Zalo cho đơn này.
        </p>
      )}

      {s === "PENDING_DRIVER" && (
        <section className="grid gap-4 rounded-2xl border bg-background p-4">
          <div className="flex gap-3">
            <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-primary" />
            <div>
              <p className="font-medium">{order.amountPaid > 0 ? "Đang tìm tài xế khác" : "Đang tìm tài xế HTX"}</p>
              <p className="text-sm text-muted-foreground">
                {order.amountPaid > 0
                  ? `Tài xế trước không chạy được chuyến này. Giá và ${formatVnd(order.amountPaid)} bạn đã trả giữ nguyên; có tài xế mới là chuyến được xác nhận ngay. Nếu không muốn chờ, bạn có thể huỷ và được hoàn toàn bộ.`
                  : "Đơn đã gửi tới tài xế HTX. Khi có người nhận, trang này hiện thông tin xe và mã thanh toán."}
              </p>
            </div>
          </div>
          {order.amountPaid === 0 && (waitingMinutes >= rules.noDriverRemindMinutes || order.totalPrice < order.referencePrice) && (
            <div className="rounded-lg bg-muted p-3">
              {waitingMinutes >= rules.noDriverRemindMinutes && (
                <p className="mb-2 text-sm text-muted-foreground">
                  Đã {Math.floor(waitingMinutes)} phút chưa có tài xế nhận ở mức giá này.
                </p>
              )}
              <RaisePrice code={order.code} token={token} current={order.totalPrice} reference={order.referencePrice} />
            </div>
          )}
        </section>
      )}

      {order.driver && order.vehicle && s !== "CANCELLED" && (
        <section className="rounded-2xl border bg-background p-4">
          <p className="flex items-center gap-2 font-medium">
            <BadgeCheck className="size-5 text-emerald-600" /> Tài xế HTX đã nhận chuyến
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-muted-foreground">Tài xế</p>
              <p className="font-medium">{order.driver.fullName}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Xe</p>
              <p className="flex items-center gap-1.5 font-medium">
                <Car className="size-4" /> {order.vehicle.licensePlate}
              </p>
              <p className="text-xs text-muted-foreground">
                {[order.vehicle.model, order.vehicle.color].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          {(s === "CONFIRMED" || s === "IN_PROGRESS") && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button render={<a href={`tel:${order.driver.phone}`} />} nativeButton={false}>
                <Phone /> Gọi {formatPhone(order.driver.phone)}
              </Button>
              <Button variant="outline" render={<a href={`https://zalo.me/${order.driver.phone}`} target="_blank" rel="noopener" />} nativeButton={false}>
                <MessageCircle /> Zalo
              </Button>
            </div>
          )}
          {s === "DRIVER_ASSIGNED" && (
            <p className="mt-3 text-xs text-muted-foreground">Số điện thoại tài xế hiện sau khi bạn thanh toán.</p>
          )}
        </section>
      )}

      {s === "DRIVER_ASSIGNED" && (
        <section className="grid gap-4 rounded-2xl border-2 border-primary bg-background p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">Thanh toán để giữ chuyến</p>
            {order.paymentDeadline && (
              <p className="rounded-md bg-primary/10 px-2 py-1 text-sm font-semibold text-primary">
                Còn <Countdown to={order.paymentDeadline.toISOString()} expiredText="hết hạn" />
              </p>
            )}
          </div>
          {order.amountPaid === 0 && (
            <PaymentChoice
              code={order.code}
              token={token}
              mode={order.paymentMode}
              deposit={deposit}
              total={order.totalPrice}
              feePercent={order.feePercent}
            />
          )}
          {order.amountPaid > 0 && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              HTX đã nhận {formatVnd(order.amountPaid)}, còn thiếu {formatVnd(unpaid)}.
            </p>
          )}
          {qr ? (
            <div className="grid gap-3 sm:grid-cols-[12rem_1fr] sm:items-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh QR động từ VietQR */}
              <img src={qr} alt={`Mã VietQR chuyển ${formatVnd(unpaid)}`} width={192} height={192} className="mx-auto rounded-lg border" />
              <dl className="grid gap-2 text-sm">
                <div>
                  <dt className="text-muted-foreground">Ngân hàng</dt>
                  <dd className="font-medium">{bank.bankName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Số tài khoản</dt>
                  <dd className="flex items-center gap-2 font-medium tabular-nums">
                    {bank.accountNumber} <CopyButton text={bank.accountNumber} size="icon-sm" variant="ghost" />
                  </dd>
                  <dd className="text-xs text-muted-foreground">{bank.accountName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Số tiền</dt>
                  <dd className="flex items-center gap-2 font-semibold tabular-nums">
                    {formatVnd(unpaid)} <CopyButton text={String(unpaid)} size="icon-sm" variant="ghost" />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Nội dung chuyển khoản</dt>
                  <dd className="flex items-center gap-2 font-semibold">
                    {content} <CopyButton text={content} size="icon-sm" variant="ghost" />
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              HTX đang cập nhật tài khoản nhận tiền. Vui lòng gọi hotline {company.hotline} để thanh toán.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Ghi đúng nội dung <b>{content}</b>. HTX xác nhận trong ít phút sau khi nhận tiền; trang này tự cập nhật.
          </p>
        </section>
      )}

      {(s === "CONFIRMED" || s === "IN_PROGRESS" || s === "COMPLETED") && (
        <section className="grid gap-3 rounded-2xl border bg-background p-4">
          <p className="flex items-center gap-2 font-medium">
            <CircleCheck className="size-5 text-emerald-600" />
            {s === "COMPLETED" ? "Chuyến đi đã hoàn thành. Cảm ơn bạn!" : "Đã xác nhận chuyến đi"}
          </p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Đã thanh toán HTX</dt>
            <dd className="text-right font-medium tabular-nums">{formatVnd(order.amountPaid)}</dd>
            {payDriver > 0 && s !== "COMPLETED" && (
              <>
                <dt className="text-muted-foreground">Trả tài xế khi đi</dt>
                <dd className="text-right font-semibold tabular-nums">{formatVnd(payDriver)}</dd>
              </>
            )}
          </dl>
          <Button variant="outline" render={<a href={contractUrl} target="_blank" rel="noopener" />} nativeButton={false}>
            <FileText /> Hợp đồng vận chuyển (PDF)
          </Button>
        </section>
      )}

      {s !== "CANCELLED" && order.refundAmount > 0 && (
        <section className="grid gap-3 rounded-2xl border bg-background p-4 text-sm">
          <p className="font-medium">Bạn đã chuyển dư</p>
          {refundLeft <= 0 ? (
            <p className="flex items-center gap-2 font-medium text-emerald-700">
              <CircleCheck className="size-4" /> HTX đã hoàn {formatVnd(order.refundedAmount)}
              {order.refundedAt ? ` lúc ${formatDateTime(order.refundedAt)}` : ""}.
            </p>
          ) : (
            <>
              <p>
                HTX đã nhận {formatVnd(order.amountPaid)}, nhiều hơn số cần thanh toán. HTX sẽ hoàn cho bạn <b>{formatVnd(refundLeft)}</b>
                {order.refundAccount
                  ? ` vào tài khoản ${order.refundAccount.bankName} ${order.refundAccount.accountNumber}.`
                  : ". Vui lòng nhập tài khoản nhận tiền:"}
              </p>
              <RefundAccountForm code={order.code} token={token} current={order.refundAccount} />
            </>
          )}
        </section>
      )}

      {s === "CANCELLED" && (
        <section className="rounded-2xl border bg-background p-4">
          <p className="flex items-center gap-2 font-medium">
            <XCircle className="size-5 text-destructive" /> Đơn đã huỷ
          </p>
          {order.cancelReason && <p className="mt-1 text-sm text-muted-foreground">Lý do: {order.cancelReason}</p>}
          {order.amountPaid > 0 && (
            <div className="mt-3 grid gap-3 rounded-lg bg-muted p-3 text-sm">
              {order.forfeitAmount > 0 && (
                <p>
                  Huỷ trong vòng {rules.freeCancelHours} giờ trước giờ đón: HTX giữ <b>{formatVnd(order.forfeitAmount)}</b> tiền cọc theo{" "}
                  <Link href="/chinh-sach" className="underline">
                    chính sách huỷ
                  </Link>
                  .
                </p>
              )}
              {order.refundAmount > 0 &&
                (refundLeft <= 0 ? (
                  <p className="flex items-center gap-2 font-medium text-emerald-700">
                    <CircleCheck className="size-4" /> HTX đã hoàn {formatVnd(order.refundedAmount)}
                    {order.refundedAt ? ` lúc ${formatDateTime(order.refundedAt)}` : ""}.
                  </p>
                ) : (
                  <>
                    <p>
                      HTX sẽ hoàn cho bạn <b>{formatVnd(refundLeft)}</b>
                      {order.refundAccount
                        ? ` vào tài khoản ${order.refundAccount.bankName} ${order.refundAccount.accountNumber}.`
                        : ". Vui lòng nhập tài khoản nhận tiền:"}
                    </p>
                    <RefundAccountForm code={order.code} token={token} current={order.refundAccount} />
                  </>
                ))}
            </div>
          )}
          <Button className="mt-3" render={<Link href="/#dat-xe" />} nativeButton={false}>
            Đặt chuyến mới
          </Button>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <CopyButton text={`${process.env.APP_URL ?? ""}/don/${order.code}?t=${token}`} label="Sao chép link đơn" variant="ghost" />
        {(s === "PENDING_DRIVER" || s === "DRIVER_ASSIGNED" || s === "CONFIRMED") && (
          <CancelOrder code={order.code} token={token} warning={cancelWarning} />
        )}
      </div>
      {company.hotline && (
        <p className="text-center text-sm text-muted-foreground">
          Cần hỗ trợ? Gọi <a className="font-medium text-foreground" href={`tel:${company.hotline.replace(/\s/g, "")}`}>{company.hotline}</a>
          {company.zaloOaUrl && (
            <>
              {" "}hoặc nhắn{" "}
              <a className="font-medium text-foreground underline" href={company.zaloOaUrl} target="_blank" rel="noopener">
                Zalo OA
              </a>
            </>
          )}
        </p>
      )}
    </main>
  );
}
