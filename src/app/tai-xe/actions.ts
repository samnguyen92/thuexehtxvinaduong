"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireDriver } from "@/lib/driver-auth";
import { advanceTrip, claimOrder } from "@/lib/orders";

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
