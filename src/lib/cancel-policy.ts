import type { OrderStatus } from "@/db/schema";
import { priceBreakdown } from "./pricing";

type Who = "CUSTOMER" | "DRIVER" | "ADMIN" | "SYSTEM";

/**
 * Luật huỷ (một chỗ duy nhất, dùng cho trang đơn, admin, hợp đồng):
 * - Khách huỷ khi đơn đang có tài xế, còn dưới `freeCancelHours` tới giờ đón: HTX giữ khoản cọc
 *   (= phí HTX), phần khách trả vượt cọc được hoàn.
 * - Mọi trường hợp khác (khách huỷ sớm, HTX huỷ, hết giờ không có tài xế, tài xế bỏ chuyến rồi khách
 *   không chờ nữa): hoàn toàn bộ tiền khách đã chuyển.
 */
export function cancelSettlement(
  order: {
    status: OrderStatus;
    amountPaid: number;
    totalPrice: number;
    feePercent: number;
    pickupTime: Date;
  },
  by: Who,
  freeCancelHours: number,
  now: number,
) {
  const paid = order.amountPaid;
  const hoursLeft = (order.pickupTime.getTime() - now) / 3600_000;
  const hasDriver = order.status === "DRIVER_ASSIGNED" || order.status === "CONFIRMED";
  const late = by === "CUSTOMER" && hasDriver && hoursLeft < freeCancelHours;
  const deposit = priceBreakdown(order.totalPrice, order.feePercent, "DEPOSIT").amountDue;
  const forfeit = late ? Math.min(paid, deposit) : 0;
  return { late, refund: paid - forfeit, forfeit, hoursLeft };
}
