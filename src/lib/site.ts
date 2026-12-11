import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { VehicleType } from "@/db/schema";
import { isBookableVehicle } from "@/lib/labels";

export type BookingZone = { id: string; name: string; nameEn: string | null; defaultAddress: string | null };
export type BookingRoute = {
  originZoneId: string;
  destinationZoneId: string;
  vehicleType: VehicleType;
  basePrice: number;
  distanceKm: number | null;
  durationMinutes: number | null;
};

/** Vùng đang mở và bảng giá đang áp dụng, cho trang đặt xe. */
export async function getBookingData() {
  const [zones, routes] = await Promise.all([
    db.query.zones.findMany({
      where: eq(schema.zones.active, true),
      orderBy: [asc(schema.zones.sortOrder), asc(schema.zones.name)],
      columns: { id: true, name: true, nameEn: true, defaultAddress: true },
    }),
    db.query.routePrices.findMany({
      where: eq(schema.routePrices.active, true),
      columns: {
        originZoneId: true,
        destinationZoneId: true,
        vehicleType: true,
        basePrice: true,
        distanceKm: true,
        durationMinutes: true,
      },
    }),
  ]);
  const open = new Set(zones.map((z) => z.id));
  return {
    zones: zones as BookingZone[],
    routes: routes.filter((r) => isBookableVehicle(r.vehicleType) && open.has(r.originZoneId) && open.has(r.destinationZoneId)) as BookingRoute[],
  };
}
