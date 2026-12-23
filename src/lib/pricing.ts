import type { PaymentMode } from "@/db/schema";

/** Làm tròn lên bội số 1.000đ. */
export function roundUp1000(n: number) {
  return Math.ceil(n / 1000) * 1000;
}

/** Mỗi lần bấm − + khách đổi giá bấy nhiêu. */
export const OFFER_STEP = 20_000;

/** Mức trả giá tối đa đang áp dụng. 0 = không cho trả giá, khách đặt đúng giá bảng. */
export const maxDiscountOf = (rules: { bargaining: boolean; maxDiscount: number }) => (rules.bargaining ? rules.maxDiscount : 0);

/** Giá thấp nhất khách được trả, làm tròn 10.000đ, không vượt giá bảng. */
export function minOfferPrice(referencePrice: number, maxDiscount: number) {
  const min = Math.ceil(Math.max(referencePrice - maxDiscount, referencePrice * 0.5) / 10_000) * 10_000;
  return Math.min(referencePrice, min);
}

/** Cách thanh toán của đơn mới, theo công tắc đặt cọc trong Cài đặt. */
export const defaultPaymentMode = (rules: { depositRequired: boolean }): PaymentMode => (rules.depositRequired ? "DEPOSIT" : "PAY_DRIVER");

/** Tính phí HTX, thu nhập tài xế và số tiền khách cần chuyển cho HTX. */
export function priceBreakdown(totalPrice: number, feePercent: number, mode: PaymentMode) {
  const platformFee = roundUp1000((totalPrice * feePercent) / 100);
  return {
    platformFee,
    driverNetIncome: totalPrice - platformFee,
    amountDue: mode === "FULL" ? totalPrice : mode === "PAY_DRIVER" ? 0 : platformFee,
  };
}
