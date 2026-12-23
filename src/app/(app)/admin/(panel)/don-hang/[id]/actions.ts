"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, firstIssue } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { approveDriverRequest, rejectDriverRequest } from "@/lib/driver-requests";
import { formatVnd } from "@/lib/labels";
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

/** Duyệt tài xế xin nhận đơn: gán đơn, tuỳ chọn gắn Zalo/Telegram đã gửi yêu cầu với tài xế. */
export async function adminApproveRequest(
  orderId: string,
  requestId: string,
  driverId: string,
  vehicleId: string,
  linkAccount: boolean,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const res = await approveDriverRequest(z.uuid().parse(requestId), admin.id, {
    driverId: z.uuid().parse(driverId),
    vehicleId: z.uuid().parse(vehicleId),
    linkAccount: z.boolean().parse(linkAccount),
  });
  return res.ok ? done(orderId, "Đã duyệt và gán tài xế") : res;
}

export async function adminRejectRequest(orderId: string, requestId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const res = await rejectDriverRequest(z.uuid().parse(requestId), admin.name);
  return res.ok ? done(orderId, "Đã từ chối và báo tài xế") : res;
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
