import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowLeft, ArrowRight, CalendarClock, Car, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db, schema } from "@/db";
import { earliestPickup, expireEmptyTrips } from "@/lib/empty-trips";
import { VEHICLE_LABELS, VEHICLE_SEATS, formatVnd } from "@/lib/labels";
import { priceBreakdown } from "@/lib/pricing";
import { getSetting } from "@/lib/settings";
import { formatDateTime, nowMs, toVnLocal } from "@/lib/time";
import { EmptyTripBookForm } from "./book-form";

export const metadata: Metadata = { title: "Đặt chuyến xe rỗng" };

export default async function EmptyTripPage({ params }: PageProps<"/xe-rong/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  await expireEmptyTrips();
  const [trip, rules] = await Promise.all([
    db.query.emptyTrips.findFirst({
      where: eq(schema.emptyTrips.id, id),
      with: { originZone: true, destinationZone: true, vehicle: true },
    }),
    getSetting("booking_rules"),
  ]);
  if (!trip) notFound();
  const open = trip.status === "OPEN";
  const earliest = earliestPickup(trip, rules.minLeadHours, nowMs());
  const deposit = priceBreakdown(trip.price, rules.feePercent, "DEPOSIT").amountDue;
  const windowText = `${formatDateTime(earliest)} – ${formatDateTime(trip.departTo)}`;

  return (
    <main className="mx-auto grid max-w-xl gap-4 px-4 py-6">
      <Link href="/xe-rong" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Chuyến xe rỗng khác
      </Link>
      <section className="grid gap-2 rounded-2xl border bg-background p-4">
        <p className="flex items-center gap-2 font-heading text-xl font-semibold">
          {trip.originZone.name} <ArrowRight className="size-4 text-primary" /> {trip.destinationZone.name}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <CalendarClock className="size-4" /> Đón {windowText}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Car className="size-4" /> {VEHICLE_LABELS[trip.vehicle.vehicleType]}
          {trip.vehicle.model ? ` · ${trip.vehicle.model}` : ""}
          {trip.vehicle.color ? `, ${trip.vehicle.color}` : ""} · tối đa {VEHICLE_SEATS[trip.vehicle.vehicleType]} khách
        </p>
        {trip.note && <p className="text-sm">Tài xế ghi chú: {trip.note}</p>}
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-heading text-2xl font-bold text-primary">{formatVnd(trip.price)}</span>
          {trip.referencePrice > trip.price && <span className="text-sm text-muted-foreground line-through">{formatVnd(trip.referencePrice)}</span>}
          <span className="text-sm text-muted-foreground">cả xe, một chiều</span>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-emerald-600" /> Cọc {formatVnd(deposit)} hoặc trả toàn bộ cho HTX, phần còn lại trả tài xế. Có hợp
          đồng vận chuyển điện tử.
        </p>
      </section>

      <section className="rounded-2xl border bg-background p-4">
        {open && earliest.getTime() <= trip.departTo.getTime() ? (
          <EmptyTripBookForm
            tripId={trip.id}
            minLocal={toVnLocal(new Date(Math.ceil(earliest.getTime() / 300_000) * 300_000))}
            maxLocal={toVnLocal(trip.departTo)}
            windowText={windowText}
            seats={VEHICLE_SEATS[trip.vehicle.vehicleType]}
            pickupHint={`Số nhà, đường ở ${trip.originZone.name}`}
            dropoffHint={`Số nhà, đường ở ${trip.destinationZone.name}`}
          />
        ) : (
          <div className="grid justify-items-center gap-3 py-4 text-center">
            <p className="text-muted-foreground">Chuyến này đã có khách đặt hoặc đã đóng.</p>
            <Button render={<Link href="/xe-rong" />} nativeButton={false}>
              Xem chuyến khác
            </Button>
          </div>
        )}
      </section>
    </main>
  );
}
