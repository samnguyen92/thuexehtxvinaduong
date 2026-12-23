import type { ChatStatus, EmptyTripStatus, LedgerKind, OrderStatus, PaymentMode, VehicleType } from "@/db/schema";

/** Hạng xe đang nhận khách. Limousine 9 chỗ vẫn còn trong CSDL (đơn cũ) nhưng không mở đặt mới. */
export const VEHICLE_TYPES: VehicleType[] = ["4_SEAT", "7_SEAT"];

export function isBookableVehicle(t: VehicleType) {
  return VEHICLE_TYPES.includes(t);
}

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  "4_SEAT": "Xe 4 chỗ",
  "7_SEAT": "Xe 7 chỗ",
  "9_LIMOUSINE": "Limousine 9 chỗ",
};

export const VEHICLE_SEATS: Record<VehicleType, number> = {
  "4_SEAT": 4,
  "7_SEAT": 7,
  "9_LIMOUSINE": 9,
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_DRIVER: "Chờ tài xế",
  DRIVER_ASSIGNED: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  IN_PROGRESS: "Đang chạy",
  COMPLETED: "Hoàn thành",
  CANCELLED: "Đã huỷ",
};

export const CHAT_STATUS_LABELS: Record<ChatStatus, string> = {
  bot: "AI đang trả lời",
  waiting: "Chờ nhân viên",
  human: "Nhân viên tiếp nhận",
  closed: "Đã đóng",
};

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  DEPOSIT: "Đặt cọc",
  FULL: "Thanh toán toàn bộ",
  PAY_DRIVER: "Trả tài xế, không cọc",
};

export const LEDGER_KIND_LABELS: Record<LedgerKind, string> = {
  PENALTY: "Phí huỷ chuyến",
  FEE: "Phí nền tảng",
  PAYOUT: "Tiền chuyến HTX giữ hộ",
  SETTLEMENT: "Thanh toán công nợ",
  ADJUST: "Điều chỉnh",
};

const vnd = new Intl.NumberFormat("vi-VN");
export const EMPTY_TRIP_STATUS_LABELS: Record<EmptyTripStatus, string> = {
  OPEN: "Đang nhận khách",
  BOOKED: "Đã có khách",
  CANCELLED: "Đã huỷ",
  EXPIRED: "Hết hạn",
};

export function formatVnd(n: number) {
  return `${vnd.format(n)}đ`;
}
