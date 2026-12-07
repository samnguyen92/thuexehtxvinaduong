"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, firstIssue } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { BANKS } from "@/lib/banks";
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
    feePercent: num("feePercent"),
    maxDiscount: num("maxDiscount"),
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
