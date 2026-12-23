import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, gte, inArray, isNotNull, like, lt, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { OrderStatus, PaymentMode, RefundAccount, VehicleType } from "@/db/schema";
import { cancelSettlement } from "./cancel-policy";
import { releaseEmptyTrip, retireEmptyTrip } from "./empty-trip-state";
import { VEHICLE_SEATS, isBookableVehicle } from "./labels";
import { defaultPaymentMode, maxDiscountOf, minOfferPrice, priceBreakdown, returnLegPrice, returnOfferOf, returnWindow } from "./pricing";
import { getSetting } from "./settings";
import { formatDateTime } from "./time";
import {
  notifyAssigned,
  notifyCancelled,
  notifyCompleted,
  notifyConfirmed,
  notifyOrderCreated,
  notifyPaymentShort,
  notifyPaymentToRefund,
  notifyPriceRaised,
  notifyRefundAccount,
  notifyRefunded,
  notifyReleased,
  notifyRequestsDecided,
} from "./zalo/notify";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Actor = (typeof schema.actorType.enumValues)[number];
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/** Đơn còn hiệu lực, đang giữ tài xế/xe. */
export const ACTIVE_STATUSES: OrderStatus[] = ["DRIVER_ASSIGNED", "CONFIRMED", "IN_PROGRESS"];

export async function logEvent(
  tx: Tx | typeof db,
  e: {
    orderId: string;
    type: string;
    actor: Actor;
    actorId?: string | null;
    fromStatus?: OrderStatus | null;
    toStatus?: OrderStatus | null;
    data?: Record<string, unknown>;
  },
) {
  await tx.insert(schema.orderEvents).values(e);
}

/** Mã đơn TX + yymmdd (giờ VN) + số thứ tự trong ngày, vd TX261208001. */
export async function nextOrderCode(tx: Tx) {
  const vn = new Date(Date.now() + 7 * 3600_000).toISOString();
  const prefix = `TX${vn.slice(2, 4)}${vn.slice(5, 7)}${vn.slice(8, 10)}`;
  // Khoá theo ngày để hai đơn cùng lúc không lấy trùng số.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${prefix}))`);
  const [row] = await tx
    .select({ max: sql<string | null>`max(${schema.orders.code})` })
    .from(schema.orders)
    .where(like(schema.orders.code, `${prefix}%`));
  const seq = row?.max ? Number(row.max.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(seq).padStart(3, "0")}`;
}

export type NewOrderInput = {
  originZoneId: string;
  destinationZoneId: string;
  vehicleType: VehicleType;
  pickupTime: Date;
  /** Giờ về nếu đặt khứ hồi; offeredPrice khi đó là giá cả hai chiều. */
  returnTime?: Date | null;
  offeredPrice: number;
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

export async function createOrder(input: NewOrderInput): Promise<Result<{ code: string; token: string; orderId: string }>> {
  if (!isBookableVehicle(input.vehicleType)) return { ok: false, error: "Hạng xe này hiện chưa nhận đặt" };
  const rules = await getSetting("booking_rules");
  const route = await db.query.routePrices.findFirst({
    where: and(
      eq(schema.routePrices.originZoneId, input.originZoneId),
      eq(schema.routePrices.destinationZoneId, input.destinationZoneId),
      eq(schema.routePrices.vehicleType, input.vehicleType),
      eq(schema.routePrices.active, true),
    ),
  });
  if (!route) return { ok: false, error: "Tuyến hoặc hạng xe này hiện chưa nhận đặt" };

  // Khứ hồi: giá tham khảo = chiều đi + chiều về đã giảm.
  let referencePrice = route.basePrice;
  if (input.returnTime) {
    const offer = returnOfferOf(rules);
    if (!offer) return { ok: false, error: "Hiện chưa nhận đặt khứ hồi, vui lòng đặt từng chiều" };
    const back = await db.query.routePrices.findFirst({
      where: and(
        eq(schema.routePrices.originZoneId, input.destinationZoneId),
        eq(schema.routePrices.destinationZoneId, input.originZoneId),
        eq(schema.routePrices.vehicleType, input.vehicleType),
        eq(schema.routePrices.active, true),
      ),
    });
    if (!back) return { ok: false, error: "Tuyến này chưa nhận đặt khứ hồi, vui lòng đặt từng chiều" };
    const { earliest, latest } = returnWindow(input.pickupTime, route.durationMinutes, offer.maxDays);
    if (input.returnTime < earliest || input.returnTime > latest) {
      return { ok: false, error: `Giờ về phải từ ${formatDateTime(earliest)} đến ${formatDateTime(latest)}` };
    }
    referencePrice += returnLegPrice(back.basePrice, offer.discountPercent);
  }

  const maxDiscount = maxDiscountOf(rules);
  // Không cho trả giá: đúng giá bảng, kể cả khi trang khách đang mở từ trước lúc đổi giá.
  if (maxDiscount === 0 && input.offeredPrice !== referencePrice) {
    return { ok: false, error: `Giá chuyến này là ${referencePrice.toLocaleString("vi-VN")}đ, vui lòng tải lại trang để đặt đúng giá` };
  }
  const min = minOfferPrice(referencePrice, maxDiscount);
  if (input.offeredPrice < min) return { ok: false, error: `Giá đề xuất thấp nhất là ${min.toLocaleString("vi-VN")}đ` };
  if (input.offeredPrice > referencePrice * 2) return { ok: false, error: "Giá đề xuất quá cao, vui lòng kiểm tra lại" };

  const now = Date.now();
  if (input.pickupTime.getTime() < now + rules.minLeadHours * 3600_000) {
    return { ok: false, error: `Vui lòng đặt trước giờ đón ít nhất ${rules.minLeadHours} giờ` };
  }
  if (input.pickupTime.getTime() > now + 90 * 86400_000) {
    return { ok: false, error: "Chỉ nhận đặt trước tối đa 90 ngày" };
  }
  if (input.passengerCount < 1 || input.passengerCount > VEHICLE_SEATS[input.vehicleType]) {
    return { ok: false, error: "Số khách vượt quá số chỗ của xe" };
  }

  // Chống spam: tối đa 3 đơn đang mở mỗi SĐT, 5 đơn mỗi giờ mỗi IP.
  const openByPhone = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.orders)
    .innerJoin(schema.customers, eq(schema.customers.id, schema.orders.customerId))
    .where(
      and(
        eq(schema.customers.phone, input.phone),
        inArray(schema.orders.status, ["PENDING_DRIVER", "DRIVER_ASSIGNED"]),
      ),
    );
  if ((openByPhone[0]?.n ?? 0) >= 3) {
    return { ok: false, error: "Số điện thoại này đang có 3 đơn chờ xử lý. Vui lòng liên hệ hotline nếu cần đặt thêm." };
  }
  if (input.ipHash) {
    const [recent] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.orders)
      .where(and(eq(schema.orders.ipHash, input.ipHash), gte(schema.orders.createdAt, new Date(now - 3600_000))));
    if ((recent?.n ?? 0) >= 5) return { ok: false, error: "Bạn đặt quá nhiều đơn trong thời gian ngắn, vui lòng thử lại sau" };
  }

  const token = randomBytes(16).toString("base64url");
  const paymentMode = defaultPaymentMode(rules);
  const money = priceBreakdown(input.offeredPrice, rules.feePercent, paymentMode);

  const { code, id } = await db.transaction(async (tx) => {
    const [customer] = await tx
      .insert(schema.customers)
      .values({ fullName: input.fullName, phone: input.phone })
      .onConflictDoUpdate({ target: schema.customers.phone, set: { fullName: input.fullName } })
      .returning({ id: schema.customers.id });
    const code = await nextOrderCode(tx);
    const [order] = await tx
      .insert(schema.orders)
      .values({
        code,
        trackingToken: token,
        source: input.source,
        customerId: customer.id,
        originZoneId: input.originZoneId,
        destinationZoneId: input.destinationZoneId,
        pickupAddress: input.pickupAddress,
        dropoffAddress: input.dropoffAddress,
        pickupTime: input.pickupTime,
        returnTime: input.returnTime ?? null,
        vehicleType: input.vehicleType,
        passengerCount: input.passengerCount,
        note: input.note,
        referencePrice,
        totalPrice: input.offeredPrice,
        feePercent: rules.feePercent,
        paymentMode,
        ...money,
        ipHash: input.ipHash,
        zaloUserId: input.zaloUserId ?? null,
        locale: input.locale ?? "vi",
      })
      .returning({ id: schema.orders.id });
    await logEvent(tx, {
      orderId: order.id,
      type: "created",
      actor: input.source === "ADMIN" ? "ADMIN" : "CUSTOMER",
      toStatus: "PENDING_DRIVER",
      data: { referencePrice, offeredPrice: input.offeredPrice, ...(input.returnTime ? { roundTrip: true } : {}) },
    });
    return { code, id: order.id };
  });
  notifyOrderCreated(id);
  return { ok: true, code, token, orderId: id };
}

/** Khách tăng giá khi chờ lâu chưa có tài xế. */
export async function raisePrice(orderId: string, newPrice: number): Promise<Result> {
  const [order, rules] = await Promise.all([db.query.orders.findFirst({ where: eq(schema.orders.id, orderId) }), getSetting("booking_rules")]);
  if (!order || order.status !== "PENDING_DRIVER") return { ok: false, error: "Đơn không còn ở trạng thái chờ tài xế" };
  if (order.amountPaid > 0) return { ok: false, error: "Đơn đã thanh toán, không đổi giá được" };
  if (newPrice <= order.totalPrice) return { ok: false, error: "Giá mới phải cao hơn giá hiện tại" };
  if (maxDiscountOf(rules) === 0 && newPrice > order.referencePrice) return { ok: false, error: "Giá mới quá cao" };
  if (newPrice > order.referencePrice * 2) return { ok: false, error: "Giá mới quá cao" };
  const money = priceBreakdown(newPrice, order.feePercent, order.paymentMode);
  const [updated] = await db
    .update(schema.orders)
    // Khách đã tự tăng giá: coi như đã nhắc, không nhắn nhắc tăng giá nữa.
    .set({ totalPrice: newPrice, ...money, remindedAt: new Date() })
    .where(and(eq(schema.orders.id, orderId), eq(schema.orders.status, "PENDING_DRIVER")))
    .returning({ id: schema.orders.id });
  if (!updated) return { ok: false, error: "Đơn vừa có tài xế nhận, không đổi giá được" };
  await logEvent(db, { orderId, type: "price_raised", actor: "CUSTOMER", data: { from: order.totalPrice, to: newPrice } });
  notifyPriceRaised(orderId);
  return { ok: true };
}

/**
 * Tài xế (hoặc admin) nhận đơn. Cập nhật nguyên tử: chỉ một người nhận được khi bấm cùng lúc.
 */
export async function claimOrder(
  orderId: string,
  driverId: string,
  vehicleId: string,
  actor: { type: "DRIVER" | "ADMIN"; id: string },
  /** Admin duyệt một yêu cầu nhận đơn; linkAccount: gắn Zalo/Telegram đã gửi yêu cầu với tài xế. */
  request?: { id: string; linkAccount: boolean },
): Promise<Result> {
  const [order, driver, vehicle, rules] = await Promise.all([
    db.query.orders.findFirst({ where: eq(schema.orders.id, orderId) }),
    db.query.drivers.findFirst({ where: eq(schema.drivers.id, driverId) }),
    db.query.vehicles.findFirst({ where: eq(schema.vehicles.id, vehicleId) }),
    getSetting("booking_rules"),
  ]);
  if (!order) return { ok: false, error: "Không tìm thấy đơn" };
  if (!driver || driver.status !== "ACTIVE") return { ok: false, error: "Tài xế đang bị khoá" };
  if (!vehicle || vehicle.status !== "ACTIVE") return { ok: false, error: "Xe không còn hoạt động" };
  if (vehicle.vehicleType !== order.vehicleType) return { ok: false, error: "Xe không đúng hạng khách đặt" };
  if (order.status !== "PENDING_DRIVER") return { ok: false, error: "Đơn đã có tài xế khác nhận" };

  const clash = await findClash(driverId, vehicleId, order.pickupTime, { until: order.returnTime, excludeOrderId: orderId });
  if (clash) return { ok: false, error: `Tài xế hoặc xe đã có chuyến ${clash.code} gần giờ này` };

  const now = new Date();
  // Đơn mở lại sau khi tài xế trước bỏ chuyến: khách đã trả đủ thì chốt luôn với tài xế mới.
  const alreadyPaid = order.amountPaid > 0 && order.amountPaid >= order.amountDue;
  // Đơn không cần cọc: có tài xế là chốt.
  const settled = alreadyPaid || order.paymentMode === "PAY_DRIVER";
  const claimed = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(schema.orders)
      .set({
        driverId,
        vehicleId,
        assignedAt: now,
        ...(settled
          ? { status: "CONFIRMED" as const, confirmedAt: now, paymentDeadline: null, contractNumber: `HD${order.code}` }
          : { status: "DRIVER_ASSIGNED" as const, paymentDeadline: new Date(now.getTime() + rules.paymentTimeoutMinutes * 60_000) }),
      })
      .where(and(eq(schema.orders.id, orderId), eq(schema.orders.status, "PENDING_DRIVER")))
      .returning({ id: schema.orders.id });
    if (!row) return false;
    await decideRequests(tx, orderId, driver, request);
    if (alreadyPaid && order.paymentMode === "FULL") await addPayout(tx, { ...order, driverId });
    await logEvent(tx, {
      orderId,
      type: "assigned",
      actor: actor.type,
      actorId: actor.id,
      fromStatus: "PENDING_DRIVER",
      toStatus: settled ? "CONFIRMED" : "DRIVER_ASSIGNED",
      data: { driver: driver.fullName, vehicle: vehicle.licensePlate },
    });
    return true;
  });
  if (!claimed) return { ok: false, error: "Đơn đã có tài xế khác nhận" };

  if (settled) notifyConfirmed(orderId, alreadyPaid);
  else notifyAssigned(orderId);
  notifyRequestsDecided(orderId, now, actor.type === "ADMIN" ? actor.id : undefined);
  return { ok: true };
}

/** Đơn đã có tài xế: yêu cầu của tài xế đó thành APPROVED, những người còn lại CLOSED. */
async function decideRequests(
  tx: Tx,
  orderId: string,
  driver: { id: string; zaloUserId: string | null; telegramUserId: string | null },
  request?: { id: string; linkAccount: boolean },
) {
  const r = schema.driverRequests;
  const pending = await tx.select().from(r).where(and(eq(r.orderId, orderId), eq(r.status, "PENDING")));
  for (const q of pending) {
    const approved = request ? q.id === request.id : q.driverId === driver.id;
    await tx
      .update(r)
      .set(approved ? { status: "APPROVED", driverId: driver.id } : { status: "CLOSED" })
      .where(eq(r.id, q.id));
    if (!approved || !request?.linkAccount) continue;
    const d = schema.drivers;
    if (q.zaloUserId && !driver.zaloUserId) {
      const taken = await tx.query.drivers.findFirst({ where: eq(d.zaloUserId, q.zaloUserId), columns: { id: true } });
      if (!taken) await tx.update(d).set({ zaloUserId: q.zaloUserId }).where(eq(d.id, driver.id));
    }
    if (q.telegramUserId && !driver.telegramUserId) {
      const taken = await tx.query.drivers.findFirst({ where: eq(d.telegramUserId, q.telegramUserId), columns: { id: true } });
      if (!taken) await tx.update(d).set({ telegramUserId: q.telegramUserId }).where(eq(d.id, driver.id));
    }
  }
}

/**
 * Xe/tài xế không được kẹt hai chuyến sát giờ nhau (±6 giờ). Trả chuyến bị trùng nếu có.
 * Chuyến khứ hồi giữ xe suốt từ giờ đi tới giờ về (`until` với chuyến đang xét, return_time với chuyến đã có).
 */
export async function findClash(
  driverId: string,
  vehicleId: string,
  time: Date,
  { until, excludeOrderId }: { until?: Date | null; excludeOrderId?: string } = {},
) {
  const window = 6 * 3600_000;
  return db.query.orders.findFirst({
    where: and(
      inArray(schema.orders.status, ACTIVE_STATUSES),
      excludeOrderId ? ne(schema.orders.id, excludeOrderId) : undefined,
      sql`(${schema.orders.vehicleId} = ${vehicleId} or ${schema.orders.driverId} = ${driverId})`,
      gte(sql`coalesce(${schema.orders.returnTime}, ${schema.orders.pickupTime})`, new Date(time.getTime() - window).toISOString()),
      lt(schema.orders.pickupTime, new Date((until ?? time).getTime() + window)),
    ),
    columns: { code: true },
  });
}

/** Khách chọn cọc (bằng phí HTX) hoặc thanh toán toàn bộ trước khi chuyển khoản. */
export async function setPaymentMode(orderId: string, mode: PaymentMode): Promise<Result> {
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, orderId) });
  if (!order || order.status !== "DRIVER_ASSIGNED" || order.amountPaid > 0 || order.paymentMode === "PAY_DRIVER") {
    return { ok: false, error: "Không đổi được cách thanh toán lúc này" };
  }
  const money = priceBreakdown(order.totalPrice, order.feePercent, mode);
  await db
    .update(schema.orders)
    .set({ paymentMode: mode, amountDue: money.amountDue })
    .where(and(eq(schema.orders.id, orderId), eq(schema.orders.amountPaid, 0)));
  return { ok: true };
}

/** Khách trả toàn bộ cho HTX → HTX nợ tài xế phần tài xế được nhận. */
async function addPayout(
  tx: Tx,
  o: { id: string; code: string; driverId: string; driverNetIncome: number },
  adminId: string | null = null,
) {
  await tx.insert(schema.driverLedger).values({
    driverId: o.driverId,
    orderId: o.id,
    kind: "PAYOUT",
    amount: -o.driverNetIncome,
    note: `Khách trả toàn bộ cho HTX, đơn ${o.code}`,
    createdBy: adminId,
  });
}

/** Tài xế không chạy chuyến nữa → xoá khoản HTX nợ tài xế của đơn này (ghi bút toán ngược). */
async function reversePayouts(tx: Tx, orderId: string, driverId: string, code: string, adminId: string | null) {
  const [row] = await tx
    .select({ sum: sql<number>`coalesce(sum(${schema.driverLedger.amount}), 0)::int` })
    .from(schema.driverLedger)
    .where(
      and(
        eq(schema.driverLedger.orderId, orderId),
        eq(schema.driverLedger.driverId, driverId),
        inArray(schema.driverLedger.kind, ["PAYOUT", "ADJUST"]),
      ),
    );
  const owed = row?.sum ?? 0;
  if (owed !== 0) {
    await tx.insert(schema.driverLedger).values({
      driverId,
      orderId,
      kind: "ADJUST",
      amount: -owed,
      note: `Không chạy đơn ${code}: bỏ khoản HTX trả tài xế`,
      createdBy: adminId,
    });
  }
}

export type PaymentOutcome = {
  confirmed: boolean;
  /** Đơn đang chờ thanh toán mà khách chuyển chưa đủ: còn thiếu bao nhiêu. */
  shortBy: number;
  /** Tiền khách chuyển dư, HTX cần hoàn (tính cả lần này). */
  excess: number;
  /** Đơn đã huỷ mà khách vẫn chuyển tiền: toàn bộ số này cần hoàn. */
  cancelled: boolean;
  /** Khách cọc nhưng chuyển đủ giá chuyến: tự đổi sang thanh toán toàn bộ. */
  switchedToFull: boolean;
};

/**
 * Ghi nhận tiền khách đã chuyển (admin ghi tay hoặc Sepay báo về).
 * - Đủ số cần thanh toán → đơn xác nhận, chia SĐT, có hợp đồng.
 * - Khách cọc mà chuyển đủ giá chuyến → đổi sang thanh toán toàn bộ.
 * - Đơn không cọc mà khách vẫn chuyển đủ giá chuyến cho HTX trước khi xong → cũng thành thanh toán toàn bộ.
 * - Chuyển dư, hoặc chuyển vào đơn đã huỷ → ghi số cần hoàn cho khách.
 * - Khách trả toàn bộ cho HTX → ghi công nợ HTX phải trả tài xế.
 */
export async function recordPayment(
  orderId: string,
  p: { amount: number; method: "VIETQR" | "CASH" | "OTHER"; reference: string | null; note: string | null },
  adminId: string | null,
): Promise<Result<PaymentOutcome>> {
  const result = await db.transaction(async (tx): Promise<Result<PaymentOutcome>> => {
    // Khoá dòng đơn để hai lần ghi nhận không cộng trùng.
    const [order] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId)).for("update");
    if (!order) return { ok: false, error: "Không tìm thấy đơn" };
    if (p.reference) {
      const dup = await tx.query.payments.findFirst({ where: eq(schema.payments.reference, p.reference) });
      if (dup) return { ok: false, error: "Mã giao dịch này đã được ghi nhận" };
    }
    await tx.insert(schema.payments).values({ orderId, ...p, confirmedBy: adminId });
    const amountPaid = order.amountPaid + p.amount;
    const cancelled = order.status === "CANCELLED";

    let paymentMode = order.paymentMode;
    let amountDue = order.amountDue;
    // Chuyến không cọc đã xong thì tài xế đã thu tiền và phí đã ghi nợ: tiền chuyển thêm là tiền dư.
    const canSwitch = paymentMode === "DEPOSIT" || (paymentMode === "PAY_DRIVER" && order.status !== "COMPLETED");
    const switchedToFull = !cancelled && canSwitch && amountPaid >= order.totalPrice && order.totalPrice > 0;
    if (switchedToFull) {
      paymentMode = "FULL";
      amountDue = order.totalPrice;
    }
    const confirm = order.status === "DRIVER_ASSIGNED" && amountPaid >= amountDue;
    const excess = cancelled ? 0 : Math.max(0, amountPaid - amountDue);
    // Đơn đã huỷ: số mới chuyển cũng phải hoàn. Đơn còn hiệu lực: hoàn phần dư.
    const refundAmount = cancelled ? order.refundAmount + p.amount : Math.max(order.refundAmount, excess);

    await tx
      .update(schema.orders)
      .set({
        amountPaid,
        paymentMode,
        amountDue,
        refundAmount,
        ...(refundAmount > order.refundedAmount ? { refundedAt: null } : {}),
        ...(confirm ? { status: "CONFIRMED" as const, confirmedAt: new Date(), contractNumber: `HD${order.code}` } : {}),
      })
      .where(eq(schema.orders.id, orderId));
    await logEvent(tx, {
      orderId,
      type: "payment",
      actor: adminId ? "ADMIN" : "SYSTEM",
      actorId: adminId,
      ...(confirm ? { fromStatus: order.status, toStatus: "CONFIRMED" as const } : {}),
      data: { amount: p.amount, method: p.method, reference: p.reference, ...(switchedToFull ? { switchedToFull } : {}) },
    });
    // Ghi khoản HTX giữ hộ tài xế khi đơn (đã/vừa) xác nhận và khách trả toàn bộ.
    const hasDriverTrip = confirm || ["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(order.status);
    if (order.driverId && hasDriverTrip && paymentMode === "FULL" && (confirm || switchedToFull)) {
      await addPayout(tx, { ...order, driverId: order.driverId }, adminId);
    }
    const shortBy = order.status === "DRIVER_ASSIGNED" && !confirm ? amountDue - amountPaid : 0;
    return { ok: true, confirmed: confirm, shortBy, excess, cancelled, switchedToFull };
  });
  if (result.ok) {
    if (result.confirmed) notifyConfirmed(orderId);
    else if (result.shortBy > 0) notifyPaymentShort(orderId, p.amount, result.shortBy);
    if (result.cancelled || result.excess > 0) notifyPaymentToRefund(orderId, p.amount);
  }
  return result;
}

const NEXT: Partial<Record<OrderStatus, OrderStatus>> = {
  CONFIRMED: "IN_PROGRESS",
  IN_PROGRESS: "COMPLETED",
};

/** Bắt đầu chạy / hoàn thành chuyến. */
export async function advanceTrip(orderId: string, actor: { type: "DRIVER" | "ADMIN"; id: string }, driverId?: string): Promise<Result> {
  const res = await db.transaction(async (tx): Promise<Result<{ completed: boolean }>> => {
    // Khoá dòng đơn: bấm hai lần không ghi phí hai lần, không lẫn với lúc ghi nhận tiền.
    const [order] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId)).for("update");
    if (!order) return { ok: false, error: "Không tìm thấy đơn" };
    if (driverId && order.driverId !== driverId) return { ok: false, error: "Đơn này không phải của bạn" };
    const to = NEXT[order.status];
    if (!to) return { ok: false, error: "Đơn chưa thể chuyển bước" };
    await tx
      .update(schema.orders)
      .set(to === "IN_PROGRESS" ? { status: to, startedAt: new Date() } : { status: to, completedAt: new Date() })
      .where(eq(schema.orders.id, orderId));
    // Không cọc: tài xế thu đủ tiền của khách nên nợ HTX phần phí.
    if (to === "COMPLETED" && order.paymentMode === "PAY_DRIVER" && order.driverId && order.platformFee > 0) {
      await tx.insert(schema.driverLedger).values({
        driverId: order.driverId,
        orderId,
        kind: "FEE",
        amount: order.platformFee,
        note: `Phí HTX, đơn ${order.code} (khách trả tài xế)`,
        createdBy: actor.type === "ADMIN" ? actor.id : null,
      });
    }
    await logEvent(tx, { orderId, type: to === "IN_PROGRESS" ? "started" : "completed", actor: actor.type, actorId: actor.id, fromStatus: order.status, toStatus: to });
    return { ok: true, completed: to === "COMPLETED" };
  });
  if (res.ok && res.completed) notifyCompleted(orderId);
  return res;
}

/**
 * Tài xế bỏ chuyến (tài xế tự huỷ hoặc admin đổi tài xế): đơn quay về chờ tài xế khác,
 * giữ nguyên giá và tiền khách đã trả. Có thể ghi nợ phí huỷ (= phí HTX của chuyến) cho tài xế.
 */
export async function withdrawDriver(
  orderId: string,
  actor: { type: "DRIVER" | "ADMIN"; id: string },
  reason: string,
  penalty: boolean,
): Promise<Result<{ penalty: number }>> {
  const result = await db.transaction(async (tx): Promise<Result<{ penalty: number; driverId: string }>> => {
    const [order] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId)).for("update");
    if (!order) return { ok: false, error: "Không tìm thấy đơn" };
    if (order.status !== "DRIVER_ASSIGNED" && order.status !== "CONFIRMED") {
      return { ok: false, error: "Chỉ đổi tài xế được khi chuyến chưa bắt đầu" };
    }
    if (!order.driverId) return { ok: false, error: "Đơn chưa có tài xế" };
    if (actor.type === "DRIVER" && order.driverId !== actor.id) return { ok: false, error: "Đơn này không phải của bạn" };

    await tx
      .update(schema.orders)
      .set({
        status: "PENDING_DRIVER",
        driverId: null,
        vehicleId: null,
        assignedAt: null,
        paymentDeadline: null,
        confirmedAt: null,
        tripRemindedAt: null,
        // Không nhắn khách "tăng giá": đây là lỗi phía tài xế.
        remindedAt: new Date(),
      })
      .where(eq(schema.orders.id, orderId));
    await reversePayouts(tx, orderId, order.driverId, order.code, actor.type === "ADMIN" ? actor.id : null);
    // Chuyến xe rỗng của tài xế này không còn nữa; đơn thành đơn thường chờ tài xế khác.
    if (order.emptyTripId) await retireEmptyTrip(tx, order.emptyTripId);
    const fee = penalty ? order.platformFee : 0;
    if (fee > 0) {
      await tx.insert(schema.driverLedger).values({
        driverId: order.driverId,
        orderId,
        kind: "PENALTY",
        amount: fee,
        note: `Phí huỷ chuyến ${order.code}${reason ? `: ${reason}` : ""}`,
        createdBy: actor.type === "ADMIN" ? actor.id : null,
      });
    }
    await logEvent(tx, {
      orderId,
      type: "driver_withdrew",
      actor: actor.type,
      actorId: actor.id,
      fromStatus: order.status,
      toStatus: "PENDING_DRIVER",
      data: { reason, penalty: fee, driverId: order.driverId },
    });
    return { ok: true, penalty: fee, driverId: order.driverId };
  });
  if (!result.ok) return result;
  notifyReleased(orderId, result.driverId, result.penalty);
  return { ok: true, penalty: result.penalty };
}

/** Huỷ đơn. Tính số tiền hoàn / HTX giữ theo luật huỷ; việc chuyển khoản hoàn làm tay rồi ghi nhận. */
export async function cancelOrder(
  orderId: string,
  by: "CUSTOMER" | "ADMIN" | "SYSTEM",
  actorId: string | null,
  reason: string,
): Promise<Result<{ refund: number; forfeit: number }>> {
  const rules = await getSetting("booking_rules");
  const result = await db.transaction(async (tx): Promise<Result<{ refund: number; forfeit: number; driverId: string | null }>> => {
    const [order] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId)).for("update");
    if (!order) return { ok: false, error: "Không tìm thấy đơn" };
    if (!["PENDING_DRIVER", "DRIVER_ASSIGNED", "CONFIRMED"].includes(order.status)) {
      return { ok: false, error: "Đơn đang chạy hoặc đã kết thúc, không huỷ được" };
    }
    const { refund, forfeit } = cancelSettlement(order, by, rules.freeCancelHours, Date.now());
    await tx
      .update(schema.orders)
      .set({
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelledBy: by,
        cancelReason: reason,
        refundAmount: refund,
        forfeitAmount: forfeit,
      })
      .where(eq(schema.orders.id, orderId));
    if (order.driverId) await reversePayouts(tx, orderId, order.driverId, order.code, by === "ADMIN" ? actorId : null);
    if (order.emptyTripId) await releaseEmptyTrip(tx, order.emptyTripId, rules.minLeadHours);
    await logEvent(tx, {
      orderId,
      type: "cancelled",
      actor: by,
      actorId,
      fromStatus: order.status,
      toStatus: "CANCELLED",
      data: { reason, amountPaid: order.amountPaid, refund, forfeit },
    });
    return { ok: true, refund, forfeit, driverId: order.driverId };
  });
  if (!result.ok) return result;
  notifyCancelled(orderId, result.driverId);
  return { ok: true, refund: result.refund, forfeit: result.forfeit };
}

/** Admin ghi nhận đã chuyển khoản hoàn tiền cho khách. */
export async function recordRefund(
  orderId: string,
  p: { amount: number; method: "VIETQR" | "CASH" | "OTHER"; reference: string | null; note: string | null },
  adminId: string,
): Promise<Result<{ done: boolean }>> {
  const result = await db.transaction(async (tx): Promise<Result<{ done: boolean }>> => {
    const [order] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId)).for("update");
    if (!order) return { ok: false, error: "Không tìm thấy đơn" };
    const cancelled = order.status === "CANCELLED";
    // Đơn huỷ: hoàn được tới toàn bộ tiền đã nhận. Đơn còn chạy: chỉ hoàn phần khách chuyển dư.
    const max = cancelled ? order.amountPaid - order.refundedAmount : order.refundAmount - order.refundedAmount;
    if (max <= 0) return { ok: false, error: "Đơn này không có khoản cần hoàn" };
    if (p.amount > max) return { ok: false, error: `Chỉ còn ${max.toLocaleString("vi-VN")}đ có thể hoàn` };
    if (p.reference) {
      const dup = await tx.query.payments.findFirst({ where: eq(schema.payments.reference, p.reference) });
      if (dup) return { ok: false, error: "Mã giao dịch này đã được ghi nhận" };
    }
    await tx.insert(schema.payments).values({ orderId, direction: "REFUND", ...p, confirmedBy: adminId });
    const refundedAmount = order.refundedAmount + p.amount;
    // Hoàn nhiều hơn mức luật huỷ (HTX hỗ trợ khách): phần giữ lại giảm tương ứng.
    const refundAmount = Math.max(order.refundAmount, refundedAmount);
    const done = refundedAmount >= refundAmount;
    await tx
      .update(schema.orders)
      .set({
        refundedAmount,
        refundAmount,
        ...(cancelled ? { forfeitAmount: order.amountPaid - refundAmount } : {}),
        refundedAt: done ? new Date() : null,
      })
      .where(eq(schema.orders.id, orderId));
    await logEvent(tx, {
      orderId,
      type: "refund",
      actor: "ADMIN",
      actorId: adminId,
      data: { amount: p.amount, method: p.method, reference: p.reference },
    });
    return { ok: true, done };
  });
  if (result.ok) notifyRefunded(orderId);
  return result;
}

/** Khách gửi số tài khoản nhận tiền hoàn. */
export async function saveRefundAccount(orderId: string, account: RefundAccount): Promise<Result> {
  const [row] = await db
    .update(schema.orders)
    .set({ refundAccount: account })
    .where(
      and(
        eq(schema.orders.id, orderId),
        sql`${schema.orders.refundAmount} > ${schema.orders.refundedAmount}`,
      ),
    )
    .returning({ id: schema.orders.id });
  if (!row) return { ok: false, error: "Đơn không có khoản cần hoàn" };
  await logEvent(db, { orderId, type: "refund_account", actor: "CUSTOMER", data: { bank: account.bankName } });
  notifyRefundAccount(orderId);
  return { ok: true };
}

/**
 * Dọn đơn quá hạn: chưa thanh toán khi hết hạn → huỷ; quá giờ đón mà chưa có tài xế → huỷ.
 * Gọi khi mở trang quản trị / tài xế / theo dõi đơn và từ cron.
 */
export async function expireOverdueOrders() {
  const now = new Date();
  const unpaid = await db
    .update(schema.orders)
    .set({ status: "CANCELLED", cancelledAt: now, cancelledBy: "SYSTEM", cancelReason: "Quá hạn thanh toán" })
    .where(
      and(
        eq(schema.orders.status, "DRIVER_ASSIGNED"),
        eq(schema.orders.amountPaid, 0),
        isNotNull(schema.orders.paymentDeadline),
        lt(schema.orders.paymentDeadline, now),
      ),
    )
    .returning({ id: schema.orders.id, driverId: schema.orders.driverId, emptyTripId: schema.orders.emptyTripId });
  if (unpaid.some((o) => o.emptyTripId)) {
    const { minLeadHours } = await getSetting("booking_rules");
    for (const o of unpaid) if (o.emptyTripId) await releaseEmptyTrip(db, o.emptyTripId, minLeadHours);
  }
  const noDriver = await db
    .update(schema.orders)
    .set({
      status: "CANCELLED",
      cancelledAt: now,
      cancelledBy: "SYSTEM",
      cancelReason: "Không có tài xế nhận trước giờ đón",
      // Đơn mở lại sau khi tài xế bỏ chuyến có thể đã có tiền: hoàn toàn bộ.
      refundAmount: sql`${schema.orders.amountPaid}`,
    })
    .where(and(eq(schema.orders.status, "PENDING_DRIVER"), lt(schema.orders.pickupTime, now)))
    .returning({ id: schema.orders.id, driverId: schema.orders.driverId });
  const events = [
    ...unpaid.map((o) => ({ orderId: o.id, from: "DRIVER_ASSIGNED" as const, reason: "Quá hạn thanh toán" })),
    ...noDriver.map((o) => ({ orderId: o.id, from: "PENDING_DRIVER" as const, reason: "Không có tài xế nhận trước giờ đón" })),
  ];
  if (events.length) {
    await db.insert(schema.orderEvents).values(
      events.map((e) => ({
        orderId: e.orderId,
        type: "cancelled",
        actor: "SYSTEM" as const,
        fromStatus: e.from,
        toStatus: "CANCELLED" as const,
        data: { reason: e.reason },
      })),
    );
    for (const o of [...unpaid, ...noDriver]) notifyCancelled(o.id, o.driverId);
  }
  return events.length;
}

/** Đơn đầy đủ thông tin để hiển thị. */
export async function loadOrder(where: { id: string } | { code: string }) {
  return db.query.orders.findFirst({
    where: "id" in where ? eq(schema.orders.id, where.id) : eq(schema.orders.code, where.code),
    with: {
      customer: true,
      driver: true,
      vehicle: true,
      originZone: true,
      destinationZone: true,
    },
  });
}
export type FullOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

/** Đơn theo mã + khoá bí mật trong link (khách xem đơn không cần đăng nhập). */
export async function loadOrderForCustomer(code: string, token: string) {
  const order = await loadOrder({ code: code.toUpperCase() });
  if (!order || !token) return null;
  const { timingSafeEqual } = await import("node:crypto");
  const a = Buffer.from(order.trackingToken);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b) ? order : null;
}
