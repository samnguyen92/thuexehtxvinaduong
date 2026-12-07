"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db, schema } from "@/db";
import { type ActionResult, firstIssue } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";

const DriverSchema = z.object({
  id: z.uuid().optional(),
  fullName: z.string().trim().min(2, "Nhập họ tên tài xế"),
  phone: z.string().transform((v, ctx) => {
    const p = normalizePhone(v);
    if (!p) ctx.addIssue({ code: "custom", message: "Số điện thoại không hợp lệ" });
    return p ?? "";
  }),
  licenseNumber: z.string().trim().optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  note: z.string().trim().optional(),
  /** Bỏ trống khi sửa = giữ mã cũ. */
  pin: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{6}$/.test(v), "Mã đăng nhập gồm 6 chữ số"),
});

export async function saveDriver(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = DriverSchema.safeParse({
    id: fd.get("id") || undefined,
    fullName: fd.get("fullName"),
    phone: fd.get("phone"),
    licenseNumber: fd.get("licenseNumber") ?? "",
    status: fd.get("status") ?? "ACTIVE",
    note: fd.get("note") ?? "",
    pin: fd.get("pin") ?? "",
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, pin, ...data } = parsed.data;
  if (!id && !pin) return { ok: false, error: "Đặt mã đăng nhập 6 số cho tài xế mới" };

  const dup = await db.query.drivers.findFirst({
    where: id
      ? and(eq(schema.drivers.phone, data.phone), ne(schema.drivers.id, id))
      : eq(schema.drivers.phone, data.phone),
    columns: { id: true },
  });
  if (dup) return { ok: false, error: "Số điện thoại này đã thuộc tài xế khác" };

  const values = {
    ...data,
    licenseNumber: data.licenseNumber || null,
    note: data.note || null,
    ...(pin ? { pinHash: await bcrypt.hash(pin, 10) } : {}),
  };
  if (id) {
    await db.update(schema.drivers).set(values).where(eq(schema.drivers.id, id));
  } else {
    await db.insert(schema.drivers).values(values);
  }
  revalidatePath("/admin/tai-xe");
  return { ok: true, message: id ? "Đã lưu tài xế" : "Đã thêm tài xế" };
}

const LEDGER_ACTIONS = {
  DRIVER_PAID: { kind: "SETTLEMENT", sign: -1 },
  HTX_PAID: { kind: "SETTLEMENT", sign: 1 },
  PENALTY: { kind: "PENALTY", sign: 1 },
  ADJUST_UP: { kind: "ADJUST", sign: 1 },
  ADJUST_DOWN: { kind: "ADJUST", sign: -1 },
} as const;

/** Ghi một dòng công nợ tay (tài xế nộp tiền, HTX chuyển tiền, điều chỉnh). */
export async function addLedgerEntry(driverId: string, _prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = z
    .object({
      type: z.enum(Object.keys(LEDGER_ACTIONS) as [keyof typeof LEDGER_ACTIONS], "Chọn loại"),
      amount: z.coerce.number().int().positive("Số tiền phải lớn hơn 0"),
      note: z.string().trim().max(300),
    })
    .safeParse({
      type: fd.get("type"),
      amount: String(fd.get("amount") ?? "").replace(/\D/g, ""),
      note: String(fd.get("note") ?? ""),
    });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { type, amount, note } = parsed.data;
  if (type.startsWith("ADJUST") && !note) return { ok: false, error: "Ghi rõ lý do điều chỉnh" };
  const a = LEDGER_ACTIONS[type];
  await db.insert(schema.driverLedger).values({
    driverId: z.uuid().parse(driverId),
    kind: a.kind,
    amount: a.sign * amount,
    note: note || null,
    createdBy: admin.id,
  });
  revalidatePath(`/admin/tai-xe/${driverId}`);
  revalidatePath("/admin/tai-xe");
  return { ok: true, message: "Đã ghi công nợ" };
}
