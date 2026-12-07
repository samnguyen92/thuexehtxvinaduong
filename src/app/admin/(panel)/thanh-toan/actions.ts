"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { applyToOrder } from "@/lib/sepay";
import { patchSetting } from "@/lib/settings";

export async function generateSepayKey() {
  await requireAdmin();
  await patchSetting("sepay", { apiKey: randomBytes(24).toString("base64url") });
  revalidatePath("/admin/thanh-toan");
}

export async function assignTransaction(txId: string, code: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const orderCode = code.trim().toUpperCase();
  if (!/^TX\d{9}$/.test(orderCode)) return { ok: false, error: "Mã đơn có dạng TX + 9 số, vd TX261208001" };
  const res = await applyToOrder(z.uuid().parse(txId), orderCode, admin.id);
  revalidatePath("/admin/thanh-toan");
  return res.ok ? { ok: true, message: `Đã ghi vào đơn ${orderCode}` } : res;
}

/** Bỏ qua / khôi phục giao dịch không phải tiền đặt xe. */
export async function toggleIgnore(txId: string, ignore: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  await db
    .update(schema.bankTransactions)
    .set({ status: ignore ? "IGNORED" : "UNMATCHED", handledBy: admin.id })
    .where(
      and(
        eq(schema.bankTransactions.id, z.uuid().parse(txId)),
        eq(schema.bankTransactions.status, ignore ? "UNMATCHED" : "IGNORED"),
      ),
    );
  revalidatePath("/admin/thanh-toan");
  return { ok: true, message: ignore ? "Đã bỏ qua giao dịch" : "Đã khôi phục giao dịch" };
}
