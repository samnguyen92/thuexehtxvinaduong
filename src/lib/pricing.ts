import type { PaymentMode } from "@/db/schema";

/** Làm tròn lên bội số 1.000đ. */
export function roundUp1000(n: number) {
  return Math.ceil(n / 1000) * 1000;
}

/** Giá thấp nhất khách được trả, làm tròn 10.000đ. */
export function minOfferPrice(referencePrice: number, maxDiscount: number) {
  return Math.ceil(Math.max(referencePrice - maxDiscount, referencePrice * 0.5) / 10_000) * 10_000;
}

/** Tính phí HTX, thu nhập tài xế và số tiền khách cần chuyển cho HTX. */
export function priceBreakdown(totalPrice: number, feePercent: number, mode: PaymentMode) {
  const platformFee = roundUp1000((totalPrice * feePercent) / 100);
  return {
    platformFee,
    driverNetIncome: totalPrice - platformFee,
    amountDue: mode === "FULL" ? totalPrice : platformFee,
  };
}
