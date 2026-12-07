import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { ArrowLeft, ArrowRight, ExternalLink, FileText } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { CopyButton } from "@/components/copy-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db, schema } from "@/db";
import { ORDER_STATUS_LABELS, PAYMENT_MODE_LABELS, VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { expireOverdueOrders, loadOrder } from "@/lib/orders";
import { ZALO_KIND_LABELS } from "@/lib/zalo/notify";
import { formatPhone } from "@/lib/phone";
import { getSetting } from "@/lib/settings";
import { driverShareText } from "@/lib/share-text";
import { formatDateTime, nowMs } from "@/lib/time";
import { transferContent } from "@/lib/vietqr";
import { AdvanceButton, AssignDialog, CancelDialog, PaymentDialog, ReleaseButton } from "./admin-controls";

export const metadata: Metadata = { title: "Chi tiết đơn" };

const EVENT_LABELS: Record<string, string> = {
  created: "Khách đặt xe",
  price_raised: "Khách tăng giá",
  assigned: "Tài xế nhận đơn",
  payment: "Ghi nhận thanh toán",
  released: "Trả đơn về chờ tài xế",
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
    case "cancelled":
      return [data.reason, data.refundable ? "→ cần hoàn tiền cho khách" : null].filter(Boolean).join(" ");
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

export default async function OrderDetailPage({ params }: PageProps<"/admin/don-hang/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  await expireOverdueOrders();
  const order = await loadOrder({ id });
  if (!order) notFound();

  const [zaloMessages, events, payments, drivers, vehicles, rules] = await Promise.all([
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
  ]);

  const s = order.status;
  const trackingUrl = `${process.env.APP_URL ?? ""}/don/${order.code}?t=${order.trackingToken}`;
  const unpaid = Math.max(0, order.amountDue - order.amountPaid);
  const hoursToPickup = (order.pickupTime.getTime() - nowMs()) / 3600_000;
  const cancelWarning =
    order.amountPaid > 0
      ? `Khách đã chuyển ${formatVnd(order.amountPaid)}. Khách huỷ trước giờ đón dưới ${rules.freeCancelHours} giờ (còn ${Math.max(0, Math.round(hoursToPickup))} giờ) thì không hoàn; tài xế/HTX huỷ thì hoàn cho khách. Hoàn tiền làm tay.`
      : "Khách chưa chuyển tiền.";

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
              <Row label="Giá tham khảo">{formatVnd(order.referencePrice)}</Row>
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
            {s === "DRIVER_ASSIGNED" && order.amountPaid === 0 && <ReleaseButton orderId={order.id} />}
            {(s === "CONFIRMED" || s === "IN_PROGRESS") && <AdvanceButton orderId={order.id} status={s} />}
            {(s === "CONFIRMED" || s === "IN_PROGRESS" || s === "COMPLETED") && (
              <Button variant="outline" render={<a href={`/don/${order.code}/hop-dong`} target="_blank" rel="noopener" />} nativeButton={false}>
                <FileText /> Hợp đồng PDF
              </Button>
            )}
            {(s === "PENDING_DRIVER" || s === "DRIVER_ASSIGNED" || s === "CONFIRMED") && (
              <CancelDialog orderId={order.id} warning={cancelWarning} />
            )}
            {s === "CANCELLED" && <p className="text-sm text-muted-foreground">Lý do: {order.cancelReason ?? "—"}</p>}
          </section>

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
