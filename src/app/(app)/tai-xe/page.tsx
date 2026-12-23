import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, desc, eq, gt, gte, inArray, or } from "drizzle-orm";
import { ArrowRight, CalendarClock, FileText, LogOut, MapPin, Phone, StickyNote, Users } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Countdown } from "@/components/countdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db, schema } from "@/db";
import { getCurrentDriver } from "@/lib/driver-auth";
import { ORDER_STATUS_LABELS, VEHICLE_LABELS, formatVnd, isBookableVehicle } from "@/lib/labels";
import { expireOverdueOrders } from "@/lib/orders";
import { formatPhone } from "@/lib/phone";
import { formatDateTime, timeAgo, nowMs, toVnLocal } from "@/lib/time";
import { expireEmptyTrips } from "@/lib/empty-trips";
import { EMPTY_TRIP_STATUS_LABELS } from "@/lib/labels";
import { tripTimeText } from "@/components/site/trip-card";
import { CancelEmptyTripButton, EmptyTripForm } from "./empty-trip-form";
import { cn } from "@/lib/utils";
import { driverLogout } from "./dang-nhap/actions";
import { claimContact, listPublicOrders } from "@/lib/open-orders";
import { PublicOrderList } from "./public-orders";
import { PublicDriverShell } from "./public-shell";
import { AdvanceButton, ClaimButton, WithdrawButton } from "./driver-controls";
import { LEDGER_KIND_LABELS } from "@/lib/labels";
import { driverLedger } from "@/lib/ledger";
import { ZaloLinkCard } from "@/components/zalo-link-card";
import { getSetting } from "@/lib/settings";
import { getZalo, oaChatUrl, zaloReady } from "@/lib/zalo/client";
import { ensureLinkCode } from "@/lib/zalo/link";
import { ZALO_WINDOW_MS } from "@/lib/zalo/notify";
import { getTelegram } from "@/lib/telegram/client";
import { driverBotUrl } from "@/lib/telegram/link";

export const metadata: Metadata = {
  title: "Đơn chờ tài xế",
  description: "Xem các đơn đang chờ tài xế của HTX Vinaduong.",
  robots: { index: false, follow: false },
};

const WITH = { originZone: true, destinationZone: true, customer: true, vehicle: true } as const;

export default async function DriverHome({ searchParams }: PageProps<"/tai-xe">) {
  const driver = await getCurrentDriver();
  const tabParam = (await searchParams).tab;
  if (!driver) {
    // Các mục riêng của tài xế (link trong tin Zalo) vẫn cần đăng nhập.
    if (tabParam) redirect("/tai-xe/dang-nhap");
    return <PublicDriverHome />;
  }
  const tab = tabParam === "cua-toi" ? "mine" : tabParam === "cong-no" ? "ledger" : tabParam === "xe-rong" ? "empty" : "open";
  await expireOverdueOrders();

  const [open, mine, vehicles] = await Promise.all([
    db.query.orders.findMany({
      where: and(eq(schema.orders.status, "PENDING_DRIVER"), gt(schema.orders.pickupTime, new Date())),
      orderBy: [asc(schema.orders.pickupTime)],
      with: WITH,
    }),
    db.query.orders.findMany({
      where: and(
        eq(schema.orders.driverId, driver.id),
        or(
          inArray(schema.orders.status, ["DRIVER_ASSIGNED", "CONFIRMED", "IN_PROGRESS"]),
          gte(schema.orders.updatedAt, new Date(nowMs() - 7 * 86400_000)),
        ),
      ),
      orderBy: [desc(schema.orders.pickupTime)],
      with: WITH,
    }),
    db.query.vehicles.findMany({
      where: eq(schema.vehicles.status, "ACTIVE"),
      orderBy: [asc(schema.vehicles.licensePlate)],
      columns: { id: true, licensePlate: true, model: true, vehicleType: true },
    }),
  ]);
  // Liên kết Zalo để nhận báo đơn mới; nhắc khi sắp hết 7 ngày Zalo cho phép OA nhắn.
  const [zalo, telegram] = await Promise.all([getZalo(), getTelegram()]);
  let zaloCard: { code: string; oaUrl: string } | null = null;
  let zaloExpiring = false;
  if (zaloReady(zalo)) {
    const oaUrl = oaChatUrl(zalo, (await getSetting("company")).zaloOaUrl);
    if (!driver.zaloUserId) {
      zaloCard = { code: await ensureLinkCode("DRIVER", driver.id), oaUrl };
    } else {
      const contact = await db.query.zaloContacts.findFirst({ where: eq(schema.zaloContacts.zaloUserId, driver.zaloUserId) });
      const last = contact?.lastInteractionAt?.getTime() ?? 0;
      zaloExpiring = nowMs() - last > ZALO_WINDOW_MS - 86400_000;
      if (zaloExpiring) zaloCard = { code: "DON", oaUrl };
    }
  }
  const ledger = await driverLedger(driver.id, 50);
  const empty = tab === "empty" ? await emptyTripData(driver.id) : null;
  const activeMine = mine.filter((o) => ["DRIVER_ASSIGNED", "CONFIRMED", "IN_PROGRESS"].includes(o.status)).length;
  const list = tab === "open" ? open : tab === "mine" ? mine : [];
  const showList = tab === "open" || tab === "mine";

  return (
    <div className="min-h-svh bg-muted/40">
      <AutoRefresh seconds={20} />
      <header className="sticky top-0 z-30 bg-brand-black text-white">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
          <span className="grid size-9 place-items-center rounded-md bg-white">
            <Image src="/brand/logo-256.png" alt="" width={30} height={28} />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold">{driver.fullName}</p>
            <p className="text-xs text-white/60">Tài xế HTX Vinaduong</p>
          </div>
          <form action={driverLogout}>
            <Button variant="ghost" size="icon" className="text-white/70 hover:bg-white/10 hover:text-white" aria-label="Đăng xuất">
              <LogOut />
            </Button>
          </form>
        </div>
        <nav className="mx-auto flex max-w-xl px-4 text-sm">
          {[
            { key: "open", href: "/tai-xe", label: `Đơn mới (${open.length})` },
            { key: "mine", href: "/tai-xe?tab=cua-toi", label: `Chuyến của tôi${activeMine ? ` (${activeMine})` : ""}` },
            { key: "empty", href: "/tai-xe?tab=xe-rong", label: "Đăng chuyến" },
            { key: "ledger", href: "/tai-xe?tab=cong-no", label: "Công nợ" },
          ].map((t) => (
            <Link
              key={t.key}
              href={t.href}
              className={cn(
                "flex-1 border-b-2 py-2.5 text-center",
                tab === t.key ? "border-primary font-medium text-white" : "border-transparent text-white/60",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto grid max-w-xl gap-3 px-4 py-4">
        {telegram.botToken && !driver.telegramUserId && (
          <div className="grid gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm">
            <div>
              <p className="font-medium text-sky-950">Nhận tin riêng qua Telegram</p>
              <p className="text-sky-900/80">Bấm Start rồi chia sẻ số điện thoại. Bot nhắn khi HTX duyệt đơn, khách thanh toán và trước giờ đón.</p>
            </div>
            <Button
              size="sm"
              className="w-fit bg-sky-600 hover:bg-sky-700"
              nativeButton={false}
              render={<a href={driverBotUrl(telegram.botUsername)} target="_blank" rel="noopener" />}
            >
              Liên kết Telegram
            </Button>
          </div>
        )}
        {zaloCard &&
          (zaloExpiring ? (
            <ZaloLinkCard code="DON" oaUrl={zaloCard.oaUrl} title="Nhắn OA để tiếp tục nhận đơn qua Zalo">
              Zalo chỉ cho OA nhắn bạn trong 7 ngày kể từ tin nhắn cuối của bạn.
            </ZaloLinkCard>
          ) : (
            <ZaloLinkCard code={zaloCard.code} oaUrl={zaloCard.oaUrl} title="Nhận báo đơn mới qua Zalo">
              Liên kết một lần, có đơn mới là Zalo báo ngay.
            </ZaloLinkCard>
          ))}
        {tab === "ledger" && (
          <section className="grid gap-3 rounded-xl border bg-background p-4">
            <div>
              <p className="text-sm text-muted-foreground">
                {ledger.balance > 0 ? "Bạn cần nộp cho HTX" : ledger.balance < 0 ? "HTX sẽ chuyển cho bạn" : "Không có công nợ"}
              </p>
              <p
                className={cn(
                  "font-heading text-2xl font-bold tabular-nums",
                  ledger.balance > 0 ? "text-destructive" : ledger.balance < 0 ? "text-emerald-700" : undefined,
                )}
              >
                {formatVnd(Math.abs(ledger.balance))}
              </p>
            </div>
            <ul className="grid divide-y text-sm">
              {ledger.entries.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {LEDGER_KIND_LABELS[e.kind]}
                      {e.order && <span className="font-normal text-muted-foreground"> · {e.order.code}</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(e.createdAt)}
                      {e.note ? ` · ${e.note}` : ""}
                    </p>
                  </div>
                  <span className={cn("shrink-0 tabular-nums", e.amount > 0 ? "text-destructive" : "text-emerald-700")}>
                    {e.amount > 0 ? "+" : "−"}
                    {formatVnd(Math.abs(e.amount))}
                  </span>
                </li>
              ))}
              {ledger.entries.length === 0 && <li className="py-6 text-center text-muted-foreground">Chưa có công nợ.</li>}
            </ul>
            <p className="text-xs text-muted-foreground">
              Dấu + : bạn nợ thêm HTX (phí huỷ chuyến). Dấu − : HTX giữ hộ tiền chuyến hoặc bạn đã nộp tiền. Thắc mắc liên hệ admin HTX.
            </p>
          </section>
        )}
        {empty && (
          <>
            <EmptyTripForm
              zones={empty.zones}
              vehicles={vehicles.filter((v) => isBookableVehicle(v.vehicleType))}
              prices={empty.prices}
              minPercent={empty.rules.emptyTripMinPercent}
              minDate={toVnLocal(new Date(nowMs() + empty.rules.minLeadHours * 3600_000)).slice(0, 10)}
            />
            <section className="grid gap-2">
              <h2 className="px-1 text-sm font-medium text-muted-foreground">Chuyến bạn đã đăng</h2>
              {empty.trips.length === 0 && (
                <p className="rounded-xl border border-dashed bg-background p-6 text-center text-sm text-muted-foreground">Chưa đăng chuyến nào.</p>
              )}
              {empty.trips.map((t) => (
                <div key={t.id} className="flex items-start justify-between gap-3 rounded-xl border bg-background p-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {t.originZone.name} → {t.destinationZone.name}
                    </p>
                    <p className="text-muted-foreground">
                      {tripTimeText(t)} · {t.vehicle.licensePlate}
                    </p>
                    <p>Giá đề xuất {formatVnd(t.price)}</p>
                  </div>
                  <div className="grid shrink-0 justify-items-end gap-1">
                    <Badge variant={t.status === "OPEN" ? "default" : t.status === "BOOKED" ? "secondary" : "outline"}>
                      {EMPTY_TRIP_STATUS_LABELS[t.status]}
                    </Badge>
                    {t.status === "OPEN" && <CancelEmptyTripButton tripId={t.id} />}
                    {t.status === "BOOKED" && (
                      <Link href="/tai-xe?tab=cua-toi" className="text-xs text-primary underline">
                        Xem đơn
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </section>
          </>
        )}
        {showList && list.length === 0 && (
          <p className="rounded-xl border border-dashed bg-background p-8 text-center text-sm text-muted-foreground">
            {tab === "open" ? "Chưa có đơn mới. Trang tự cập nhật mỗi 20 giây." : "Bạn chưa có chuyến nào trong 7 ngày qua."}
          </p>
        )}
        {list.map((o) => {
          const summary = `${o.originZone.name} → ${o.destinationZone.name}, ${formatDateTime(o.pickupTime)}`;
          const collect = o.totalPrice - o.amountPaid;
          const showCustomer = o.status === "CONFIRMED" || o.status === "IN_PROGRESS";
          return (
            <article key={o.id} id={o.code} className="grid scroll-mt-28 gap-3 rounded-xl border bg-background p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex flex-wrap items-center gap-x-1.5 font-heading text-lg font-semibold">
                    {o.originZone.name} <ArrowRight className="size-4 text-muted-foreground" /> {o.destinationZone.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {o.code} · đăng {timeAgo(o.createdAt)}
                  </p>
                </div>
                {tab === "mine" ? (
                  <Badge variant={o.status === "CANCELLED" ? "destructive" : "secondary"}>{ORDER_STATUS_LABELS[o.status]}</Badge>
                ) : (
                  <Badge variant="outline">{VEHICLE_LABELS[o.vehicleType]}</Badge>
                )}
              </div>
              <ul className="grid gap-1.5 text-sm">
                <li className="flex gap-2">
                  <CalendarClock className="size-4 shrink-0 text-muted-foreground" /> {formatDateTime(o.pickupTime)}
                </li>
                <li className="flex gap-2">
                  <MapPin className="size-4 shrink-0 text-muted-foreground" />
                  <span>
                    {o.pickupAddress}
                    <br />→ {o.dropoffAddress}
                  </span>
                </li>
                <li className="flex gap-2">
                  <Users className="size-4 shrink-0 text-muted-foreground" /> {o.passengerCount} khách
                  {o.vehicle && ` · xe ${o.vehicle.licensePlate}`}
                </li>
                {o.note && (
                  <li className="flex gap-2">
                    <StickyNote className="size-4 shrink-0 text-muted-foreground" /> {o.note}
                  </li>
                )}
              </ul>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Giá khách trả</p>
                  <p className="font-semibold tabular-nums">{formatVnd(o.totalPrice)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Tài xế nhận (sau phí {o.feePercent}%)</p>
                  <p className="font-semibold text-emerald-700 tabular-nums">{formatVnd(o.driverNetIncome)}</p>
                </div>
              </div>

              {tab === "open" && (
                <ClaimButton orderId={o.id} summary={summary} vehicles={vehicles.filter((v) => v.vehicleType === o.vehicleType)} />
              )}

              {o.status === "DRIVER_ASSIGNED" && (
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  Chờ khách thanh toán
                  {o.paymentDeadline && (
                    <>
                      {" "}(còn <Countdown to={o.paymentDeadline.toISOString()} expiredText="hết hạn" />)
                    </>
                  )}
                  . Số điện thoại khách hiện sau khi khách thanh toán.
                </p>
              )}
              {showCustomer && (
                <div className="grid gap-2 rounded-lg border p-3 text-sm">
                  <p>
                    Khách: <b>{o.customer.fullName}</b>
                  </p>
                  <p className="flex flex-wrap gap-2">
                    <Button size="sm" render={<a href={`tel:${o.customer.phone}`} />} nativeButton={false}>
                      <Phone /> {formatPhone(o.customer.phone)}
                    </Button>
                    <Button size="sm" variant="outline" render={<a href={`https://zalo.me/${o.customer.phone}`} target="_blank" rel="noopener" />} nativeButton={false}>
                      Zalo
                    </Button>
                    <Button size="sm" variant="outline" render={<a href={`/don/${o.code}/hop-dong`} target="_blank" rel="noopener" />} nativeButton={false}>
                      <FileText /> Hợp đồng
                    </Button>
                  </p>
                  <p>
                    {collect > 0 ? (
                      <>Thu khách khi đi: <b className="tabular-nums">{formatVnd(collect)}</b></>
                    ) : (
                      <>Khách đã trả toàn bộ cho HTX. HTX thanh toán lại {formatVnd(o.driverNetIncome)} cho bạn.</>
                    )}
                  </p>
                </div>
              )}
              {(o.status === "CONFIRMED" || o.status === "IN_PROGRESS") && <AdvanceButton orderId={o.id} status={o.status} />}
              {(o.status === "DRIVER_ASSIGNED" || o.status === "CONFIRMED") && (
                <WithdrawButton orderId={o.id} summary={summary} penalty={o.status === "CONFIRMED" ? o.platformFee : 0} />
              )}
              {o.status === "CANCELLED" && o.cancelReason && (
                <p className="text-sm text-muted-foreground">Lý do huỷ: {o.cancelReason}</p>
              )}
            </article>
          );
        })}
      </main>
    </div>
  );
}

/** Chưa đăng nhập: xem đơn đang chờ, nhận đơn qua Zalo HTX. */
async function PublicDriverHome() {
  const [orders, contact] = await Promise.all([listPublicOrders(), claimContact()]);
  return (
    <PublicDriverShell>
      <p className="px-1 text-sm text-muted-foreground">
        {orders.length} đơn đang chờ. Chọn đơn rồi nhắn HTX qua {contact.telegramUrl ? "Telegram hoặc Zalo" : "Zalo"} để xác nhận; tài xế có tài khoản đăng nhập để nhận ngay.
      </p>
      <PublicOrderList orders={orders} contact={contact} />
    </PublicDriverShell>
  );
}

async function emptyTripData(driverId: string) {
  await expireEmptyTrips();
  const [zones, routes, trips, rules] = await Promise.all([
    db.query.zones.findMany({
      where: eq(schema.zones.active, true),
      orderBy: [asc(schema.zones.sortOrder)],
      columns: { id: true, name: true },
    }),
    db.query.routePrices.findMany({ where: eq(schema.routePrices.active, true) }),
    db.query.emptyTrips.findMany({
      where: and(
        eq(schema.emptyTrips.driverId, driverId),
        or(inArray(schema.emptyTrips.status, ["OPEN", "BOOKED"]), gte(schema.emptyTrips.updatedAt, new Date(nowMs() - 7 * 86400_000))),
      ),
      orderBy: [desc(schema.emptyTrips.departFrom)],
      limit: 20,
      with: { originZone: true, destinationZone: true, vehicle: { columns: { licensePlate: true } } },
    }),
    getSetting("booking_rules"),
  ]);
  const prices = Object.fromEntries(routes.map((r) => [`${r.originZoneId}|${r.destinationZoneId}|${r.vehicleType}`, r.basePrice]));
  return { zones, prices, trips, rules };
}
