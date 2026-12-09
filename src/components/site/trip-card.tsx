import Link from "next/link";
import { ArrowRight, CalendarClock, Car } from "lucide-react";
import type { OpenEmptyTrip } from "@/lib/empty-trips";
import { VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { formatDateTime } from "@/lib/time";

/** Giờ đón của chuyến tài xế đăng: một mốc giờ, hoặc khung giờ (chuyến đăng trước đây). */
export function tripTimeText(trip: { departFrom: Date; departTo: Date }) {
  const from = formatDateTime(trip.departFrom);
  if (trip.departTo.getTime() === trip.departFrom.getTime()) return from;
  const to = formatDateTime(trip.departTo);
  return to.slice(0, -6) === from.slice(0, -6) ? `${from} – ${to.slice(-5)}` : `${from} – ${to}`;
}

/** Một chuyến tài xế đã đăng, hiển thị như một đơn: tuyến, ngày giờ, xe, giá đề xuất. */
export function TripCard({ trip }: { trip: OpenEmptyTrip }) {
  return (
    <Link
      href={`/chuyen-xe/${trip.id}`}
      className="grid gap-2 rounded-xl border bg-background p-4 transition-colors hover:border-primary sm:grid-cols-[1fr_auto] sm:items-center"
    >
      <div className="grid gap-1">
        <p className="flex items-center gap-2 font-heading text-lg font-semibold">
          {trip.originZone.name} <ArrowRight className="size-4 text-primary" /> {trip.destinationZone.name}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <CalendarClock className="size-4" /> {tripTimeText(trip)}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Car className="size-4" /> {VEHICLE_LABELS[trip.vehicle.vehicleType]}
          {trip.vehicle.model ? ` · ${trip.vehicle.model}` : ""}
        </p>
        {trip.note && <p className="text-sm">{trip.note}</p>}
      </div>
      <div className="flex items-center justify-between gap-3 sm:grid sm:justify-items-end">
        <div className="sm:text-right">
          <p className="text-xs text-muted-foreground">Giá đề xuất</p>
          <p className="font-heading text-xl font-bold text-primary">{formatVnd(trip.price)}</p>
        </div>
        <span className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">Đặt chuyến</span>
      </div>
    </Link>
  );
}
