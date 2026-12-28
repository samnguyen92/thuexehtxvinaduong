import type { LeadKind, LeadSource, VehicleType } from "@/db/schema";
import { VEHICLE_LABELS, VEHICLE_TYPES, formatVnd } from "@/lib/labels";
import { listRoutePages, routePath } from "@/lib/routes";
import type { BookingRoute, BookingZone } from "@/lib/site";

type Booking = { zones: BookingZone[]; routes: BookingRoute[] };
export type LeadTrip = {
  kind: LeadKind;
  source: LeadSource;
  name: string;
  fromText: string;
  toText: string;
  fromZone: string | null;
  toZone: string | null;
  travelDate: string | null;
  passengers: number | null;
  vehicleType: VehicleType | null;
};

/** Xe lớn nhất HTX đang nhận khách. */
const MAX_SEATS = 7;

/** Hạng xe theo yêu cầu, hoặc suy ra từ số người. */
export function vehicleFor(seats: number | null, passengers: number | null): VehicleType | null {
  if ((passengers ?? 0) > MAX_SEATS) return null; // cần nhiều xe
  if (seats === 4 && (passengers ?? 0) <= 4) return "4_SEAT";
  if (seats === 7 || (passengers !== null && passengers > 4)) return "7_SEAT";
  return passengers !== null ? "4_SEAT" : null;
}

/** Giá một chiều theo bảng giá hiện tại. Rỗng khi tuyến không có trong bảng giá hoặc đoàn quá đông cho một xe. */
export function leadQuote(l: LeadTrip, booking: Booking) {
  if ((l.passengers ?? 0) > MAX_SEATS) return { prices: [], path: null };
  const page = listRoutePages(booking).find((p) => p.origin.code === l.fromZone && p.destination.code === l.toZone);
  if (!page) return { prices: [], path: null };
  return { prices: page.prices.filter((p) => !l.vehicleType || p.vehicleType === l.vehicleType), path: routePath(page) };
}

export const formatQuote = (prices: { vehicleType: VehicleType; price: number }[]) =>
  prices.map((p) => `${VEHICLE_LABELS[p.vehicleType]} ${formatVnd(p.price)}`).join(" · ");

export const formatDay = (day: string) => day.split("-").reverse().join("/");

export function tripLine(l: LeadTrip, zones: BookingZone[]) {
  const place = (text: string, code: string | null) => text || zones.find((z) => z.code === code)?.name || "";
  const from = place(l.fromText, l.fromZone);
  const to = place(l.toText, l.toZone);
  return [
    from && to ? `${from} → ${to}` : to ? `Đến ${to}` : from ? `Từ ${from}` : "",
    l.travelDate && `ngày ${formatDay(l.travelDate)}`,
    l.passengers && `${l.passengers} người`,
    l.vehicleType && VEHICLE_LABELS[l.vehicleType].toLowerCase(),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Câu trả lời soạn sẵn. Ghép từ bảng giá, không để AI viết giá. */
export function draftReply(l: LeadTrip, booking: Booking, company: { shortName: string; hotline: string }) {
  const site = process.env.APP_URL ?? "";
  const phone = company.hotline ? ` Hotline: ${company.hotline}.` : "";
  if (l.kind === "BUSINESS") {
    const seats = VEHICLE_TYPES.map((v) => VEHICLE_LABELS[v].toLowerCase()).join(" và ");
    return `Chào ${l.name || "anh/chị"}, em bên ${company.shortName}. Bên em có ${seats} kèm tài xế, chuyên đi tỉnh từ TP.HCM và chiều ngược lại. Nếu đơn vị mình cần xe đưa đón khách hoặc nhân viên, em xin phép gửi bảng giá để anh/chị tham khảo: ${site}.${phone}`;
  }
  const { prices, path } = leadQuote(l, booking);
  const place = (text: string, code: string | null) => booking.zones.find((z) => z.code === code)?.name ?? text;
  const from = place(l.fromText, l.fromZone);
  const to = place(l.toText, l.toZone);
  const route = from && to ? ` từ ${from} đến ${to}` : to ? ` đi ${to}` : "";
  const day = l.travelDate ? ` ngày ${formatDay(l.travelDate)}` : "";
  const need = `${l.source === "CHAT" ? "Anh/chị vừa hỏi" : "Em thấy anh/chị đang cần"} xe${route}${day}.`;
  const price = prices.length ? ` Bên em có xe kèm tài xế, giá một chiều: ${prices.map((p) => `${VEHICLE_LABELS[p.vehicleType].toLowerCase()} ${formatVnd(p.price)}`).join(", ")}.` : (l.passengers ?? 0) > MAX_SEATS ? ` Đoàn mình ${l.passengers} người, bên em xếp được nhiều xe 4 và 7 chỗ kèm tài xế đi cùng nhau.` : " Bên em có xe 4 và 7 chỗ kèm tài xế.";
  const ask = ["giờ đón", "điểm đón", !l.travelDate && "ngày đi", !l.passengers && "số người", !from && "nơi đi", !to && "nơi đến"].filter(Boolean).join(", ");
  return `Chào anh/chị${l.name ? ` ${l.name}` : ""}, em bên ${company.shortName}. ${need}${price} Anh/chị cho em xin ${ask} để em ${prices.length ? "giữ xe" : "báo giá"} nhé.${path ? ` Đặt nhanh tại: ${site}${path}.` : ""}${phone}`;
}
