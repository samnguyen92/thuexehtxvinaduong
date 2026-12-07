"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, firstIssue } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { advanceTrip, cancelOrder, claimOrder, recordPayment, releaseDriver } from "@/lib/orders";

function done(id: string, message: string): ActionResult {
  revalidatePath(`/admin/don-hang/${id}`);
  revalidatePath("/admin/don-hang");
  return { ok: true, message };
}

export async function adminAssign(orderId: string, driverId: string, vehicleId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const res = await claimOrder(z.uuid().parse(orderId), z.uuid().parse(driverId), z.uuid().parse(vehicleId), {
    type: "ADMIN",
    id: admin.id,
  });
  return res.ok ? done(orderId, "Đã gán tài xế") : res;
}

const PaymentSchema = z.object({
  amount: z.coerce.number().int().positive("Số tiền phải lớn hơn 0"),
  method: z.enum(["VIETQR", "CASH", "OTHER"]),
  reference: z
    .string()
    .trim()
    .max(100)
    .transform((v) => v || null),
  note: z
    .string()
    .trim()
    .max(300)
    .transform((v) => v || null),
});

export async function adminRecordPayment(orderId: string, _prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = PaymentSchema.safeParse({
    amount: String(fd.get("amount") ?? "").replace(/\D/g, ""),
    method: fd.get("method"),
    reference: fd.get("reference") ?? "",
    note: fd.get("note") ?? "",
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const res = await recordPayment(z.uuid().parse(orderId), parsed.data, admin.id);
  if (!res.ok) return res;
  return done(orderId, res.confirmed ? "Đã ghi nhận tiền. Đơn đã xác nhận, hai bên thấy SĐT và hợp đồng." : "Đã ghi nhận tiền");
}

export async function adminRelease(orderId: string, reason: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const res = await releaseDriver(z.uuid().parse(orderId), admin.id, reason.trim() || "Admin đổi tài xế");
  return res.ok ? done(orderId, "Đã trả đơn về chờ tài xế") : res;
}

export async function adminCancel(orderId: string, by: "CUSTOMER" | "DRIVER" | "ADMIN", reason: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const res = await cancelOrder(z.uuid().parse(orderId), z.enum(["CUSTOMER", "DRIVER", "ADMIN"]).parse(by), admin.id, reason.trim() || "Admin huỷ");
  if (!res.ok) return res;
  return done(orderId, res.refundable ? "Đã huỷ. Cần hoàn tiền cho khách." : "Đã huỷ đơn");
}

export async function adminAdvance(orderId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const res = await advanceTrip(z.uuid().parse(orderId), { type: "ADMIN", id: admin.id });
  return res.ok ? done(orderId, "Đã cập nhật chuyến") : res;
}
