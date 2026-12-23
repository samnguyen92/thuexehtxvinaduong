import { VEHICLE_LABELS, formatVnd } from "./labels";
import { formatTripTime } from "./time";
import type { VehicleType } from "@/db/schema";

/** Tin đăng dán vào nhóm Zalo tài xế. Không chứa SĐT/tên khách. */
export function driverShareText(o: {
  code: string;
  origin: string;
  destination: string;
  pickupTime: Date;
  returnTime: Date | null;
  vehicleType: VehicleType;
  passengerCount: number;
  totalPrice: number;
  driverNetIncome: number;
  pickupAddress: string;
  note: string | null;
}) {
  return [
    `🚗 ĐƠN MỚI ${o.code}`,
    `${o.origin} → ${o.destination}`,
    `🕒 ${formatTripTime(o)}`,
    `🚙 ${VEHICLE_LABELS[o.vehicleType]} · ${o.passengerCount} khách`,
    `📍 Đón: ${o.pickupAddress}`,
    o.note ? `📝 ${o.note}` : null,
    `💰 Giá ${formatVnd(o.totalPrice)} · tài xế nhận ${formatVnd(o.driverNetIncome)}`,
    `👉 Nhận đơn: ${process.env.APP_URL ?? ""}/tai-xe/don/${o.code}`,
  ]
    .filter(Boolean)
    .join("\n");
}
