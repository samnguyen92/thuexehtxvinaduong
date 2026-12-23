import type { VehicleType } from "@/db/schema";

/** Trang theo loại xe: khách hay tìm "thuê xe 7 chỗ có tài xế". Mỗi địa chỉ có một thư mục riêng trong app/[lang]. */
export const VEHICLE_PAGES = [
  { vehicleType: "4_SEAT", seats: "4", path: "/thue-xe-4-cho" },
  { vehicleType: "7_SEAT", seats: "7", path: "/thue-xe-7-cho" },
] as const satisfies readonly { vehicleType: VehicleType; seats: string; path: string }[];

export type VehiclePageInfo = (typeof VEHICLE_PAGES)[number];
