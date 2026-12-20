import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, gte, inArray, sql } from "drizzle-orm";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db, schema } from "@/db";
import type { OrderStatus } from "@/db/schema";
import { ORDER_STATUS_LABELS, VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { expireOverdueOrders } from "@/lib/orders";
import { formatPhone } from "@/lib/phone";
import { getSetting } from "@/lib/settings";
import { driverShareText } from "@/lib/share-text";
import { formatDateTime, timeAgo, nowMs } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Đơn đặt xe" };

const TABS: { key: string; label: string; statuses: OrderStatus[] }[] = [
  { key: "cho-tai-xe", label: "Chờ tài xế", statuses: ["PENDING_DRIVER"] },
  { key: "cho-thanh-toan", label: "Chờ thanh toán", statuses: ["DRIVER_ASSIGNED"] },
  { key: "da-xac-nhan", label: "Đã xác nhận", statuses: ["CONFIRMED", "IN_PROGRESS"] },
  { key: "hoan-thanh", label: "Hoàn thành", statuses: ["COMPLETED"] },
  { key: "da-huy", label: "Đã huỷ", statuses: ["CANCELLED"] },
  { key: "can-hoan", label: "Cần hoàn tiền", statuses: ["PENDING_DRIVER", "DRIVER_ASSIGNED", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] },
];

/** Đơn còn khoản phải hoàn cho khách (đã huỷ, hoặc khách chuyển dư). */
const refundPending = sql`${schema.orders.refundAmount} > ${schema.orders.refundedAmount}`;

export default async function OrdersPage({ searchParams }: PageProps<"/admin/don-hang">) {
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  await expireOverdueOrders();

  const [counts, [refunds], orders, rules] = await Promise.all([
    db
      .select({ status: schema.orders.status, n: sql<number>`count(*)::int` })
      .from(schema.orders)
      .groupBy(schema.orders.status),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.orders)
      .where(refundPending),
    db.query.orders.findMany({
      where: and(
        inArray(schema.orders.status, tab.statuses),
        // Đơn đã kết thúc: chỉ hiện 30 ngày gần nhất.
        tab.key === "hoan-thanh" || tab.key === "da-huy"
          ? gte(schema.orders.updatedAt, new Date(nowMs() - 30 * 86400_000))
          : undefined,
        tab.key === "can-hoan" ? refundPending : undefined,
      ),
      orderBy: tab.key === "hoan-thanh" || tab.key === "da-huy" ? [desc(schema.orders.updatedAt)] : [asc(schema.orders.pickupTime)],
      with: { customer: true, driver: true, vehicle: true, originZone: true, destinationZone: true, driverRequests: { columns: { status: true } } },
      limit: 200,
    }),
    getSetting("booking_rules"),
  ]);
  const count = (statuses: OrderStatus[]) =>
    counts.filter((c) => statuses.includes(c.status)).reduce((s, c) => s + c.n, 0);
  const now = nowMs();

  return (
    <>
      <AutoRefresh seconds={15} />
      <PageHeader title="Đơn đặt xe" description="Tự cập nhật mỗi 15 giây. Bấm vào mã đơn để xem chi tiết và thao tác." />
      <nav className="mb-4 flex gap-1 overflow-x-auto border-b">
        {TABS.map((t) => {
          const n = t.key === "can-hoan" ? (refunds?.n ?? 0) : count(t.statuses);
          return (
            <Link
              key={t.key}
              href={`/admin/don-hang?tab=${t.key}`}
              className={cn(
                "-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm",
                t.key === tab.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {n > 0 && t.key !== "hoan-thanh" && t.key !== "da-huy" && (
                <span className={cn("rounded-full px-1.5 text-xs", t.key === "cho-tai-xe" || t.key === "can-hoan" ? "bg-primary text-white" : "bg-muted")}>{n}</span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="rounded-xl border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mã đơn</TableHead>
              <TableHead>Tuyến · giờ đón</TableHead>
              <TableHead>Khách</TableHead>
              <TableHead className="text-right">Giá</TableHead>
              <TableHead>{tab.key === "cho-tai-xe" ? "Chờ" : "Tài xế"}</TableHead>
              {tab.key === "cho-tai-xe" && <TableHead className="w-12" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  Không có đơn nào.
                </TableCell>
              </TableRow>
            )}
            {orders.map((o) => {
              const waited = (now - o.createdAt.getTime()) / 60_000;
              const late = o.status === "PENDING_DRIVER" && waited >= rules.noDriverRemindMinutes;
              const lowPrice = o.totalPrice < o.referencePrice;
              return (
                <TableRow key={o.id} className={cn(late && "bg-red-50 hover:bg-red-100/70")}>
                  <TableCell>
                    <Link href={`/admin/don-hang/${o.id}`} className="font-medium text-primary hover:underline">
                      {o.code}
                    </Link>
                    <p className="text-xs text-muted-foreground">{VEHICLE_LABELS[o.vehicleType]}</p>
                  </TableCell>
                  <TableCell>
                    <p className="flex items-center gap-1 font-medium">
                      {o.originZone.name} <ArrowRight className="size-3.5 text-muted-foreground" /> {o.destinationZone.name}
                    </p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(o.pickupTime)}</p>
                  </TableCell>
                  <TableCell>
                    <p>{o.customer.fullName}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">{formatPhone(o.customer.phone)}</p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <p className="font-medium">{formatVnd(o.totalPrice)}</p>
                    {lowPrice && (
                      <p className="text-xs text-amber-700">trả giá −{formatVnd(o.referencePrice - o.totalPrice)}</p>
                    )}
                    {o.status === "DRIVER_ASSIGNED" && <p className="text-xs text-muted-foreground">cần {formatVnd(o.amountDue)}</p>}
                  </TableCell>
                  <TableCell>
                    {o.status === "PENDING_DRIVER" ? (
                      <span className={cn("flex items-center gap-1 text-sm", late && "font-medium text-destructive")}>
                        {late && <AlertTriangle className="size-4" />}
                        {timeAgo(o.createdAt)}
                        {o.driverRequests.some((r) => r.status === "PENDING") && (
                          <Badge>{o.driverRequests.filter((r) => r.status === "PENDING").length} tài xế đăng ký</Badge>
                        )}
                      </span>
                    ) : o.driver ? (
                      <>
                        <p>{o.driver.fullName}</p>
                        <p className="text-xs text-muted-foreground">{o.vehicle?.licensePlate}</p>
                      </>
                    ) : (
                      <Badge variant="secondary">{ORDER_STATUS_LABELS[o.status]}</Badge>
                    )}
                    {o.status === "CANCELLED" && o.cancelReason && (
                      <p className="text-xs text-muted-foreground">{o.cancelReason}</p>
                    )}
                    {o.refundAmount > o.refundedAmount && (
                      <p className="text-xs font-medium text-destructive">
                        Cần hoàn {formatVnd(o.refundAmount - o.refundedAmount)}
                        {o.refundAccount ? " · đã có STK" : " · chưa có STK"}
                      </p>
                    )}
                  </TableCell>
                  {tab.key === "cho-tai-xe" && (
                    <TableCell>
                      <CopyButton
                        size="icon-sm"
                        variant="ghost"
                        label="Sao chép tin đăng nhóm Zalo tài xế"
                        text={driverShareText({
                          ...o,
                          origin: o.originZone.name,
                          destination: o.destinationZone.name,
                        })}
                      />
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {tab.key === "cho-tai-xe" && (
        <p className="mt-3 text-xs text-muted-foreground">
          Dòng đỏ: chờ quá {rules.noDriverRemindMinutes} phút chưa có tài xế. Nút sao chép tạo tin đăng (không có SĐT khách) để dán
          vào nhóm Zalo tài xế.
        </p>
      )}
    </>
  );
}
