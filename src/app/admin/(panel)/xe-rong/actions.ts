"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { cancelEmptyTrip } from "@/lib/empty-trips";

export async function adminCancelEmptyTrip(tripId: string): Promise<ActionResult> {
  await requireAdmin();
  const res = await cancelEmptyTrip(z.uuid().parse(tripId), null);
  if (!res.ok) return res;
  revalidatePath("/admin/xe-rong");
  revalidatePath("/chuyen-xe");
  revalidatePath("/");
  return { ok: true, message: "Đã huỷ chuyến" };
}
