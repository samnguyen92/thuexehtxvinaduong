import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowLeft, ArrowRight, CalendarClock, Car, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db, schema } from "@/db";
import { expireEmptyTrips, tripPickup } from "@/lib/empty-trips";
import { dict, isLocale, lp, zoneName } from "@/i18n";
import { VEHICLE_SEATS, formatVnd } from "@/lib/labels";
import { defaultPaymentMode, priceBreakdown } from "@/lib/pricing";
import { getSetting } from "@/lib/settings";
import { formatDateTime, nowMs, toVnLocal } from "@/lib/time";
import { EmptyTripBookForm } from "./book-form";

export async function generateMetadata({ params }: PageProps<"/[lang]/chuyen-xe/[id]">): Promise<Metadata> {
  const { lang } = await params;
  return { title: dict(isLocale(lang) ? lang : "vi").trip.metaTitle };
}

export default async function TripPage({ params }: PageProps<"/[lang]/chuyen-xe/[id]">) {
  const { id, lang: raw } = await params;
  const lang = isLocale(raw) ? raw : "vi";
  const t = dict(lang);
  const tt = t.trip;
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
  const pickup = tripPickup(trip, rules.minLeadHours, nowMs());
  const deposit = priceBreakdown(trip.price, rules.feePercent, defaultPaymentMode(rules)).amountDue;
  const bookable = open && pickup !== null;
  const zoneAddress = (z: { name: string; defaultAddress: string | null }) => z.defaultAddress ?? `Trung tâm ${z.name}`;

  return (
    <main className="mx-auto grid max-w-xl gap-4 px-4 py-6">
      <Link href={lp(lang, "/chuyen-xe")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {tt.back}
      </Link>
      <section className="grid gap-2 rounded-2xl border bg-background p-4">
        <p className="flex items-center gap-2 font-heading text-xl font-semibold">
          {zoneName(trip.originZone, lang)} <ArrowRight className="size-4 text-primary" /> {zoneName(trip.destinationZone, lang)}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <CalendarClock className="size-4" /> {tt.pickup(formatDateTime(pickup ?? trip.departFrom, lang))}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Car className="size-4" /> {t.common.vehicle[trip.vehicle.vehicleType]}
          {trip.vehicle.model ? ` · ${trip.vehicle.model}` : ""}
          {trip.vehicle.color ? `, ${trip.vehicle.color}` : ""} · {tt.maxPassengers(VEHICLE_SEATS[trip.vehicle.vehicleType])}
        </p>
        {trip.note && <p className="text-sm">{tt.driverNote} {trip.note}</p>}
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-sm text-muted-foreground">{t.trips.suggestedPrice}</span>
          <span className="font-heading text-2xl font-bold text-primary">{formatVnd(trip.price)}</span>
          <span className="text-sm text-muted-foreground">{tt.wholeCar}</span>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-emerald-600" /> {tt.payTerms(deposit)}
        </p>
      </section>

      <section className="rounded-2xl border bg-background p-4">
        {bookable ? (
          <EmptyTripBookForm
            tripId={trip.id}
            deposit={rules.depositRequired}
            pickupLocal={toVnLocal(pickup!)}
            seats={VEHICLE_SEATS[trip.vehicle.vehicleType]}
            pickupDefault={zoneAddress(trip.originZone)}
            dropoffDefault={zoneAddress(trip.destinationZone)}
            pickupHint={t.booking.pickupPlaceholder(zoneName(trip.originZone, lang))}
            dropoffHint={t.booking.dropoffPlaceholder(zoneName(trip.destinationZone, lang))}
          />
        ) : (
          <div className="grid justify-items-center gap-3 py-4 text-center">
            <p className="text-muted-foreground">{tt.closed}</p>
            <Button render={<Link href={lp(lang, "/chuyen-xe")} />} nativeButton={false}>
              {tt.seeOthers}
            </Button>
          </div>
        )}
      </section>
    </main>
  );
}
