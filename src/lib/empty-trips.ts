import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { VEHICLE_SEATS, isBookableVehicle } from "./labels";
import { findClash, logEvent, nextOrderCode, type Result } from "./orders";
import { defaultPaymentMode, priceBreakdown } from "./pricing";
import { getSetting } from "./settings";
import { formatDateTime } from "./time";
import { notifyEmptyTripBooked } from "./zalo/notify";

/** Khung giờ đón dài nhất tài xế được khai cho một chuyến. */
const MAX_WINDOW_HOURS = 12;
/** Mỗi tài xế đăng tối đa bấy nhiêu chuyến đang mở. */
const MAX_OPEN_PER_DRIVER = 5;
const MAX_DAYS_AHEAD = 30;

/** Giá thấp nhất cho chuyến xe rỗng: % giá bảng giá, làm tròn lên 10.000đ. */
export function emptyTripMinPrice(basePrice: number, minPercent: number) {
  return Math.ceil((basePrice * minPercent) / 100 / 10_000) * 10_000;
}

export type EmptyTripInput = {
  vehicleId: string;
  originZoneId: string;
  destinationZoneId: string;
  departFrom: Date;
  departTo: Date;
  price: number;
  note: string | null;
};

/** Tài xế đăng chuyến xe rỗng (hoặc admin đăng thay). */
export async function postEmptyTrip(driverId: string, input: EmptyTripInput): Promise<Result<{ id: string }>> {
  if (input.originZoneId === input.destinationZoneId) return { ok: false, error: "Điểm đi và điểm đến phải khác nhau" };
  const [driver, vehicle, rules] = await Promise.all([
    db.query.drivers.findFirst({ where: eq(schema.drivers.id, driverId) }),
    db.query.vehicles.findFirst({ where: eq(schema.vehicles.id, input.vehicleId) }),
    getSetting("booking_rules"),
  ]);
  if (!driver || driver.status !== "ACTIVE") return { ok: false, error: "Tài xế đang bị khoá" };
  if (!vehicle || vehicle.status !== "ACTIVE") return { ok: false, error: "Xe không còn hoạt động" };
  if (!isBookableVehicle(vehicle.vehicleType)) return { ok: false, error: "Hạng xe này hiện chưa nhận khách" };

  const route = await db.query.routePrices.findFirst({
    where: and(
      eq(schema.routePrices.originZoneId, input.originZoneId),
      eq(schema.routePrices.destinationZoneId, input.destinationZoneId),
      eq(schema.routePrices.vehicleType, vehicle.vehicleType),
      eq(schema.routePrices.active, true),
    ),
  });
  if (!route) return { ok: false, error: "Tuyến này chưa có trong bảng giá cho hạng xe của bạn" };

  const min = emptyTripMinPrice(route.basePrice, rules.emptyTripMinPercent);
  if (input.price < min) return { ok: false, error: `Giá thấp nhất cho tuyến này là ${min.toLocaleString("vi-VN")}đ` };
  if (input.price > route.basePrice) {
    return { ok: false, error: `Giá đề xuất không cao hơn giá bảng giá (${route.basePrice.toLocaleString("vi-VN")}đ)` };
  }

  const now = Date.now();
  const from = input.departFrom.getTime();
  const to = input.departTo.getTime();
  if (from < now + rules.minLeadHours * 3600_000) {
    return { ok: false, error: `Giờ đón sớm nhất phải sau bây giờ ít nhất ${rules.minLeadHours} giờ` };
  }
  if (from > now + MAX_DAYS_AHEAD * 86400_000) return { ok: false, error: `Chỉ đăng trước tối đa ${MAX_DAYS_AHEAD} ngày` };
  if (to < from) return { ok: false, error: "Giờ đón muộn nhất phải sau giờ đón sớm nhất" };
  if (to - from > MAX_WINDOW_HOURS * 3600_000) return { ok: false, error: `Khung giờ đón tối đa ${MAX_WINDOW_HOURS} tiếng` };

  const [open] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.emptyTrips)
    .where(and(eq(schema.emptyTrips.driverId, driverId), eq(schema.emptyTrips.status, "OPEN")));
  if ((open?.n ?? 0) >= MAX_OPEN_PER_DRIVER) {
    return { ok: false, error: `Bạn đang có ${MAX_OPEN_PER_DRIVER} chuyến đang mở, huỷ bớt trước khi đăng thêm` };
  }
  const clash = await findClash(driverId, input.vehicleId, new Date((from + to) / 2));
  if (clash) return { ok: false, error: `Tài xế hoặc xe đã có chuyến ${clash.code} gần giờ này` };

  const [row] = await db
    .insert(schema.emptyTrips)
    .values({ driverId, ...input, referencePrice: route.basePrice })
    .returning({ id: schema.emptyTrips.id });
  return { ok: true, id: row.id };
}

/** Huỷ chuyến xe rỗng chưa có khách đặt. driverId = null: admin huỷ. */
export async function cancelEmptyTrip(tripId: string, driverId: string | null): Promise<Result> {
  const [row] = await db
    .update(schema.emptyTrips)
    .set({ status: "CANCELLED" })
    .where(
      and(
        eq(schema.emptyTrips.id, tripId),
        eq(schema.emptyTrips.status, "OPEN"),
        driverId ? eq(schema.emptyTrips.driverId, driverId) : undefined,
      ),
    )
    .returning({ id: schema.emptyTrips.id });
  return row ? { ok: true } : { ok: false, error: "Chuyến đã có khách đặt hoặc đã huỷ" };
}

/** Chuyến đang mở quá giờ đón muộn nhất (trừ thời gian đặt trước tối thiểu) → hết hạn. */
export async function expireEmptyTrips() {
  const { minLeadHours } = await getSetting("booking_rules");
  await db
    .update(schema.emptyTrips)
    .set({ status: "EXPIRED" })
    .where(and(eq(schema.emptyTrips.status, "OPEN"), lt(schema.emptyTrips.departTo, new Date(Date.now() + minLeadHours * 3600_000))));
}

/** Chuyến khách còn đặt được, sớm nhất trước. */
export async function listOpenEmptyTrips(filter: { originZoneId?: string; destinationZoneId?: string; limit?: number } = {}) {
  await expireEmptyTrips();
  return db.query.emptyTrips.findMany({
    where: and(
      eq(schema.emptyTrips.status, "OPEN"),
      gt(schema.emptyTrips.departTo, new Date()),
      filter.originZoneId ? eq(schema.emptyTrips.originZoneId, filter.originZoneId) : undefined,
      filter.destinationZoneId ? eq(schema.emptyTrips.destinationZoneId, filter.destinationZoneId) : undefined,
    ),
    orderBy: [asc(schema.emptyTrips.departFrom)],
    limit: filter.limit ?? 50,
    with: {
      originZone: true,
      destinationZone: true,
      vehicle: { columns: { vehicleType: true, model: true, color: true } },
    },
  });
}

export type OpenEmptyTrip = Awaited<ReturnType<typeof listOpenEmptyTrips>>[number];

/** Giờ đón sớm nhất khách chọn được (khung giờ tài xế khai, sau thời gian đặt trước tối thiểu). */
export function earliestPickup(trip: { departFrom: Date }, minLeadHours: number, now = Date.now()) {
  return new Date(Math.max(trip.departFrom.getTime(), now + minLeadHours * 3600_000));
}

/**
 * Giờ đón khi khách đặt chuyến: đúng giờ tài xế đăng; chuyến đăng theo khung giờ (trước đây) thì giờ sớm nhất
 * còn đặt được, làm tròn lên 15 phút. null: đã quá giờ đặt.
 */
export function tripPickup(trip: { departFrom: Date; departTo: Date }, minLeadHours: number, now = Date.now()) {
  const earliest = earliestPickup(trip, minLeadHours, now).getTime();
  const at = trip.departFrom.getTime() === trip.departTo.getTime() ? trip.departFrom.getTime() : Math.ceil(earliest / 900_000) * 900_000;
  return at >= earliest && at <= trip.departTo.getTime() ? new Date(at) : null;
}

export type BookEmptyTripInput = {
  tripId: string;
  pickupTime: Date;
  fullName: string;
  phone: string;
  pickupAddress: string;
  dropoffAddress: string;
  passengerCount: number;
  note: string | null;
  source: "WEB" | "ZALO" | "ADMIN";
  ipHash: string | null;
  /** Đơn đặt qua Zalo (AI): gắn luôn Zalo của khách để nhận thông báo. */
  zaloUserId?: string | null;
  /** Ngôn ngữ trang khách lúc đặt. */
  locale?: "vi" | "en";
};

/**
 * Khách đặt chuyến xe rỗng: giữ chỗ ngay với tài xế đã đăng, giá cố định.
 * Đơn vào thẳng trạng thái "đã có tài xế, chờ thanh toán" như khi tài xế nhận đơn thường.
 */
export async function bookEmptyTrip(input: BookEmptyTripInput): Promise<Result<{ code: string; token: string; orderId: string }>> {
  const rules = await getSetting("booking_rules");
  const now = Date.now();
  const token = randomBytes(16).toString("base64url");

  const result = await db.transaction(async (tx): Promise<Result<{ code: string; orderId: string }>> => {
    // Khoá chuyến: hai khách bấm đặt cùng lúc thì chỉ một người được.
    const [trip] = await tx.select().from(schema.emptyTrips).where(eq(schema.emptyTrips.id, input.tripId)).for("update");
    if (!trip || trip.status !== "OPEN") return { ok: false, error: "Chuyến này vừa có khách khác đặt hoặc đã đóng" };
    const vehicle = await tx.query.vehicles.findFirst({ where: eq(schema.vehicles.id, trip.vehicleId) });
    if (!vehicle) return { ok: false, error: "Xe không còn hoạt động" };

    const t = input.pickupTime.getTime();
    if (t < earliestPickup(trip, rules.minLeadHours, now).getTime() || t > trip.departTo.getTime()) {
      return {
        ok: false,
        error: `Giờ đón phải trong khung ${formatDateTime(earliestPickup(trip, rules.minLeadHours, now))} – ${formatDateTime(trip.departTo)}`,
      };
    }
    if (input.passengerCount < 1 || input.passengerCount > VEHICLE_SEATS[vehicle.vehicleType]) {
      return { ok: false, error: "Số khách vượt quá số chỗ của xe" };
    }
    // Tài xế có thể đã nhận đơn khác sát giờ sau khi đăng chuyến.
    const clash = await findClash(trip.driverId, trip.vehicleId, input.pickupTime);
    if (clash) return { ok: false, error: "Tài xế vừa nhận chuyến khác trùng giờ, chuyến này không còn" };

    // Chống spam như đặt xe thường: tối đa 3 đơn đang chờ mỗi SĐT.
    const [open] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.orders)
      .innerJoin(schema.customers, eq(schema.customers.id, schema.orders.customerId))
      .where(and(eq(schema.customers.phone, input.phone), inArray(schema.orders.status, ["PENDING_DRIVER", "DRIVER_ASSIGNED"])));
    if ((open?.n ?? 0) >= 3) return { ok: false, error: "Số điện thoại này đang có 3 đơn chờ xử lý" };

    const [customer] = await tx
      .insert(schema.customers)
      .values({ fullName: input.fullName, phone: input.phone })
      .onConflictDoUpdate({ target: schema.customers.phone, set: { fullName: input.fullName } })
      .returning({ id: schema.customers.id });
    const code = await nextOrderCode(tx);
    const assignedAt = new Date(now);
    const paymentMode = defaultPaymentMode(rules);
    // Không cần cọc thì giữ chỗ là chốt luôn.
    const status = paymentMode === "PAY_DRIVER" ? ("CONFIRMED" as const) : ("DRIVER_ASSIGNED" as const);
    const [order] = await tx
      .insert(schema.orders)
      .values({
        code,
        trackingToken: token,
        source: input.source,
        status,
        customerId: customer.id,
        driverId: trip.driverId,
        vehicleId: trip.vehicleId,
        originZoneId: trip.originZoneId,
        destinationZoneId: trip.destinationZoneId,
        pickupAddress: input.pickupAddress,
        dropoffAddress: input.dropoffAddress,
        pickupTime: input.pickupTime,
        vehicleType: vehicle.vehicleType,
        passengerCount: input.passengerCount,
        note: input.note,
        referencePrice: trip.referencePrice,
        totalPrice: trip.price,
        feePercent: rules.feePercent,
        paymentMode,
        ...priceBreakdown(trip.price, rules.feePercent, paymentMode),
        assignedAt,
        ...(status === "CONFIRMED"
          ? { confirmedAt: assignedAt, contractNumber: `HD${code}` }
          : { paymentDeadline: new Date(now + rules.paymentTimeoutMinutes * 60_000) }),
        ipHash: input.ipHash,
        zaloUserId: input.zaloUserId ?? null,
        locale: input.locale ?? "vi",
        emptyTripId: trip.id,
      })
      .returning({ id: schema.orders.id });
    await tx.update(schema.emptyTrips).set({ status: "BOOKED", orderId: order.id }).where(eq(schema.emptyTrips.id, trip.id));
    await logEvent(tx, {
      orderId: order.id,
      type: "created",
      actor: input.source === "ADMIN" ? "ADMIN" : "CUSTOMER",
      toStatus: status,
      data: { emptyTrip: true, referencePrice: trip.referencePrice, offeredPrice: trip.price },
    });
    return { ok: true, code, orderId: order.id };
  });
  if (!result.ok) return result;
  notifyEmptyTripBooked(result.orderId);
  return { ok: true, code: result.code, token, orderId: result.orderId };
}
