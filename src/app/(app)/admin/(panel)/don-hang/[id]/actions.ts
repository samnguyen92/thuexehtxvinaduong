"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { type ActionResult, firstIssue } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { formatVnd } from "@/lib/labels";
import { notifyRequestRejected } from "@/lib/zalo/notify";
import { advanceTrip, cancelOrder, claimOrder, recordPayment, recordRefund, withdrawDriver } from "@/lib/orders";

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

/** Duyệt tài xế xin nhận đơn qua Zalo: gán đơn, tuỳ chọn gắn Zalo đó với tài xế. */
export async function adminApproveRequest(
  orderId: string,
  requestId: string,
  driverId: string,
  vehicleId: string,
  linkZalo: boolean,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const request = await db.query.driverRequests.findFirst({
    where: and(eq(schema.driverRequests.id, z.uuid().parse(requestId)), eq(schema.driverRequests.orderId, z.uuid().parse(orderId))),
  });
  if (request?.status !== "PENDING") return { ok: false, error: "Yêu cầu này đã được xử lý" };
  const res = await claimOrder(
    request.orderId,
    z.uuid().parse(driverId),
    z.uuid().parse(vehicleId),
    { type: "ADMIN", id: admin.id },
    { id: request.id, linkZalo: z.boolean().parse(linkZalo) },
  );
  return res.ok ? done(orderId, "Đã duyệt và gán tài xế") : res;
}

export async function adminRejectRequest(orderId: string, requestId: string): Promise<ActionResult> {
  await requireAdmin();
  const r = schema.driverRequests;
  const [row] = await db
    .update(r)
    .set({ status: "REJECTED" })
    .where(and(eq(r.id, z.uuid().parse(requestId)), eq(r.orderId, z.uuid().parse(orderId)), eq(r.status, "PENDING")))
    .returning({ id: r.id });
  if (!row) return { ok: false, error: "Yêu cầu này đã được xử lý" };
  notifyRequestRejected(row.id);
  return done(orderId, "Đã từ chối, tài xế được báo qua Zalo");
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

export async function adminWithdraw(orderId: string, reason: string, penalty: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  const res = await withdrawDriver(
    z.uuid().parse(orderId),
    { type: "ADMIN", id: admin.id },
    z.string().trim().max(300).parse(reason) || "Tài xế không chạy được",
    z.boolean().parse(penalty),
  );
  if (!res.ok) return res;
  return done(orderId, `Đơn đã mở lại cho tài xế khác${res.penalty ? `, ghi nợ phí huỷ ${formatVnd(res.penalty)}` : ""}`);
}

export async function adminCancel(orderId: string, by: "CUSTOMER" | "ADMIN", reason: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const res = await cancelOrder(z.uuid().parse(orderId), z.enum(["CUSTOMER", "ADMIN"]).parse(by), admin.id, reason.trim() || "Admin huỷ");
  if (!res.ok) return res;
  return done(orderId, res.refund > 0 ? `Đã huỷ. Cần hoàn ${formatVnd(res.refund)} cho khách.` : "Đã huỷ đơn");
}

export async function adminRecordRefund(orderId: string, _prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = PaymentSchema.safeParse({
    amount: String(fd.get("amount") ?? "").replace(/\D/g, ""),
    method: fd.get("method"),
    reference: fd.get("reference") ?? "",
    note: fd.get("note") ?? "",
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const res = await recordRefund(z.uuid().parse(orderId), parsed.data, admin.id);
  if (!res.ok) return res;
  return done(orderId, res.done ? "Đã hoàn đủ tiền cho khách" : "Đã ghi nhận một phần tiền hoàn");
}

export async function adminAdvance(orderId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const res = await advanceTrip(z.uuid().parse(orderId), { type: "ADMIN", id: admin.id });
  return res.ok ? done(orderId, "Đã cập nhật chuyến") : res;
}
