"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { ActionResult } from "@/lib/action-result";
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
