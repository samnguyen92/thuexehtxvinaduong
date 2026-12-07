"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { firstIssue, type ActionResult } from "@/lib/action-result";
import { cancelEmptyTrip, postEmptyTrip } from "@/lib/empty-trips";
import { parseVnLocal } from "@/lib/time";
import { requireDriver } from "@/lib/driver-auth";
import { formatVnd } from "@/lib/labels";
import { advanceTrip, claimOrder, withdrawDriver } from "@/lib/orders";

export async function driverClaim(orderId: string, vehicleId: string): Promise<ActionResult> {
  const driver = await requireDriver();
  const res = await claimOrder(z.uuid().parse(orderId), driver.id, z.uuid().parse(vehicleId), { type: "DRIVER", id: driver.id });
  if (!res.ok) return res;
  revalidatePath("/tai-xe");
  return { ok: true, message: "Đã nhận đơn. Chờ khách thanh toán để xác nhận chuyến." };
}

export async function driverAdvance(orderId: string): Promise<ActionResult> {
  const driver = await requireDriver();
  const res = await advanceTrip(z.uuid().parse(orderId), { type: "DRIVER", id: driver.id }, driver.id);
  if (!res.ok) return res;
  revalidatePath("/tai-xe");
  return { ok: true, message: "Đã cập nhật chuyến" };
}

/** Tài xế huỷ chuyến đã nhận. Khách đã thanh toán thì ghi nợ phí huỷ bằng phí HTX của chuyến. */
export async function driverWithdraw(orderId: string, reason: string): Promise<ActionResult> {
  const driver = await requireDriver();
  const id = z.uuid().parse(orderId);
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, id), columns: { status: true } });
  const res = await withdrawDriver(
    id,
    { type: "DRIVER", id: driver.id },
    z.string().trim().max(300).parse(reason) || "Tài xế huỷ",
    order?.status === "CONFIRMED",
  );
  if (!res.ok) return res;
  revalidatePath("/tai-xe");
  return { ok: true, message: res.penalty ? `Đã huỷ chuyến. Ghi nợ phí huỷ ${formatVnd(res.penalty)}.` : "Đã huỷ chuyến" };
}

const EmptyTripSchema = z.object({
  vehicleId: z.uuid("Chọn xe"),
  originZoneId: z.uuid("Chọn điểm đi"),
  destinationZoneId: z.uuid("Chọn điểm đến"),
  departFrom: z.string().transform((v, ctx) => {
    const d = parseVnLocal(v);
    if (!d) ctx.addIssue({ code: "custom", message: "Chọn giờ đón sớm nhất" });
    return d ?? new Date(0);
  }),
  departTo: z.string().transform((v, ctx) => {
    const d = parseVnLocal(v);
    if (!d) ctx.addIssue({ code: "custom", message: "Chọn giờ đón muộn nhất" });
    return d ?? new Date(0);
  }),
  price: z.coerce.number().int("Giá không hợp lệ").positive("Nhập giá"),
  note: z
    .string()
    .trim()
    .max(300)
    .transform((v) => v || null),
});

/** Tài xế đăng chuyến xe rỗng. */
export async function driverPostEmptyTrip(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  const driver = await requireDriver();
  const parsed = EmptyTripSchema.safeParse(Object.fromEntries(["vehicleId", "originZoneId", "destinationZoneId", "departFrom", "departTo", "price", "note"].map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const res = await postEmptyTrip(driver.id, parsed.data);
  if (!res.ok) return res;
  revalidatePath("/tai-xe");
  revalidatePath("/xe-rong");
  return { ok: true, message: "Đã đăng chuyến. Khách đặt là bạn được báo ngay." };
}

export async function driverCancelEmptyTrip(tripId: string): Promise<ActionResult> {
  const driver = await requireDriver();
  const res = await cancelEmptyTrip(z.uuid().parse(tripId), driver.id);
  if (!res.ok) return res;
  revalidatePath("/tai-xe");
  revalidatePath("/xe-rong");
  return { ok: true, message: "Đã huỷ chuyến xe rỗng" };
}
