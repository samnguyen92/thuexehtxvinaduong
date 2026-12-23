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
  Undo2,
  Users,
  XCircle,
} from "lucide-react";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { AutoRefresh } from "@/components/auto-refresh";
import { CopyButton } from "@/components/copy-button";
import { Countdown } from "@/components/countdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { dict, isLocale, lp, zoneName } from "@/i18n";
import { tr } from "@/i18n/errors";
import { formatVnd } from "@/lib/labels";
import { expireOverdueOrders, loadOrderForCustomer } from "@/lib/orders";
import { formatPhone } from "@/lib/phone";
import { priceBreakdown } from "@/lib/pricing";
import { maxDiscountOf } from "@/lib/pricing";
import { getSetting } from "@/lib/settings";
import { formatDateTime, nowMs } from "@/lib/time";
import { transferContent, vietQrImageUrl } from "@/lib/vietqr";
import { getZalo, oaChatUrl, zaloReady } from "@/lib/zalo/client";
import { ensureLinkCode } from "@/lib/zalo/link";
import { ZaloLinkCard } from "@/components/zalo-link-card";
import { cancelSettlement } from "@/lib/cancel-policy";
import { canReview } from "@/lib/reviews";
import { ReviewForm } from "./review-form";
import { CancelOrder, PaymentChoice, RaisePrice, RefundAccountForm } from "./customer-controls";

export async function generateMetadata({ params }: PageProps<"/[lang]/don/[code]">): Promise<Metadata> {
  const { lang } = await params;
  return { title: dict(isLocale(lang) ? lang : "vi").order.metaTitle, robots: { index: false, follow: false } };
}

export default async function OrderPage({ params, searchParams }: PageProps<"/[lang]/don/[code]">) {
  const { code, lang: raw } = await params;
  const lang = isLocale(raw) ? raw : "vi";
  const t = dict(lang);
  const o = t.order;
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
  const applied =
    s === "PENDING_DRIVER"
      ? await db.$count(schema.driverRequests, and(eq(schema.driverRequests.orderId, order.id), eq(schema.driverRequests.status, "PENDING")))
      : 0;
  const review = s === "COMPLETED" ? ((await db.query.reviews.findFirst({ where: eq(schema.reviews.orderId, order.id) })) ?? null) : null;
  const reviewOpen = canReview(order, nowMs());
  const live = s === "PENDING_DRIVER" || s === "DRIVER_ASSIGNED";
  const waitingMinutes = (nowMs() - order.createdAt.getTime()) / 60_000;
  const content = transferContent(order.code);
  const unpaid = order.amountDue - order.amountPaid;
  const qr = s === "DRIVER_ASSIGNED" && unpaid > 0 ? vietQrImageUrl(bank, unpaid, content) : null;
  const deposit = priceBreakdown(order.totalPrice, order.feePercent, "DEPOSIT").amountDue;
  const payDriver = order.totalPrice - order.amountPaid;
  const bargain = maxDiscountOf(rules) > 0;
  const canRaise = bargain || order.totalPrice < order.referencePrice;
  const settle = cancelSettlement(order, "CUSTOMER", rules.freeCancelHours, nowMs());
  const cancelWarning =
    order.amountPaid > 0
      ? settle.forfeit > 0
        ? o.cancelWarnForfeit(rules.freeCancelHours, settle.forfeit, settle.refund)
        : o.cancelWarnRefund(settle.refund)
      : undefined;
  const refundLeft = order.refundAmount - order.refundedAmount;
  const contractUrl = lp(lang, `/don/${order.code}/hop-dong?t=${token}`);

  return (
    <main className="mx-auto grid max-w-xl gap-4 px-4 py-6">
      {live && <AutoRefresh seconds={20} />}

      {isNew && s === "PENDING_DRIVER" && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="flex items-center gap-2 font-medium">
            <CircleCheck className="size-4" /> {o.sent}
          </p>
          <p className="mt-1">
            {o.sentHintA} <b>{o.sentHintSave}</b> {o.sentHintB} <b>{order.code}</b> {o.sentHintC}
          </p>
        </div>
      )}

      {/* Thông tin chuyến */}
      <section className="rounded-2xl border bg-background p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {o.code} <span className="font-semibold text-foreground">{order.code}</span>
          </p>
          <Badge
            variant={s === "CANCELLED" ? "destructive" : "default"}
            className={s === "CONFIRMED" || s === "COMPLETED" ? "bg-emerald-600" : undefined}
          >
            {t.common.status[s]}
          </Badge>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-2 font-heading text-xl font-semibold">
          {zoneName(order.originZone, lang)} <ArrowRight className="size-4 text-muted-foreground" /> {zoneName(order.destinationZone, lang)}
        </p>
        <ul className="mt-3 grid gap-2 text-sm">
          <li className="flex gap-2">
            <CalendarClock className="size-4 shrink-0 text-muted-foreground" /> {formatDateTime(order.pickupTime, lang)}
          </li>
          {order.returnTime && (
            <li className="flex gap-2">
              <Undo2 className="size-4 shrink-0 text-muted-foreground" />
              <span>
                {t.booking.roundTrip}, {o.returnAt} {formatDateTime(order.returnTime, lang)}
              </span>
            </li>
          )}
          <li className="flex gap-2">
            <MapPin className="size-4 shrink-0 text-muted-foreground" />
            <span>
              {o.pickup}: {order.pickupAddress}
              <br />
              {o.dropoff}: {order.dropoffAddress}
            </span>
          </li>
          <li className="flex gap-2">
            <Users className="size-4 shrink-0 text-muted-foreground" /> {t.common.vehicle[order.vehicleType]} ·{" "}
            {t.common.passengers(order.passengerCount)}
          </li>
        </ul>
        <div className="mt-3 flex items-baseline justify-between border-t pt-3">
          <span className="text-sm text-muted-foreground">{o.total}</span>
          <span className="font-heading text-xl font-bold tabular-nums">{formatVnd(order.totalPrice)}</span>
        </div>
      </section>

      {zaloInvite && (
        <ZaloLinkCard code={zaloInvite} oaUrl={oaChatUrl(zalo, company.zaloOaUrl)} title={o.zaloTitle} lang={lang}>
          {o.zaloText}
        </ZaloLinkCard>
      )}
      {order.zaloUserId && live && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <MessageCircle className="size-4" /> {o.zaloOn}
        </p>
      )}

      {s === "PENDING_DRIVER" && (
        <section className="grid gap-4 rounded-2xl border bg-background p-4">
          <div className="flex gap-3">
            <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-primary" />
            <div>
              <p className="font-medium">{order.amountPaid > 0 ? o.searchingOther : o.searching}</p>
              <p className="text-sm text-muted-foreground">
                {order.amountPaid > 0
                  ? o.searchingOtherText(order.amountPaid)
                  : applied > 0
                    ? o.driversApplied(applied)
                    : o.searchingText}
              </p>
              {order.amountPaid > 0 && applied > 0 && <p className="mt-1 text-sm">{o.driversApplied(applied)}</p>}
            </div>
          </div>
          {order.amountPaid === 0 && (waitingMinutes >= rules.noDriverRemindMinutes || order.totalPrice < order.referencePrice) && (
            <div className="rounded-lg bg-muted p-3">
              {waitingMinutes >= rules.noDriverRemindMinutes && (
                <p className={`text-sm text-muted-foreground ${canRaise ? "mb-2" : ""}`}>
                  {o.waiting(Math.floor(waitingMinutes), canRaise)}
                </p>
              )}
              {canRaise && <RaisePrice code={order.code} token={token} current={order.totalPrice} reference={order.referencePrice} bargain={bargain} />}
            </div>
          )}
        </section>
      )}

      {order.driver && order.vehicle && s !== "CANCELLED" && (
        <section className="rounded-2xl border bg-background p-4">
          <p className="flex items-center gap-2 font-medium">
            <BadgeCheck className="size-5 text-emerald-600" /> {o.driverAccepted}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-muted-foreground">{o.driver}</p>
              <p className="font-medium">{order.driver.fullName}</p>
            </div>
            <div>
              <p className="text-muted-foreground">{o.vehicle}</p>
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
                <Phone /> {o.call(formatPhone(order.driver.phone))}
              </Button>
              <Button variant="outline" render={<a href={`https://zalo.me/${order.driver.phone}`} target="_blank" rel="noopener" />} nativeButton={false}>
                <MessageCircle /> Zalo
              </Button>
            </div>
          )}
          {s === "DRIVER_ASSIGNED" && (
            <p className="mt-3 text-xs text-muted-foreground">{o.phoneAfterPay}</p>
          )}
        </section>
      )}

      {s === "DRIVER_ASSIGNED" && (
        <section className="grid gap-4 rounded-2xl border-2 border-primary bg-background p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">{o.payTitle}</p>
            {order.paymentDeadline && (
              <p className="rounded-md bg-primary/10 px-2 py-1 text-sm font-semibold text-primary">
                {o.left} <Countdown to={order.paymentDeadline.toISOString()} expiredText={o.expired} />
              </p>
            )}
          </div>
          {order.amountPaid === 0 && order.paymentMode !== "PAY_DRIVER" && (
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
              {o.partlyPaid(order.amountPaid, unpaid)}
            </p>
          )}
          {qr ? (
            <div className="grid gap-3 sm:grid-cols-[12rem_1fr] sm:items-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh QR động từ VietQR */}
              <img src={qr} alt={o.qrAlt(unpaid)} width={192} height={192} className="mx-auto rounded-lg border" />
              <dl className="grid gap-2 text-sm">
                <div>
                  <dt className="text-muted-foreground">{o.bank}</dt>
                  <dd className="font-medium">{bank.bankName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{o.accountNumber}</dt>
                  <dd className="flex items-center gap-2 font-medium tabular-nums">
                    {bank.accountNumber} <CopyButton text={bank.accountNumber} size="icon-sm" variant="ghost" />
                  </dd>
                  <dd className="text-xs text-muted-foreground">{bank.accountName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{o.amount}</dt>
                  <dd className="flex items-center gap-2 font-semibold tabular-nums">
                    {formatVnd(unpaid)} <CopyButton text={String(unpaid)} size="icon-sm" variant="ghost" />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{o.transferContent}</dt>
                  <dd className="flex items-center gap-2 font-semibold">
                    {content} <CopyButton text={content} size="icon-sm" variant="ghost" />
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {o.noBank(company.hotline)}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {o.transferHintA} <b>{content}</b>{o.transferHintB}
          </p>
        </section>
      )}

      {(s === "CONFIRMED" || s === "IN_PROGRESS" || s === "COMPLETED") && (
        <section className="grid gap-3 rounded-2xl border bg-background p-4">
          <p className="flex items-center gap-2 font-medium">
            <CircleCheck className="size-5 text-emerald-600" />
            {s === "COMPLETED" ? o.completed : o.confirmed}
          </p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {(order.paymentMode !== "PAY_DRIVER" || order.amountPaid > 0) && (
              <>
                <dt className="text-muted-foreground">{o.paidHtx}</dt>
                <dd className="text-right font-medium tabular-nums">{formatVnd(order.amountPaid)}</dd>
              </>
            )}
            {payDriver > 0 && s !== "COMPLETED" && (
              <>
                <dt className="text-muted-foreground">{o.payDriver}</dt>
                <dd className="text-right font-semibold tabular-nums">{formatVnd(payDriver)}</dd>
              </>
            )}
          </dl>
          {order.paymentMode === "PAY_DRIVER" && s !== "COMPLETED" && payDriver > 0 && <p className="text-sm text-muted-foreground">{o.noDeposit}</p>}
          <Button variant="outline" render={<a href={contractUrl} target="_blank" rel="noopener" />} nativeButton={false}>
            <FileText /> {o.contract}
          </Button>
        </section>
      )}

      {reviewOpen && (
        <section id="danh-gia" className="scroll-mt-20 rounded-2xl border bg-background p-4">
          <ReviewForm
            code={order.code}
            token={token}
            current={review && { rating: review.rating, comment: review.comment, allowPublic: review.allowPublic }}
          />
        </section>
      )}

      {s !== "CANCELLED" && order.refundAmount > 0 && (
        <section className="grid gap-3 rounded-2xl border bg-background p-4 text-sm">
          <p className="font-medium">{o.overpaid}</p>
          {refundLeft <= 0 ? (
            <p className="flex items-center gap-2 font-medium text-emerald-700">
              <CircleCheck className="size-4" /> {o.refunded(order.refundedAmount, order.refundedAt ? formatDateTime(order.refundedAt, lang) : null)}
            </p>
          ) : (
            <>
              <p>
                {o.overpaidText(order.amountPaid)} <b>{formatVnd(refundLeft)}</b>
                {order.refundAccount
                  ? o.toAccount(order.refundAccount.bankName, order.refundAccount.accountNumber)
                  : o.enterAccount}
              </p>
              <RefundAccountForm code={order.code} token={token} current={order.refundAccount} />
            </>
          )}
        </section>
      )}

      {s === "CANCELLED" && (
        <section className="rounded-2xl border bg-background p-4">
          <p className="flex items-center gap-2 font-medium">
            <XCircle className="size-5 text-destructive" /> {o.cancelled}
          </p>
          {order.cancelReason && <p className="mt-1 text-sm text-muted-foreground">{o.reason} {tr(order.cancelReason, lang)}</p>}
          {order.amountPaid > 0 && (
            <div className="mt-3 grid gap-3 rounded-lg bg-muted p-3 text-sm">
              {order.forfeitAmount > 0 && (
                <p>
                  {o.forfeitA(rules.freeCancelHours)} <b>{formatVnd(order.forfeitAmount)}</b> {o.forfeitB}{" "}
                  <Link href={lp(lang, "/chinh-sach")} className="underline">
                    {o.cancelPolicy}
                  </Link>
                  .
                </p>
              )}
              {order.refundAmount > 0 &&
                (refundLeft <= 0 ? (
                  <p className="flex items-center gap-2 font-medium text-emerald-700">
                    <CircleCheck className="size-4" /> {o.refunded(order.refundedAmount, order.refundedAt ? formatDateTime(order.refundedAt, lang) : null)}
                  </p>
                ) : (
                  <>
                    <p>
                      {o.willRefund} <b>{formatVnd(refundLeft)}</b>
                      {order.refundAccount
                        ? o.toAccount(order.refundAccount.bankName, order.refundAccount.accountNumber)
                        : o.enterAccount}
                    </p>
                    <RefundAccountForm code={order.code} token={token} current={order.refundAccount} />
                  </>
                ))}
            </div>
          )}
          <Button className="mt-3" render={<Link href={lp(lang, "/#dat-xe")} />} nativeButton={false}>
            {o.newBooking}
          </Button>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <CopyButton text={`${process.env.APP_URL ?? ""}${lp(lang, `/don/${order.code}?t=${token}`)}`} label={o.copyLink} variant="ghost" />
        {(s === "PENDING_DRIVER" || s === "DRIVER_ASSIGNED" || s === "CONFIRMED") && (
          <CancelOrder code={order.code} token={token} warning={cancelWarning} />
        )}
      </div>
      {company.hotline && (
        <p className="text-center text-sm text-muted-foreground">
          {o.help} <a className="font-medium text-foreground" href={`tel:${company.hotline.replace(/\s/g, "")}`}>{company.hotline}</a>
          {company.zaloOaUrl && (
            <>
              {" "}{o.helpOr}{" "}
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
