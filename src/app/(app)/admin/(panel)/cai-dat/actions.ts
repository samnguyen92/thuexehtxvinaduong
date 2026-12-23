"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { type ActionResult, firstIssue } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { BANKS } from "@/lib/banks";
import { createAdminSession } from "@/lib/session";
import { BankSchema, BookingRulesSchema, CompanySchema, saveSetting } from "@/lib/settings";

function strings(fd: FormData) {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
  return out;
}

function done(message: string): ActionResult {
  revalidatePath("/", "layout");
  return { ok: true, message };
}

export async function saveCompany(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = CompanySchema.safeParse(strings(fd));
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  await saveSetting("company", parsed.data);
  return done("Đã lưu thông tin công ty");
}

export async function saveBank(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const raw = strings(fd);
  const bank = BANKS.find((b) => b.bin === raw.bankBin);
  const parsed = BankSchema.safeParse({
    ...raw,
    bankName: bank?.name ?? "",
    accountNumber: (raw.accountNumber ?? "").replace(/\s/g, ""),
    // VietQR hiển thị tên chủ tài khoản in hoa không dấu.
    accountName: (raw.accountName ?? "").trim().toUpperCase(),
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  if (parsed.data.accountNumber && !/^\d{6,19}$/.test(parsed.data.accountNumber)) {
    return { ok: false, error: "Số tài khoản chỉ gồm 6–19 chữ số" };
  }
  await saveSetting("bank", parsed.data);
  return done("Đã lưu tài khoản nhận tiền");
}

export async function saveRules(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const raw = strings(fd);
  const num = (k: string) => Number((raw[k] ?? "").replace(/[^\d.]/g, ""));
  const parsed = BookingRulesSchema.safeParse({
    depositRequired: raw.depositRequired === "on",
    bargaining: raw.bargaining === "on",
    feePercent: num("feePercent"),
    maxDiscount: num("maxDiscount"),
    roundTrip: raw.roundTrip === "on",
    returnDiscountPercent: num("returnDiscountPercent"),
    maxReturnDays: num("maxReturnDays"),
    paymentTimeoutMinutes: num("paymentTimeoutMinutes"),
    noDriverRemindMinutes: num("noDriverRemindMinutes"),
    freeCancelHours: num("freeCancelHours"),
    minLeadHours: num("minLeadHours"),
    emptyTripMinPercent: num("emptyTripMinPercent"),
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  await saveSetting("booking_rules", parsed.data);
  return done("Đã lưu luật đặt xe");
}

const PasswordSchema = z
  .object({
    current: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
    // bcrypt chỉ dùng 72 byte đầu: chặn dài hơn để không có phần bị bỏ qua.
    next: z
      .string()
      .min(8, "Mật khẩu mới cần ít nhất 8 ký tự")
      .refine((s) => Buffer.byteLength(s) <= 72, "Mật khẩu mới quá dài (tối đa 72 ký tự không dấu)"),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, "Hai lần nhập mật khẩu mới không giống nhau")
  .refine((v) => v.next !== v.current, "Mật khẩu mới phải khác mật khẩu hiện tại");

/** Đổi mật khẩu của chính admin đang đăng nhập. Các thiết bị khác bị đăng xuất, thiết bị này giữ phiên. */
export async function changePassword(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = PasswordSchema.safeParse({ current: fd.get("current"), next: fd.get("next"), confirm: fd.get("confirm") });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const u = schema.users;
  const user = await db.query.users.findFirst({ where: eq(u.id, admin.id), columns: { passwordHash: true } });
  if (!user || !(await bcrypt.compare(parsed.data.current, user.passwordHash))) {
    return { ok: false, error: "Mật khẩu hiện tại không đúng" };
  }
  const passwordHash = await bcrypt.hash(parsed.data.next, 10);
  const [row] = await db
    .update(u)
    .set({ passwordHash })
    .where(and(eq(u.id, admin.id), eq(u.passwordHash, user.passwordHash)))
    .returning({ id: u.id });
  if (!row) return { ok: false, error: "Mật khẩu vừa được đổi ở nơi khác, vui lòng tải lại trang" };
  await createAdminSession(admin.id, passwordHash);
  return { ok: true, message: "Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất." };
}
