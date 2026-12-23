import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { VehicleType } from "@/db/schema";
import { bookEmptyTrip, listOpenEmptyTrips, tripPickup } from "@/lib/empty-trips";
import { zoneGuide } from "@/i18n/zone-guides";
import { ORDER_STATUS_LABELS, VEHICLE_LABELS, VEHICLE_SEATS, VEHICLE_TYPES, formatVnd } from "@/lib/labels";
import { createOrder } from "@/lib/orders";
import { normalizePhone } from "@/lib/phone";
import { maxDiscountOf, minOfferPrice, returnLegPrice, returnOfferOf } from "@/lib/pricing";
import { getSetting, patchSetting, type AiSettings } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { formatDateTime, formatTripTime, parseVnLocal, toVnLocal } from "@/lib/time";
import { documentContext, searchDocuments } from "./documents";
import { faqPrompt } from "./faqs";
import { chatTurn, type AiMessage, type ToolSpec } from "./openrouter";
import { plain } from "./text";

/** Giữ tối đa bấy nhiêu tin gần nhất làm ngữ cảnh (đủ cho một lần đặt xe). */
const MAX_HISTORY = 30;
/** Số vòng gọi công cụ tối đa cho một tin nhắn của khách. */
const MAX_STEPS = 6;
/** Zalo giới hạn độ dài tin tư vấn. */
const MAX_REPLY = 1900;

const appUrl = () => process.env.APP_URL ?? "";

const TOOLS: ToolSpec[] = [
  {
    type: "function",
    function: {
      name: "quote_price",
      description: "Xem giá một chiều và giá khứ hồi (nếu có) theo tuyến cho từng hạng xe, và giá thấp nhất khách được trả.",
      parameters: {
        type: "object",
        properties: {
          origin: { type: "string", description: "Mã hoặc tên vùng đi" },
          destination: { type: "string", description: "Mã hoặc tên vùng đến" },
        },
        required: ["origin", "destination"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_empty_trips",
      description: "Tìm chuyến có sẵn: tài xế HTX đã đăng tuyến, giờ chạy và giá đề xuất; khách đặt là giữ chỗ ngay.",
      parameters: {
        type: "object",
        properties: {
          origin: { type: "string", description: "Mã hoặc tên vùng đi (không bắt buộc)" },
          destination: { type: "string", description: "Mã hoặc tên vùng đến (không bắt buộc)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_booking",
      description:
        "Tạo đơn đặt xe thường (chờ tài xế nhận). CHỈ gọi sau khi đã đọc lại đầy đủ thông tin và khách xác nhận đồng ý.",
      parameters: {
        type: "object",
        properties: {
          origin: { type: "string" },
          destination: { type: "string" },
          vehicle_type: { type: "string", enum: VEHICLE_TYPES },
          pickup_time: { type: "string", description: "Giờ đón theo giờ Việt Nam, dạng YYYY-MM-DD HH:mm" },
          return_time: { type: "string", description: "Chỉ khi khách đặt khứ hồi: giờ đón chiều về, giờ Việt Nam, dạng YYYY-MM-DD HH:mm. Một chiều thì bỏ trống" },
          offered_price: { type: "integer", description: "Giá khách chốt (đồng; khứ hồi thì là giá khứ hồi cả hai chiều), lấy từ quote_price: không thấp hơn giá thấp nhất, hoặc đúng giá cố định" },
          full_name: { type: "string" },
          phone: { type: "string" },
          pickup_address: { type: "string", description: "Bỏ trống nếu khách không có địa chỉ cụ thể: dùng địa chỉ mặc định của vùng" },
          dropoff_address: { type: "string", description: "Bỏ trống nếu khách không có địa chỉ cụ thể: dùng địa chỉ mặc định của vùng" },
          passenger_count: { type: "integer" },
          note: { type: "string" },
        },
        required: ["origin", "destination", "vehicle_type", "pickup_time", "offered_price", "full_name", "phone", "passenger_count"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "book_empty_trip",
      description: "Giữ chỗ một chuyến có sẵn (giờ và giá tài xế đã đăng). CHỈ gọi sau khi khách xác nhận đồng ý.",
      parameters: {
        type: "object",
        properties: {
          trip_id: { type: "string", description: "id chuyến từ find_empty_trips" },
          full_name: { type: "string" },
          phone: { type: "string" },
          pickup_address: { type: "string", description: "Bỏ trống nếu khách không có địa chỉ cụ thể" },
          dropoff_address: { type: "string", description: "Bỏ trống nếu khách không có địa chỉ cụ thể" },
          passenger_count: { type: "integer" },
          note: { type: "string" },
        },
        required: ["trip_id", "full_name", "phone", "passenger_count"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "my_orders",
      description: "Xem các đơn khách đã đặt trong cuộc chat này (trạng thái, link theo dõi).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "call_staff",
      description: "Báo nhân viên HTX vào hỗ trợ khi khách cần (khiếu nại, đổi/huỷ đơn đã thanh toán, yêu cầu đặc biệt, hỏi ngoài phạm vi).",
      parameters: {
        type: "object",
        properties: { reason: { type: "string", description: "Tóm tắt khách cần gì" } },
        required: ["reason"],
      },
    },
  },
];

type Ctx = {
  /** null: khách chat trên website. */
  zaloUserId: string | null;
  web: { lang: "vi" | "en"; ipHash: string | null; orderIds: string[] } | null;
  /** Lý do cần nhân viên (chỉ chat website; Zalo thì báo admin ngay). */
  handoff: string | null;
  displayName: string | null;
  dryRun: boolean;
  zones: { id: string; name: string; code: string; defaultAddress: string | null }[];
  createdOrderId: string | null;
};

/** Link trang khách, đúng ngôn ngữ khách đang dùng. */
const siteUrl = (ctx: Ctx, path = "") => `${appUrl()}${ctx.web?.lang === "en" ? "/en" : ""}${path}`;

/** Nguồn đơn và cách liên hệ lại khách, tuỳ kênh. */
const orderOrigin = (ctx: Ctx) =>
  ctx.web
    ? ({ source: "WEB", ipHash: ctx.web.ipHash, zaloUserId: null, locale: ctx.web.lang } as const)
    : ({ source: "ZALO", ipHash: null, zaloUserId: ctx.zaloUserId } as const);

/** Địa chỉ khách nói; không có thì dùng địa chỉ mặc định của vùng. */
function addressOr(value: unknown, zone: { name: string; defaultAddress: string | null } | undefined) {
  const v = String(value ?? "").trim().slice(0, 300);
  return v.length >= 5 ? v : (zone?.defaultAddress ?? `Trung tâm ${zone?.name ?? ""}`.trim());
}

function zoneOf(ctx: Ctx, q: unknown) {
  const s = plain(String(q ?? ""));
  if (!s) return null;
  return (
    ctx.zones.find((z) => plain(z.code) === s || plain(z.name) === s) ??
    ctx.zones.find((z) => plain(z.name).includes(s) || s.includes(plain(z.name))) ??
    null
  );
}

const vnTime = (v: unknown) => parseVnLocal(String(v ?? "").trim().replace(" ", "T"));

async function runTool(ctx: Ctx, name: string, args: Record<string, unknown>): Promise<string> {
  const rules = await getSetting("booking_rules");
  const maxDiscount = maxDiscountOf(rules);
  switch (name) {
    case "quote_price": {
      const o = zoneOf(ctx, args.origin);
      const d = zoneOf(ctx, args.destination);
      if (!o || !d) return `Không tìm thấy vùng. Các vùng đang phục vụ: ${ctx.zones.map((z) => z.name).join(", ")}.`;
      const { routes } = await getBookingData();
      const rows = routes
        .filter((r) => r.originZoneId === o.id && r.destinationZoneId === d.id)
        .sort((a, b) => VEHICLE_TYPES.indexOf(a.vehicleType) - VEHICLE_TYPES.indexOf(b.vehicleType));
      const returnOffer = returnOfferOf(rules);
      const roundTripQuote = (r: (typeof rows)[number]) => {
        const back = routes.find((x) => x.originZoneId === d.id && x.destinationZoneId === o.id && x.vehicleType === r.vehicleType);
        if (!returnOffer || !back) return "";
        const total = r.basePrice + returnLegPrice(back.basePrice, returnOffer.discountPercent);
        return `; khứ hồi ${formatVnd(total)} cả hai chiều${returnOffer.discountPercent > 0 ? ` (chiều về đã giảm ${returnOffer.discountPercent}%)` : ""}${maxDiscount > 0 ? `, thấp nhất ${formatVnd(minOfferPrice(total, maxDiscount))}` : ""}`;
      };
      if (!rows.length) return `Tuyến ${o.name} → ${d.name} hiện chưa nhận đặt online. Khách có thể gọi hotline.`;
      return [
        `Tuyến ${o.name} → ${d.name}${rows[0].distanceKm ? `, khoảng ${rows[0].distanceKm} km` : ""}:`,
        ...rows.map(
          (r) =>
            `- ${r.vehicleType} (${VEHICLE_LABELS[r.vehicleType]}, tối đa ${VEHICLE_SEATS[r.vehicleType]} khách): ${maxDiscount > 0 ? `giá tham khảo ${formatVnd(r.basePrice)}, khách trả thấp nhất ${formatVnd(minOfferPrice(r.basePrice, maxDiscount))}` : `giá trọn gói cố định ${formatVnd(r.basePrice)}`}${roundTripQuote(r)}`,
        ),
        ...[zoneGuide(d.code, "vi")?.fare ?? zoneGuide(o.code, "vi")?.fare ?? []].flat(),
        ...(returnOffer ? [`Khứ hồi: cùng xe và tài xế, giờ về cách giờ đi tối đa ${returnOffer.maxDays} ngày.`] : []),
        maxDiscount > 0 ? `Giá thấp hơn giá tham khảo thì có thể lâu mới có tài xế nhận.` : `Không nhận trả giá: đặt đúng giá trên.`,
      ].join("\n");
    }
    case "find_empty_trips": {
      const o = args.origin ? zoneOf(ctx, args.origin) : null;
      const d = args.destination ? zoneOf(ctx, args.destination) : null;
      const trips = await listOpenEmptyTrips({ originZoneId: o?.id, destinationZoneId: d?.id, limit: 8 });
      if (!trips.length) return "Hiện không có chuyến có sẵn phù hợp.";
      return trips
        .map(
          (t) =>
            `- trip_id ${t.id}: ${t.originZone.name} → ${t.destinationZone.name}, đón ${tripPickup(t, rules.minLeadHours) ? formatDateTime(tripPickup(t, rules.minLeadHours)!) : "(hết giờ đặt)"}, ${VEHICLE_LABELS[t.vehicle.vehicleType]}, giá đề xuất ${formatVnd(t.price)}${t.note ? `, tài xế ghi chú: ${t.note}` : ""}`,
        )
        .join("\n");
    }
    case "create_booking": {
      const o = zoneOf(ctx, args.origin);
      const d = zoneOf(ctx, args.destination);
      const time = vnTime(args.pickup_time);
      const phone = normalizePhone(String(args.phone ?? ""));
      const vehicleType = String(args.vehicle_type) as VehicleType;
      if (!o || !d) return "Lỗi: không tìm thấy vùng đi/đến.";
      if (!time) return "Lỗi: giờ đón không hợp lệ, cần dạng YYYY-MM-DD HH:mm.";
      const returnTime = args.return_time ? vnTime(args.return_time) : null;
      if (args.return_time && !returnTime) return "Lỗi: giờ về không hợp lệ, cần dạng YYYY-MM-DD HH:mm.";
      if (!phone) return "Lỗi: số điện thoại không hợp lệ, hỏi lại khách.";
      if (!VEHICLE_TYPES.includes(vehicleType)) return "Lỗi: hạng xe không hợp lệ.";
      if (ctx.dryRun) return `(Chạy thử, không tạo đơn thật) Sẽ tạo đơn ${o.name} → ${d.name}, ${formatTripTime({ pickupTime: time, returnTime })}, ${formatVnd(Number(args.offered_price))}.`;
      const res = await createOrder({
        originZoneId: o.id,
        destinationZoneId: d.id,
        vehicleType,
        pickupTime: time,
        returnTime,
        offeredPrice: Math.round(Number(args.offered_price)),
        fullName: String(args.full_name ?? "").trim().slice(0, 100),
        phone,
        pickupAddress: addressOr(args.pickup_address, o),
        dropoffAddress: addressOr(args.dropoff_address, d),
        passengerCount: Math.max(1, Math.round(Number(args.passenger_count) || 1)),
        note: args.note ? String(args.note).slice(0, 500) : null,
        ...orderOrigin(ctx),
      });
      if (!res.ok) return `Không tạo được đơn: ${res.error}`;
      ctx.createdOrderId = res.orderId;
      return `Đã tạo đơn ${res.code}. Link theo dõi: ${siteUrl(ctx, `/don/${res.code}?t=${res.token}`)} . Đơn đang chờ tài xế nhận; có tài xế, ${ctx.web ? "trang theo dõi tự cập nhật (dặn khách mở và lưu link, có thể bật báo qua Zalo ở đó)" : "khách sẽ được nhắn qua Zalo này"}${rules.depositRequired ? ` để chọn cọc ${rules.feePercent}% hoặc thanh toán toàn bộ trong ${rules.paymentTimeoutMinutes} phút` : " và chuyến chốt luôn, không cần cọc, khách trả tài xế khi xong chuyến"}.`;
    }
    case "book_empty_trip": {
      const phone = normalizePhone(String(args.phone ?? ""));
      const tripId = String(args.trip_id ?? "");
      if (!/^[0-9a-f-]{36}$/.test(tripId)) return "Lỗi: trip_id không hợp lệ, gọi find_empty_trips trước.";
      const trip = await db.query.emptyTrips.findFirst({ where: eq(schema.emptyTrips.id, tripId) });
      if (!trip) return "Lỗi: không tìm thấy chuyến, gọi find_empty_trips lại.";
      const time = tripPickup(trip, rules.minLeadHours);
      if (!time) return "Chuyến này đã hết giờ đặt.";
      if (!phone) return "Lỗi: số điện thoại không hợp lệ, hỏi lại khách.";
      if (ctx.dryRun) return `(Chạy thử, không giữ chỗ thật) Sẽ giữ chỗ chuyến ${tripId}, đón ${formatDateTime(time)}.`;
      const res = await bookEmptyTrip({
        tripId,
        pickupTime: time,
        fullName: String(args.full_name ?? "").trim().slice(0, 100),
        phone,
        pickupAddress: addressOr(args.pickup_address, ctx.zones.find((z) => z.id === trip.originZoneId)),
        dropoffAddress: addressOr(args.dropoff_address, ctx.zones.find((z) => z.id === trip.destinationZoneId)),
        passengerCount: Math.max(1, Math.round(Number(args.passenger_count) || 1)),
        note: args.note ? String(args.note).slice(0, 500) : null,
        ...orderOrigin(ctx),
      });
      if (!res.ok) return `Không giữ chỗ được: ${res.error}`;
      ctx.createdOrderId = res.orderId;
      if (!rules.depositRequired) return `Đã chốt chuyến, mã đơn ${res.code}. Không cần cọc, khách trả tài xế khi xong chuyến. Xem đơn, tài xế và hợp đồng tại: ${siteUrl(ctx, `/don/${res.code}?t=${res.token}`)}`;
      return `Đã giữ chỗ, mã đơn ${res.code}. Khách cần chọn cọc hoặc thanh toán toàn bộ và chuyển khoản trong ${rules.paymentTimeoutMinutes} phút tại: ${siteUrl(ctx, `/don/${res.code}?t=${res.token}`)}`;
    }
    case "search_documents":
      return searchDocuments(String(args.query ?? ""));
    case "my_orders": {
      if (ctx.web && !ctx.web.orderIds.length) return `Chưa có đơn nào đặt trong cuộc chat này. Khách tra đơn khác bằng mã đơn và SĐT tại ${siteUrl(ctx, "/tra-cuu")}`;
      const orders = await db.query.orders.findMany({
        where: ctx.web ? inArray(schema.orders.id, ctx.web.orderIds) : eq(schema.orders.zaloUserId, ctx.zaloUserId!),
        orderBy: [desc(schema.orders.createdAt)],
        limit: 5,
        with: { originZone: true, destinationZone: true },
      });
      if (!orders.length) return "Khách chưa có đơn nào trong cuộc chat này.";
      return orders
        .map(
          (o) =>
            `- ${o.code}: ${o.originZone.name} → ${o.destinationZone.name}, ${formatTripTime(o)}, ${ORDER_STATUS_LABELS[o.status]}, giá ${formatVnd(o.totalPrice)}, link ${siteUrl(ctx, `/don/${o.code}?t=${o.trackingToken}`)}`,
        )
        .join("\n");
    }
    case "call_staff": {
      if (ctx.dryRun) return "(Chạy thử) Sẽ báo nhân viên.";
      if (ctx.web) {
        ctx.handoff = String(args.reason ?? "").slice(0, 300) || "Khách cần nhân viên hỗ trợ";
        return "Đã báo nhân viên. Nói khách nhân viên HTX sẽ trả lời ngay trong khung chat này trong giờ làm việc.";
      }
      const { deliver } = await import("@/lib/zalo/notify");
      const admins = await db.query.users.findMany({
        where: and(eq(schema.users.active, true), sql`${schema.users.zaloUserId} is not null`),
        columns: { id: true, zaloUserId: true },
      });
      for (const a of admins) {
        await deliver(
          { type: "ADMIN", id: a.id, zaloUserId: a.zaloUserId! },
          "reply",
          `Khách Zalo ${ctx.displayName ?? ""} cần nhân viên hỗ trợ: ${String(args.reason ?? "").slice(0, 300)}\nVào trang quản lý Zalo OA để nhắn lại khách.`,
        );
      }
      return "Đã báo nhân viên. Nói khách nhân viên HTX sẽ nhắn lại sớm trong giờ làm việc.";
    }
    default:
      return `Lỗi: không có công cụ ${name}`;
  }
}

async function systemPrompt(ctx: Ctx, documents: string) {
  const [company, rules, faq] = await Promise.all([getSetting("company"), getSetting("booking_rules"), faqPrompt()]);
  const returnOffer = returnOfferOf(rules);
  const now = new Date();
  return `Bạn là trợ lý đặt xe ${ctx.web ? "trên website" : "qua Zalo"} của ${company.name} (${company.shortName}), dịch vụ thuê xe đường dài trọn chuyến (bao cả xe${returnOffer ? ", một chiều hoặc khứ hồi" : ", một chiều"}) có hợp đồng vận chuyển.
Bây giờ là ${formatDateTime(now)} (giờ Việt Nam, ${toVnLocal(now).slice(0, 10)}).
${ctx.displayName ? `Khách trên Zalo tên: ${ctx.displayName}.` : ""}

Vùng đang phục vụ (mã: tên): ${ctx.zones.map((z) => `${z.code}: ${z.name}`).join("; ")}.
Hạng xe: 4_SEAT (Xe 4 chỗ), 7_SEAT (Xe 7 chỗ). HTX không nhận xe lớn hơn 7 chỗ.

Cách đặt xe:
- Đặt xe thường: ${maxDiscountOf(rules) > 0 ? `khách đề xuất giá (thấp hơn giá tham khảo tối đa ${formatVnd(maxDiscountOf(rules))}), tài xế HTX đồng ý thì nhận.` : "giá cố định theo bảng giá, không nhận trả giá; tài xế HTX rảnh thì nhận."} ${rules.depositRequired ? `Có tài xế nhận, khách cọc ${rules.feePercent}% hoặc trả toàn bộ qua VietQR trong ${rules.paymentTimeoutMinutes} phút; phần còn lại trả tài xế khi đi.` : "Có tài xế nhận là chuyến chốt. Không cần đặt cọc, khách trả tài xế khi xong chuyến."} Đặt trước giờ đón ít nhất ${rules.minLeadHours} giờ.
- Khứ hồi: ${returnOffer ? `một đơn cho cả hai chiều, cùng xe và tài xế${returnOffer.discountPercent > 0 ? `, chiều về giảm ${returnOffer.discountPercent}%` : ""}, giờ về cách giờ đi tối đa ${returnOffer.maxDays} ngày. Khách nói đi rồi về thì hỏi giờ về và báo giá khứ hồi. Chuyến có sẵn chỉ đi một chiều.` : "không nhận đặt qua chat hay website vì cần sắp xe chờ. Khách muốn đi khứ hồi, giữ xe chờ hoặc thuê nhiều ngày: không tự báo giá, không tự tách thành hai đơn, hỏi ngày đi, ngày về rồi gọi call_staff để HTX báo giá riêng."}
- Chuyến có sẵn: tài xế HTX đã đăng tuyến, giờ chạy và giá đề xuất; khách đặt là giữ chỗ ngay, không phải chờ tài xế nhận. Nên tìm (find_empty_trips) khi khách hỏi tuyến và giờ gần với chuyến có sẵn. Không gọi là "xe rỗng".
- Huỷ: ${rules.depositRequired ? `còn từ ${rules.freeCancelHours} giờ trước giờ đón được hoàn toàn bộ; huỷ muộn hơn khi đã có tài xế thì HTX giữ tiền cọc.` : "khách huỷ trên trang theo dõi đơn, không mất phí; nên huỷ sớm để tài xế nhận chuyến khác."} Chi tiết: ${siteUrl(ctx, "/chinh-sach")}
- Khách tự đặt ${ctx.web ? "bằng biểu mẫu trên trang chủ" : "trên web"} cũng được: ${siteUrl(ctx)}
- Đơn đang chờ tài xế chỉ dành cho tài xế HTX đã đăng nhập tại ${appUrl()}/tai-xe . Không tiết lộ đơn của người khác. Người muốn chạy xe cho HTX: hướng dẫn liên hệ HTX để được cấp tài khoản.
${faq}${documents}
Quy tắc:
- ${
    ctx.web
      ? `Trả lời bằng ngôn ngữ khách đang viết (tiếng Việt hoặc tiếng Anh); chưa rõ thì dùng ${ctx.web.lang === "en" ? "tiếng Anh" : "tiếng Việt"}. Ngắn gọn, thân thiện, văn bản thường (không dùng markdown **, #, bảng).`
      : "Trả lời tiếng Việt, ngắn gọn, thân thiện, văn bản thường (Zalo không hiển thị markdown, không dùng **, #, bảng)."
  }
- Không tự bịa giá hay chuyến: luôn dùng quote_price / find_empty_trips.
- Cần đủ: tuyến (vùng đi, vùng đến), ngày giờ đón, hạng xe, số khách, địa chỉ đón, địa chỉ trả (khách không muốn nói thì để trống, app dùng địa chỉ mặc định của vùng và tài xế gọi hẹn), họ tên, số điện thoại, giá. Hỏi từng ít một, đừng hỏi dồn quá 2 thứ mỗi lần.
- Trước khi gọi create_booking hoặc book_empty_trip: đọc lại toàn bộ thông tin và hỏi khách "Xác nhận đặt?". Chỉ gọi khi khách đồng ý rõ ràng.
- Sau khi tạo đơn: gửi mã đơn và link theo dõi, nói bước tiếp theo.
- Không hứa điều HTX chưa có (giảm giá thêm, ghép khách, xuất hoá đơn ngay). Câu hỏi ngoài đặt xe, khiếu nại, đổi/huỷ đơn đã thanh toán: gọi call_staff${company.hotline ? ` và đưa hotline ${company.hotline}` : ""}.`;
}

/** Hội thoại đang lưu (bỏ phần đầu bị cắt dở: không bắt đầu bằng tin công cụ). */
function trimHistory(messages: AiMessage[]) {
  let out = messages.slice(-MAX_HISTORY);
  while (out.length && (out[0].role === "tool" || (out[0].role === "assistant" && out[0].tool_calls))) out = out.slice(1);
  return out;
}

/** Gọi model và công cụ tới khi có câu trả lời. Thêm các lượt mới vào `convo`. */
async function runLoop(ai: AiSettings, ctx: Ctx, convo: AiMessage[]) {
  let tokensIn = 0;
  let tokensOut = 0;
  let cost = 0;
  let reply = "";
  const docs = await documentContext();
  const system: AiMessage = { role: "system", content: await systemPrompt(ctx, docs.prompt) };
  const tools = [...TOOLS, ...docs.tools];
  for (let step = 0; step < MAX_STEPS; step++) {
    const turn = await chatTurn(ai.apiKey, { model: ai.model, messages: [system, ...convo], tools });
    tokensIn += turn.tokensIn;
    tokensOut += turn.tokensOut;
    cost += turn.costUsd;
    convo.push({ role: "assistant", content: turn.message.content, ...(turn.message.tool_calls ? { tool_calls: turn.message.tool_calls } : {}) });
    if (!turn.message.tool_calls) {
      reply = (turn.message.content ?? "").trim();
      break;
    }
    for (const call of turn.message.tool_calls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {
        /* model gửi JSON hỏng: để công cụ báo lỗi thiếu dữ liệu */
      }
      let result: string;
      try {
        result = await runTool(ctx, call.function.name, args);
      } catch (e) {
        result = `Lỗi hệ thống: ${e instanceof Error ? e.message : "không rõ"}`;
      }
      convo.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }
  if (!reply) reply = "Xin lỗi, mình chưa xử lý được yêu cầu này. Bạn nhắn lại giúp mình nhé, hoặc đặt xe tại " + siteUrl(ctx);
  reply = reply.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "").slice(0, MAX_REPLY);
  return { reply, tokensIn, tokensOut, cost };
}

const loadZones = () =>
  db.query.zones.findMany({ where: eq(schema.zones.active, true), columns: { id: true, name: true, code: true, defaultAddress: true } });

export type AgentResult = { reply: string; orderId: string | null };

/**
 * Trả lời một tin nhắn của khách. Hội thoại lưu theo Zalo user; hai tin đến gần nhau được xử lý lần lượt.
 * dryRun: chat thử trong trang admin, không tạo đơn thật.
 */
export async function runBookingAgent(zaloUserId: string, userText: string, opts: { displayName?: string | null; dryRun?: boolean } = {}): Promise<AgentResult> {
  const ai = await getSetting("ai");
  if (!ai.apiKey) throw new Error("Chưa nhập API key OpenRouter");
  const zones = await loadZones();
  const ctx: Ctx = { zaloUserId, web: null, handoff: null, displayName: opts.displayName ?? null, dryRun: Boolean(opts.dryRun), zones, createdOrderId: null };

  return db.transaction(async (tx) => {
    // Khoá theo người dùng: khách gửi liên tiếp 2 tin thì tin sau chờ tin trước trả lời xong.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ai:${zaloUserId}`}))`);
    const session = await tx.query.aiSessions.findFirst({ where: eq(schema.aiSessions.zaloUserId, zaloUserId) });
    const stale = !session || Date.now() - session.updatedAt.getTime() > ai.resetHours * 3600_000;
    const history = stale ? [] : trimHistory(session.messages as AiMessage[]);
    const convo: AiMessage[] = [...history, { role: "user", content: userText.slice(0, 2000) }];

    const { reply, tokensIn, tokensOut, cost } = await runLoop(ai, ctx, convo);

    // Hội thoại cũ bị bỏ khi quá lâu, nhưng token và chi phí cộng dồn mãi để admin theo dõi.
    const values = {
      messages: trimHistory(convo),
      lastOrderId: ctx.createdOrderId ?? (stale ? null : (session?.lastOrderId ?? null)),
      inputTokens: (session?.inputTokens ?? 0) + tokensIn,
      outputTokens: (session?.outputTokens ?? 0) + tokensOut,
      costUsd: String(Number(session?.costUsd ?? 0) + cost),
      updatedAt: new Date(),
    };
    await tx
      .insert(schema.aiSessions)
      .values({ zaloUserId, ...values })
      .onConflictDoUpdate({ target: schema.aiSessions.zaloUserId, set: values });
    return { reply, orderId: ctx.createdOrderId };
  });
}

/**
 * Trả lời khách ở khung chat website. Nơi gọi (lib/chat.ts) đảm bảo mỗi hội thoại chỉ chạy một lượt một lúc,
 * nên không giữ kết nối CSDL trong lúc chờ model như bản Zalo (pool chỉ có vài kết nối).
 * pending: các tin AI chưa thấy, gồm tin mới của khách và tin nhân viên đã nhắn lúc tiếp nhận.
 */
export async function runWebAgent(
  conversationId: string,
  pending: { role: "user" | "staff"; content: string }[],
  web: { lang: "vi" | "en"; ipHash: string | null; orderIds: string[] },
): Promise<AgentResult & { handoff: string | null }> {
  const ai = await getSetting("ai");
  if (!ai.apiKey) throw new Error("Chưa nhập API key OpenRouter");
  const key = `WEB:${conversationId}`;
  const [zones, session] = await Promise.all([
    loadZones(),
    db.query.aiSessions.findFirst({ where: eq(schema.aiSessions.zaloUserId, key) }),
  ]);
  const ctx: Ctx = { zaloUserId: null, web, handoff: null, displayName: null, dryRun: false, zones, createdOrderId: null };
  const stale = !session || Date.now() - session.updatedAt.getTime() > ai.resetHours * 3600_000;
  const convo: AiMessage[] = [
    ...(stale ? [] : trimHistory(session.messages as AiMessage[])),
    ...pending.map(
      (m): AiMessage => (m.role === "user" ? { role: "user", content: m.content } : { role: "assistant", content: `(Nhân viên HTX trả lời) ${m.content}` }),
    ),
  ];
  let res: Awaited<ReturnType<typeof runLoop>>;
  try {
    res = await runLoop(ai, ctx, convo);
  } catch (e) {
    // Model lỗi sau khi đã tạo đơn: vẫn phải đưa khách link đơn.
    if (!ctx.createdOrderId) throw e;
    await recordAiError(e);
    const o = await db.query.orders.findFirst({ where: eq(schema.orders.id, ctx.createdOrderId), columns: { code: true, trackingToken: true } });
    const link = siteUrl(ctx, `/don/${o?.code}?t=${o?.trackingToken}`);
    res = {
      reply: web.lang === "en" ? `Your booking ${o?.code} has been created. Follow it here: ${link}` : `Đã tạo đơn ${o?.code}. Bạn theo dõi đơn tại: ${link}`,
      tokensIn: 0,
      tokensOut: 0,
      cost: 0,
    };
    convo.push({ role: "assistant", content: res.reply });
  }
  const values = {
    messages: trimHistory(convo),
    lastOrderId: ctx.createdOrderId ?? session?.lastOrderId ?? null,
    inputTokens: (session?.inputTokens ?? 0) + res.tokensIn,
    outputTokens: (session?.outputTokens ?? 0) + res.tokensOut,
    costUsd: String(Number(session?.costUsd ?? 0) + res.cost),
    updatedAt: new Date(),
  };
  await db
    .insert(schema.aiSessions)
    .values({ zaloUserId: key, ...values })
    .onConflictDoUpdate({ target: schema.aiSessions.zaloUserId, set: values });
  return { reply: res.reply, orderId: ctx.createdOrderId, handoff: ctx.handoff };
}

/** Ghi lỗi gần nhất để admin thấy ở trang AI đặt xe. */
export async function recordAiError(e: unknown) {
  await patchSetting("ai", { lastError: e instanceof Error ? e.message.slice(0, 300) : "Lỗi không xác định", lastErrorAt: Date.now() });
}
