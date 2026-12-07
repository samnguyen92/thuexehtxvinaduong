"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { cancelOrder, loadOrderForCustomer, raisePrice, setPaymentMode } from "@/lib/orders";

async function owned(code: string, token: string) {
  return loadOrderForCustomer(z.string().max(20).parse(code), z.string().max(64).parse(token));
}

function done(code: string, message?: string): ActionResult {
  revalidatePath(`/don/${code}`);
  return { ok: true, message };
}

export async function customerRaisePrice(code: string, token: string, newPrice: number): Promise<ActionResult> {
  const order = await owned(code, token);
  if (!order) return { ok: false, error: "Không tìm thấy đơn" };
  const res = await raisePrice(order.id, z.number().int().parse(newPrice));
  return res.ok ? done(order.code, "Đã cập nhật giá, tài xế sẽ thấy giá mới") : res;
}

export async function customerChoosePayment(code: string, token: string, mode: "DEPOSIT" | "FULL"): Promise<ActionResult> {
  const order = await owned(code, token);
  if (!order) return { ok: false, error: "Không tìm thấy đơn" };
  const res = await setPaymentMode(order.id, z.enum(["DEPOSIT", "FULL"]).parse(mode));
  return res.ok ? done(order.code) : res;
}

export async function customerCancel(code: string, token: string, reason: string): Promise<ActionResult> {
  const order = await owned(code, token);
  if (!order) return { ok: false, error: "Không tìm thấy đơn" };
  const res = await cancelOrder(order.id, "CUSTOMER", null, z.string().trim().max(300).parse(reason) || "Khách huỷ");
  if (!res.ok) return res;
  return done(
    order.code,
    res.refundable
      ? "Đã huỷ đơn. HTX sẽ liên hệ để hoàn tiền cho bạn."
      : order.amountPaid > 0
        ? "Đã huỷ đơn. Huỷ trong thời gian không hoàn cọc theo chính sách."
        : "Đã huỷ đơn",
  );
}
