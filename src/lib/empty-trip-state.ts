import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

type Exec = Pick<typeof db, "update">;

/** Đơn đặt chuyến xe rỗng bị huỷ / quá hạn thanh toán: mở lại chuyến nếu còn kịp, không thì hết hạn. */
export async function releaseEmptyTrip(tx: Exec, tripId: string, minLeadHours: number) {
  const cutoff = new Date(Date.now() + minLeadHours * 3600_000);
  await tx
    .update(schema.emptyTrips)
    .set({
      orderId: null,
      status: sql`case when ${schema.emptyTrips.departTo} > ${cutoff.toISOString()}::timestamptz then 'OPEN' else 'EXPIRED' end::empty_trip_status`,
    })
    .where(and(eq(schema.emptyTrips.id, tripId), eq(schema.emptyTrips.status, "BOOKED")));
}

/** Tài xế bỏ chuyến của đơn đặt từ xe rỗng: chuyến xe rỗng không còn. */
export async function retireEmptyTrip(tx: Exec, tripId: string) {
  await tx.update(schema.emptyTrips).set({ status: "CANCELLED" }).where(eq(schema.emptyTrips.id, tripId));
}
