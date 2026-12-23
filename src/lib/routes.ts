import type { VehicleType } from "@/db/schema";
import { zoneName, type Locale } from "@/i18n/config";
import { zoneGuide } from "@/i18n/zone-guides";
import { VEHICLE_TYPES } from "@/lib/labels";
import type { BookingRoute, BookingZone } from "@/lib/site";

/** Mã vùng của TP.HCM: đầu mối của các tuyến. */
export const HUB_CODE = "HCM";

export type RoutePage = {
  /** Phần cuối địa chỉ trang, vd "hcm-di-vung-tau". Lấy từ mã vùng nên đổi tên vùng không làm hỏng link. */
  slug: string;
  origin: BookingZone;
  destination: BookingZone;
  prices: { vehicleType: VehicleType; price: number }[];
  /** Giá thấp nhất của tuyến. */
  from: number;
  distanceKm: number | null;
  durationMinutes: number | null;
};

const part = (code: string) => code.toLowerCase().replace(/_/g, "-");

/** Mỗi cặp điểm đi, điểm đến đang có giá là một trang tuyến, theo thứ tự vùng trong quản trị. */
export function listRoutePages({ zones, routes }: { zones: BookingZone[]; routes: BookingRoute[] }): RoutePage[] {
  return zones.flatMap((origin) =>
    zones.flatMap((destination) => {
      const rows = VEHICLE_TYPES.flatMap(
        (v) => routes.find((r) => r.originZoneId === origin.id && r.destinationZoneId === destination.id && r.vehicleType === v) ?? [],
      );
      if (origin.id === destination.id || !rows.length) return [];
      return {
        slug: `${part(origin.code)}-di-${part(destination.code)}`,
        origin,
        destination,
        prices: rows.map((r) => ({ vehicleType: r.vehicleType, price: r.basePrice })),
        from: Math.min(...rows.map((r) => r.basePrice)),
        distanceKm: rows.find((r) => r.distanceKm)?.distanceKm ?? null,
        durationMinutes: rows.find((r) => r.durationMinutes)?.durationMinutes ?? null,
      };
    }),
  );
}

export const routePath = (r: { slug: string }) => `/thue-xe/${r.slug}`;

/** Tên ngắn khách hay gõ khi tìm: "TP.HCM" thay cho "TP. Hồ Chí Minh". */
export const shortZone = (z: BookingZone, lang: Locale) => zoneGuide(z.code, lang)?.short ?? zoneName(z, lang);
