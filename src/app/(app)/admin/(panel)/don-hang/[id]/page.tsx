import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { ArrowLeft, ArrowRight, ExternalLink, FileText } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { CopyButton } from "@/components/copy-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db, schema } from "@/db";
import { ORDER_STATUS_LABELS, PAYMENT_MODE_LABELS, VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { expireOverdueOrders, loadOrder } from "@/lib/orders";
import { ZALO_KIND_LABELS, reviewInviteText } from "@/lib/zalo/notify";
import { phoneInText } from "@/lib/zalo/driver-requests";
import { formatPhone } from "@/lib/phone";
import { getSetting } from "@/lib/settings";
import { canReview } from "@/lib/reviews";
import { driverShareText } from "@/lib/share-text";
import { formatDateTime, nowMs, timeAgo } from "@/lib/time";
import { cancelSettlement } from "@/lib/cancel-policy";
import { transferContent, vietQrImageUrl } from "@/lib/vietqr";
import { AdvanceButton, AssignDialog, CancelDialog, PaymentDialog, RejectRequestButton, WithdrawDialog } from "./admin-controls";

export const metadata: Metadata = { title: "Chi tiết đơn" };

const EVENT_LABELS: Record<string, string> = {
  created: "Khách đặt xe",
  price_raised: "Khách tăng giá",
  assigned: "Tài xế nhận đơn",
  payment: "Ghi nhận thanh toán",
  released: "Trả đơn về chờ tài xế",
  driver_withdrew: "Tài xế bỏ chuyến, đơn mở lại",
  refund: "Hoàn tiền cho khách",
  refund_account: "Khách gửi tài khoản nhận hoàn tiền",
  started: "Bắt đầu chạy",
  completed: "Hoàn thành",
  cancelled: "Huỷ đơn",
};
const ACTOR_LABELS = { CUSTOMER: "Khách", DRIVER: "Tài xế", ADMIN: "Admin", SYSTEM: "Hệ thống" } as const;

function eventDetail(type: string, data: Record<string, unknown> | null) {
  if (!data) return null;
  const n = (v: unknown) => (typeof v === "number" ? formatVnd(v) : "");
  switch (type) {
    case "created":
      return `Giá đề xuất ${n(data.offeredPrice)} (tham khảo ${n(data.referencePrice)})`;
    case "price_raised":
      return `${n(data.from)} → ${n(data.to)}`;
    case "assigned":
      return `${data.driver} · xe ${data.vehicle}`;
    case "payment":
      return `${n(data.amount)}${data.reference ? ` · mã GD ${data.reference}` : ""}`;
    case "released":
      return data.reason ? String(data.reason) : null;
    case "driver_withdrew":
      return [data.reason, typeof data.penalty === "number" && data.penalty > 0 ? `phí huỷ ${n(data.penalty)}` : null].filter(Boolean).join(" · ");
    case "cancelled":
      return [
        data.reason,
        typeof data.refund === "number" && data.refund > 0 ? `hoàn ${n(data.refund)}` : null,
        typeof data.forfeit === "number" && data.forfeit > 0 ? `HTX giữ ${n(data.forfeit)}` : null,
        data.refundable ? "→ cần hoàn tiền cho khách" : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "refund":
      return `${n(data.amount)}${data.reference ? ` · mã GD ${data.reference}` : ""}`;
    case "refund_account":
      return data.bank ? String(data.bank) : null;
    default:
      return null;
  }
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Yêu cầu nhận đơn đang chờ duyệt, kèm tên hiển thị Zalo. */
async function loadRequests(orderId: string) {
  const rows = await db.query.driverRequests.findMany({
    where: and(eq(schema.driverRequests.orderId, orderId), eq(schema.driverRequests.status, "PENDING")),
    orderBy: [asc(schema.driverRequests.createdAt)],
    with: { driver: { columns: { id: true, fullName: true, phone: true } } },
  });
  if (!rows.length) return [];
  const contacts = await db.query.zaloContacts.findMany({
    where: inArray(schema.zaloContacts.zaloUserId, rows.flatMap((r) => r.zaloUserId ?? [])),
    columns: { zaloUserId: true, displayName: true },
  });
  return rows.map((r) => ({ ...r, zaloName: contacts.find((c) => c.zaloUserId === r.zaloUserId)?.displayName ?? null }));
}

export default async function OrderDetailPage({ params }: PageProps<"/admin/don-hang/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  await expireOverdueOrders();
  const order = await loadOrder({ id });
  if (!order) notFound();

  const [zaloMessages, events, payments, drivers, vehicles, rules, requests, review] = await Promise.all([
    db.query.zaloMessages.findMany({ where: eq(schema.zaloMessages.orderId, id), orderBy: [desc(schema.zaloMessages.createdAt)] }),
    db.query.orderEvents.findMany({ where: eq(schema.orderEvents.orderId, id), orderBy: [desc(schema.orderEvents.createdAt)] }),
    db.query.payments.findMany({ where: eq(schema.payments.orderId, id), orderBy: [asc(schema.payments.createdAt)] }),
    db.query.drivers.findMany({
      where: eq(schema.drivers.status, "ACTIVE"),
      orderBy: [asc(schema.drivers.fullName)],
      columns: { id: true, fullName: true, phone: true },
    }),
    db.query.vehicles.findMany({
      where: and(eq(schema.vehicles.status, "ACTIVE"), eq(schema.vehicles.vehicleType, order.vehicleType)),
      orderBy: [asc(schema.vehicles.licensePlate)],
      columns: { id: true, licensePlate: true, model: true },
    }),
    getSetting("booking_rules"),
    order.status === "PENDING_DRIVER" ? loadRequests(id) : [],
    db.query.reviews.findFirst({ where: eq(schema.reviews.orderId, id) }),
  ]);

  const s = order.status;
  const trackingUrl = `${process.env.APP_URL ?? ""}/don/${order.code}?t=${order.trackingToken}`;
  const unpaid = Math.max(0, order.amountDue - order.amountPaid);
  const now = nowMs();
  const warn = (by: "CUSTOMER" | "ADMIN") => {
    if (order.amountPaid === 0) return "Khách chưa chuyển tiền, không cần hoàn.";
    const c = cancelSettlement(order, by, rules.freeCancelHours, now);
    return c.forfeit > 0
      ? `Còn ${Math.max(0, Math.round(c.hoursLeft))} giờ tới giờ đón (dưới ${rules.freeCancelHours} giờ): HTX giữ ${formatVnd(c.forfeit)} cọc${c.refund > 0 ? `, hoàn ${formatVnd(c.refund)}` : ""}.`
      : `Hoàn toàn bộ ${formatVnd(c.refund)} cho khách.`;
  };
  const refundLeft = order.refundAmount - order.refundedAmount;
  const refundQr =
    refundLeft > 0 && order.refundAccount
      ? vietQrImageUrl(order.refundAccount, refundLeft, `HOAN ${transferContent(order.code)}`)
      : null;

  return (
    <>
      {(s === "PENDING_DRIVER" || s === "DRIVER_ASSIGNED") && <AutoRefresh seconds={15} />}
      <Link href="/admin/don-hang" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Đơn đặt xe
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-2xl font-semibold">{order.code}</h1>
        <Badge variant={s === "CANCELLED" ? "destructive" : "default"} className={s === "CONFIRMED" || s === "COMPLETED" ? "bg-emerald-600" : undefined}>
          {ORDER_STATUS_LABELS[s]}
        </Badge>
        <div className="ml-auto flex flex-wrap gap-2">
          <CopyButton text={trackingUrl} label="Link đơn cho khách" />
          <Button variant="outline" size="sm" render={<a href={trackingUrl} target="_blank" rel="noopener" />} nativeButton={false}>
            <ExternalLink /> Xem như khách
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="grid min-w-0 content-start gap-6">
          <section className="rounded-xl border bg-background p-4">
            <h2 className="mb-2 flex items-center gap-2 font-medium">
              {order.originZone.name} <ArrowRight className="size-4 text-muted-foreground" /> {order.destinationZone.name}
            </h2>
            <dl className="divide-y">
              <Row label="Giờ đón">{formatDateTime(order.pickupTime)}</Row>
              {order.returnTime && <Row label="Khứ hồi, giờ về">{formatDateTime(order.returnTime)}</Row>}
              <Row label="Địa chỉ đón">{order.pickupAddress}</Row>
              <Row label="Địa chỉ trả">{order.dropoffAddress}</Row>
              <Row label="Xe · khách">
                {VEHICLE_LABELS[order.vehicleType]} · {order.passengerCount} khách
              </Row>
              {order.note && <Row label="Ghi chú">{order.note}</Row>}
              <Row label="Khách hàng">
                {order.customer.fullName} ·{" "}
                <a className="tabular-nums underline" href={`tel:${order.customer.phone}`}>
                  {formatPhone(order.customer.phone)}
                </a>
              </Row>
              <Row label="Tài xế">
                {order.driver ? (
                  <>
                    {order.driver.fullName} ·{" "}
                    <a className="tabular-nums underline" href={`tel:${order.driver.phone}`}>
                      {formatPhone(order.driver.phone)}
                    </a>
                    <span className="block text-xs text-muted-foreground">
                      Xe {order.vehicle?.licensePlate} {order.vehicle?.model}
                      {order.vehicle?.badgeNumber ? ` · phù hiệu ${order.vehicle.badgeNumber}` : " · thiếu số phù hiệu"}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Chưa có</span>
                )}
              </Row>
            </dl>
          </section>

          <section className="rounded-xl border bg-background p-4">
            <h2 className="mb-2 font-medium">Tiền</h2>
            <dl className="divide-y">
              <Row label={order.returnTime ? "Giá tham khảo (cả hai chiều)" : "Giá tham khảo"}>{formatVnd(order.referencePrice)}</Row>
              <Row label="Giá chốt">
                <b>{formatVnd(order.totalPrice)}</b>
              </Row>
              <Row label={`Phí HTX (${order.feePercent}%)`}>{formatVnd(order.platformFee)}</Row>
              <Row label="Tài xế nhận">{formatVnd(order.driverNetIncome)}</Row>
              <Row label="Khách chọn">{PAYMENT_MODE_LABELS[order.paymentMode]}</Row>
              <Row label="Cần chuyển HTX">{formatVnd(order.amountDue)}</Row>
              <Row label="Đã nhận">
                <b className={order.amountPaid >= order.amountDue ? "text-emerald-700" : undefined}>{formatVnd(order.amountPaid)}</b>
              </Row>
              <Row label="Nội dung CK">{transferContent(order.code)}</Row>
            </dl>
            {payments.length > 0 && (
              <ul className="mt-3 grid gap-1 rounded-lg bg-muted p-3 text-xs">
                {payments.map((p) => (
                  <li key={p.id}>
                    {formatDateTime(p.createdAt)} · {p.direction === "REFUND" ? "Hoàn" : "Nhận"} {formatVnd(p.amount)} · {p.method}
                    {p.reference && ` · ${p.reference}`}
                    {p.note && ` · ${p.note}`}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="grid content-start gap-6">
          {requests.length > 0 && (
            <section className="grid gap-3 rounded-xl border border-primary bg-background p-4">
              <h2 className="font-medium">Tài xế đăng ký ({requests.length})</h2>
              {requests.map((r) => {
                const phone = r.driver?.phone ?? (r.info ? phoneInText(r.info) : null);
                const known = r.driver ?? drivers.find((d) => d.phone === phone);
                return (
                  <div key={r.id} className="grid gap-1.5 border-t pt-3 text-sm">
                    <p className="font-medium">
                      {r.driver?.fullName ?? r.zaloName ?? (r.telegramUserId ? "Người dùng Telegram" : "Người dùng Zalo")}
                      <span className="font-normal text-muted-foreground"> · {timeAgo(r.createdAt, now)}</span>
                    </p>
                    <p className="break-words text-muted-foreground">
                      {r.driver ? "Tài xế HTX" : (r.info ?? "Chưa gửi họ tên, SĐT, biển số")}
                    </p>
                    {phone && (
                      <a className="tabular-nums underline" href={`tel:${phone}`}>
                        {formatPhone(phone)}
                      </a>
                    )}
                    {!known && (
                      <p className="text-xs text-amber-800">
                        Chưa có hồ sơ. Thêm ở <Link href="/admin/tai-xe" className="underline">Tài xế</Link> và{" "}
                        <Link href="/admin/xe" className="underline">Xe</Link> trước khi duyệt.
                      </p>
                    )}
                    <div className="flex gap-2">
                      <AssignDialog
                        orderId={order.id}
                        drivers={drivers}
                        vehicles={vehicles}
                        request={{ id: r.id, driverId: known?.id ?? null, fromMember: Boolean(r.driver), channel: r.telegramUserId ? "Telegram" : "Zalo" }}
                      />
                      <RejectRequestButton orderId={order.id} requestId={r.id} />
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          <section className="grid gap-2 rounded-xl border bg-background p-4">
            <h2 className="font-medium">Thao tác</h2>
            {s === "PENDING_DRIVER" && (
              <>
                <CopyButton
                  text={driverShareText({ ...order, origin: order.originZone.name, destination: order.destinationZone.name })}
                  label="Sao chép tin đăng nhóm tài xế"
                  size="default"
                />
                <AssignDialog orderId={order.id} drivers={drivers} vehicles={vehicles} />
              </>
            )}
            {(s === "DRIVER_ASSIGNED" || ((s === "CONFIRMED" || s === "IN_PROGRESS") && unpaid > 0)) && (
              <PaymentDialog orderId={order.id} suggested={unpaid || order.amountDue} />
            )}
            {(s === "DRIVER_ASSIGNED" || s === "CONFIRMED") && (
              <WithdrawDialog orderId={order.id} paid={s === "CONFIRMED"} fee={order.platformFee} />
            )}
            {(s === "CONFIRMED" || s === "IN_PROGRESS") && <AdvanceButton orderId={order.id} status={s} />}
            {(s === "CONFIRMED" || s === "IN_PROGRESS" || s === "COMPLETED") && (
              <Button variant="outline" render={<a href={`/don/${order.code}/hop-dong`} target="_blank" rel="noopener" />} nativeButton={false}>
                <FileText /> Hợp đồng PDF
              </Button>
            )}
            {review ? (
              <p className="text-sm">
                Khách đánh giá <b>{review.rating}/5 sao</b>.{" "}
                <Link href={`/admin/danh-gia?tab=${!review.allowPublic || !review.comment ? "rieng" : { PENDING: "cho-duyet", PUBLISHED: "dang-hien", HIDDEN: "da-an" }[review.status]}`} className="text-primary underline">
                  Xem đánh giá
                </Link>
              </p>
            ) : (
              canReview(order, now) && <CopyButton text={reviewInviteText(order)} label="Sao chép lời mời đánh giá" size="default" />
            )}
            {(s === "PENDING_DRIVER" || s === "DRIVER_ASSIGNED" || s === "CONFIRMED") && (
              <CancelDialog orderId={order.id} warnings={{ CUSTOMER: warn("CUSTOMER"), ADMIN: warn("ADMIN") }} />
            )}
            {s === "CANCELLED" && <p className="text-sm text-muted-foreground">Lý do: {order.cancelReason ?? "—"}</p>}
          </section>

          {((s === "CANCELLED" && order.amountPaid > 0) || order.refundAmount > 0) && (
            <section className="grid gap-3 rounded-xl border bg-background p-4">
              <h2 className="font-medium">Hoàn tiền</h2>
              {s !== "CANCELLED" && <p className="text-sm text-muted-foreground">Khách chuyển dư so với số cần thanh toán.</p>}
              <dl className="divide-y">
                <Row label="Khách đã trả">{formatVnd(order.amountPaid)}</Row>
                {s === "CANCELLED" && <Row label="HTX giữ (mất cọc)">{formatVnd(order.forfeitAmount)}</Row>}
                <Row label="Cần hoàn">
                  <b>{formatVnd(order.refundAmount)}</b>
                </Row>
                <Row label="Đã hoàn">
                  <b className={refundLeft <= 0 ? "text-emerald-700" : "text-destructive"}>{formatVnd(order.refundedAmount)}</b>
                </Row>
              </dl>
              {refundLeft > 0 &&
                (order.refundAccount ? (
                  <div className="grid gap-2 rounded-lg bg-muted p-3 text-sm">
                    <p>
                      Khách nhận tại <b>{order.refundAccount.bankName}</b> · {order.refundAccount.accountNumber} ·{" "}
                      {order.refundAccount.accountName}
                    </p>
                    {refundQr && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={refundQr} alt="Mã VietQR hoàn tiền" className="mx-auto w-48 rounded-md bg-white" />
                    )}
                    <p className="text-xs text-muted-foreground">Quét bằng app ngân hàng của HTX để chuyển hoàn {formatVnd(refundLeft)}.</p>
                  </div>
                ) : (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    Khách chưa gửi số tài khoản. Trang theo dõi đơn của khách đang hiện ô nhập; có thể gọi khách để hỏi.
                  </p>
                ))}
              {(s === "CANCELLED" ? order.refundedAmount < order.amountPaid : refundLeft > 0) && (
                <PaymentDialog orderId={order.id} suggested={Math.max(refundLeft, 0) || order.amountPaid - order.refundedAmount} refund />
              )}
            </section>
          )}

          <section className="rounded-xl border bg-background p-4">
            <h2 className="mb-3 font-medium">Lịch sử</h2>
            <ol className="grid gap-3 border-l pl-4">
              {events.map((e) => (
                <li key={e.id} className="relative text-sm">
                  <span className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-primary" />
                  <p className="font-medium">{EVENT_LABELS[e.type] ?? e.type}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(e.createdAt)} · {ACTOR_LABELS[e.actor]}
                  </p>
                  {eventDetail(e.type, e.data ?? null) && <p className="text-xs">{eventDetail(e.type, e.data ?? null)}</p>}
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-xl border bg-background p-4">
            <h2 className="mb-1 font-medium">Tin Zalo</h2>
            <p className="mb-3 text-xs text-muted-foreground">
              {order.zaloUserId ? "Khách đã bật thông báo Zalo." : "Khách chưa liên kết Zalo cho đơn này."}
            </p>
            {zaloMessages.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa gửi tin nào.</p>
            ) : (
              <ul className="grid gap-2 text-sm">
                {zaloMessages.map((m) => (
                  <li key={m.id} title={m.text}>
                    <p>
                      <span className="font-medium">{ZALO_KIND_LABELS[m.kind] ?? m.kind}</span>
                      {" → "}
                      {m.recipientType === "ORDER" ? "khách" : m.recipientType === "DRIVER" ? "tài xế" : "admin"}
                      {m.status !== "sent" && <span className="text-destructive"> · {m.status === "skipped" ? "bỏ qua" : "lỗi"}</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(m.createdAt)}
                      {m.error ? ` · ${m.error}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
