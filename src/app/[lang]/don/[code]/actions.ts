"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { BANKS } from "@/lib/banks";
import { formatVnd } from "@/lib/labels";
import { cancelOrder, loadOrderForCustomer, raisePrice, saveRefundAccount, setPaymentMode } from "@/lib/orders";
import { isLocale, type Locale } from "@/i18n/config";
import { trResult } from "@/i18n/errors";

const L = (v: unknown): Locale => (isLocale(v) ? v : "vi");

async function owned(code: string, token: string) {
  return loadOrderForCustomer(z.string().max(20).parse(code), z.string().max(64).parse(token));
}

function done(code: string, message?: string): ActionResult {
  revalidatePath(`/vi/don/${code}`);
  revalidatePath(`/en/don/${code}`);
  return { ok: true, message };
}

export async function customerRaisePrice(code: string, token: string, newPrice: number, lang?: string): Promise<ActionResult> {
  return trResult(await customerRaisePriceVi(code, token, newPrice), L(lang));
}

async function customerRaisePriceVi(code: string, token: string, newPrice: number): Promise<ActionResult> {
  const order = await owned(code, token);
  if (!order) return { ok: false, error: "Không tìm thấy đơn" };
  const res = await raisePrice(order.id, z.number().int().parse(newPrice));
  return res.ok ? done(order.code, "Đã cập nhật giá, tài xế sẽ thấy giá mới") : res;
}

export async function customerChoosePayment(code: string, token: string, mode: "DEPOSIT" | "FULL", lang?: string): Promise<ActionResult> {
  return trResult(await customerChoosePaymentVi(code, token, mode), L(lang));
}

async function customerChoosePaymentVi(code: string, token: string, mode: "DEPOSIT" | "FULL"): Promise<ActionResult> {
  const order = await owned(code, token);
  if (!order) return { ok: false, error: "Không tìm thấy đơn" };
  const res = await setPaymentMode(order.id, z.enum(["DEPOSIT", "FULL"]).parse(mode));
  return res.ok ? done(order.code) : res;
}

export async function customerCancel(code: string, token: string, reason: string, lang?: string): Promise<ActionResult> {
  return trResult(await customerCancelVi(code, token, reason), L(lang));
}

async function customerCancelVi(code: string, token: string, reason: string): Promise<ActionResult> {
  const order = await owned(code, token);
  if (!order) return { ok: false, error: "Không tìm thấy đơn" };
  const res = await cancelOrder(order.id, "CUSTOMER", null, z.string().trim().max(300).parse(reason) || "Khách huỷ");
  if (!res.ok) return res;
  return done(
    order.code,
    res.refund > 0
      ? `Đã huỷ đơn. HTX sẽ hoàn ${formatVnd(res.refund)}, vui lòng nhập số tài khoản nhận tiền.`
      : res.forfeit > 0
        ? "Đã huỷ đơn. Huỷ sát giờ đón nên không hoàn cọc theo chính sách."
        : "Đã huỷ đơn",
  );
}

export async function customerRefundAccount(code: string, token: string, fd: FormData, lang?: string): Promise<ActionResult> {
  return trResult(await customerRefundAccountVi(code, token, fd), L(lang));
}

async function customerRefundAccountVi(code: string, token: string, fd: FormData): Promise<ActionResult> {
  const order = await owned(code, token);
  if (!order) return { ok: false, error: "Không tìm thấy đơn" };
  const bank = BANKS.find((b) => b.bin === String(fd.get("bankBin") ?? ""));
  if (!bank) return { ok: false, error: "Chọn ngân hàng" };
  const accountNumber = String(fd.get("accountNumber") ?? "").replace(/\s/g, "");
  if (!/^\d{6,19}$/.test(accountNumber)) return { ok: false, error: "Số tài khoản không hợp lệ" };
  const accountName = String(fd.get("accountName") ?? "").trim().toUpperCase().slice(0, 100);
  if (accountName.length < 3) return { ok: false, error: "Nhập tên chủ tài khoản" };
  const res = await saveRefundAccount(order.id, { bankBin: bank.bin, bankName: bank.name, accountNumber, accountName });
  return res.ok ? done(order.code, "Đã gửi số tài khoản. HTX sẽ chuyển hoàn sớm.") : res;
}
