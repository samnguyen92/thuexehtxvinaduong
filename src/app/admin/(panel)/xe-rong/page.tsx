import type { Metadata } from "next";
import Link from "next/link";
import { desc, inArray, sql } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db, schema } from "@/db";
import type { EmptyTripStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { expireEmptyTrips } from "@/lib/empty-trips";
import { EMPTY_TRIP_STATUS_LABELS, VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { AdminCancelTrip } from "./cancel-button";

export const metadata: Metadata = { title: "Chuyến tài xế đăng" };

const TABS: { key: string; label: string; statuses: EmptyTripStatus[] }[] = [
  { key: "dang-mo", label: "Đang nhận khách", statuses: ["OPEN"] },
  { key: "co-khach", label: "Đã có khách", statuses: ["BOOKED"] },
  { key: "da-dong", label: "Đã huỷ / hết hạn", statuses: ["CANCELLED", "EXPIRED"] },
];

export default async function AdminEmptyTrips({ searchParams }: PageProps<"/admin/xe-rong">) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  await expireEmptyTrips();
  const [counts, trips] = await Promise.all([
    db
      .select({ status: schema.emptyTrips.status, n: sql<number>`count(*)::int` })
      .from(schema.emptyTrips)
      .groupBy(schema.emptyTrips.status),
    db.query.emptyTrips.findMany({
      where: inArray(schema.emptyTrips.status, tab.statuses),
      orderBy: [desc(schema.emptyTrips.departFrom)],
      limit: 100,
      with: {
        originZone: true,
        destinationZone: true,
        driver: { columns: { id: true, fullName: true, phone: true } },
        vehicle: { columns: { licensePlate: true, vehicleType: true } },
      },
    }),
  ]);
  const count = new Map(counts.map((c) => [c.status, c.n]));
  const orderCodes = new Map(
    (
      await db.query.orders.findMany({
        where: inArray(schema.orders.id, trips.map((t) => t.orderId).filter(Boolean) as string[]).if(trips.some((t) => t.orderId)),
        columns: { id: true, code: true },
      })
    ).map((o) => [o.id, o.code]),
  );

  return (
    <>
      <PageHeader
        title="Chuyến tài xế đăng"
        description="Tài xế tự đăng chuyến (tuyến, giờ chạy, giá đề xuất) trên trang /tai-xe. Khách đặt ở trang /chuyen-xe, đơn vào thẳng mục Chờ thanh toán."
      />
      <section className="min-w-0 rounded-xl border bg-background">
        <div className="flex flex-wrap gap-1 border-b p-2">
          {TABS.map((t) => {
            const n = t.statuses.reduce((s, st) => s + (count.get(st) ?? 0), 0);
            return (
              <Link
                key={t.key}
                href={`/admin/xe-rong?tab=${t.key}`}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm",
                  t.key === tab.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                )}
              >
                {t.label}
                {n ? <span className="ml-1.5 opacity-80">{n}</span> : null}
              </Link>
            );
          })}
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tuyến · khung giờ đón</TableHead>
                <TableHead>Tài xế · xe</TableHead>
                <TableHead className="text-right">Giá</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {trips.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    Không có chuyến nào.
                  </TableCell>
                </TableRow>
              )}
              {trips.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <p className="font-medium">
                      {t.originZone.name} → {t.destinationZone.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(t.departFrom)} – {formatDateTime(t.departTo).slice(-5)}
                    </p>
                  </TableCell>
                  <TableCell>
                    <Link href={`/admin/tai-xe/${t.driver.id}`} className="hover:underline">
                      {t.driver.fullName}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {t.vehicle.licensePlate} · {VEHICLE_LABELS[t.vehicle.vehicleType]}
                    </p>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <p className="font-medium">{formatVnd(t.price)}</p>
                    <p className="text-xs text-muted-foreground line-through">{formatVnd(t.referencePrice)}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.status === "OPEN" ? "default" : "secondary"}>{EMPTY_TRIP_STATUS_LABELS[t.status]}</Badge>
                    {t.orderId && (
                      <Link href={`/admin/don-hang/${t.orderId}`} className="ml-2 text-sm text-primary hover:underline">
                        {orderCodes.get(t.orderId) ?? "Xem đơn"}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell className="text-right">{t.status === "OPEN" && <AdminCancelTrip tripId={t.id} />}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </>
  );
}
