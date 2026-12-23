import "server-only";
import { after } from "next/server";
import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import type { TelegramEvent, ZaloTarget } from "@/db/schema";
import { VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { loadOrder, type FullOrder } from "@/lib/orders";
import { formatPhone } from "@/lib/phone";
import { maxDiscountOf } from "@/lib/pricing";
import { getSetting } from "@/lib/settings";
import { driverShareText } from "@/lib/share-text";
import { chatButtons, requestButtons } from "@/lib/telegram/buttons";
import { getTelegram } from "@/lib/telegram/client";
import { alertGroups, closeDriverPosts, closeGroupMessages, postToDriverGroups, sendPrivate, type GroupAlert } from "@/lib/telegram/groups";
import { formatDateTime, formatTripTime, formatTime } from "@/lib/time";
import { getZalo, sendText, zaloReady } from "./client";

/** Zalo chỉ cho OA gửi tin tư vấn trong 7 ngày kể từ lần người dùng tương tác gần nhất. */
export const ZALO_WINDOW_MS = 7 * 86400_000;

export const ZALO_KIND_LABELS: Record<string, string> = {
  new_order: "Đơn mới",
  price_raised: "Khách tăng giá",
  reopened: "Đơn mở lại",
  assigned: "Có tài xế nhận",
  confirmed: "Đã thanh toán",
  released: "Đổi tài xế",
  driver_withdrew: "Tài xế bỏ chuyến",
  refunded: "Đã hoàn tiền",
  refund_account: "Khách gửi STK hoàn tiền",
  payment_short: "Chuyển thiếu tiền",
  payment_refund: "Tiền cần hoàn",
  bank_unmatched: "Tiền vào chưa rõ đơn",
  empty_trip_booked: "Khách đặt chuyến tài xế đăng",
  ai_reply: "AI trả lời",
  cancelled: "Huỷ đơn",
  remind_raise: "Nhắc tăng giá",
  no_driver: "Chờ lâu chưa có tài xế",
  trip_reminder: "Nhắc chuyến",
  review_invite: "Mời đánh giá",
  review: "Khách đánh giá",
  keepalive: "Nhắc giữ kết nối",
  driver_request: "Tài xế xin nhận đơn",
  request_decided: "Trả lời tài xế xin nhận đơn",
  chat_handoff: "Khách chat web cần hỗ trợ",
  linked: "Liên kết",
  reply: "Trả lời",
};

const appUrl = () => process.env.APP_URL ?? "";
export const trackingUrl = (o: { code: string; trackingToken: string; locale?: string }) =>
  `${appUrl()}${o.locale === "en" ? "/en" : ""}/don/${o.code}?t=${o.trackingToken}`;

type Recipient = { type: ZaloTarget; id: string | null; zaloUserId: string };
/** Người nhận có thể có Zalo, Telegram hoặc cả hai. */
type Contact = Omit<Recipient, "zaloUserId"> & { zaloUserId: string | null; telegramUserId?: string | null };

/** Gửi một tin và ghi nhật ký. Không ném lỗi: thông báo hỏng không được làm hỏng nghiệp vụ. */
export async function deliver(r: Recipient, kind: string, text: string, orderId: string | null = null) {
  // Chưa kết nối OA (có thể chỉ dùng Telegram): không có gì để gửi, không ghi nhật ký.
  if (!zaloReady(await getZalo())) return false;
  const contact = await db.query.zaloContacts.findFirst({ where: eq(schema.zaloContacts.zaloUserId, r.zaloUserId) });
  const log = (status: "sent" | "failed" | "skipped", error?: string) =>
    db.insert(schema.zaloMessages).values({
      orderId,
      recipientType: r.type,
      recipientId: r.id,
      zaloUserId: r.zaloUserId,
      kind,
      text,
      status,
      error: error ?? null,
    });

  const last = contact?.lastInteractionAt?.getTime() ?? 0;
  if (Date.now() - last > ZALO_WINDOW_MS) {
    await log("skipped", "Quá 7 ngày người nhận chưa nhắn OA, Zalo không cho gửi");
    return false;
  }
  try {
    await sendText(r.zaloUserId, text);
    await log("sent");
    return true;
  } catch (e) {
    await log("failed", e instanceof Error ? e.message.slice(0, 500) : "Lỗi không xác định");
    return false;
  }
}

/** Chạy việc gửi thông báo (Zalo và nhóm Telegram) sau khi đã trả kết quả cho người dùng. */
export function queueNotify(task: () => Promise<unknown>) {
  after(async () => {
    try {
      await task();
    } catch (e) {
      console.error("[notify] Lỗi gửi thông báo:", e);
    }
  });
}

// ---------- Người nhận ----------

async function activeDrivers(): Promise<Recipient[]> {
  const rows = await db.query.drivers.findMany({
    where: and(eq(schema.drivers.status, "ACTIVE"), isNotNull(schema.drivers.zaloUserId)),
    columns: { id: true, zaloUserId: true },
  });
  return rows.map((d) => ({ type: "DRIVER", id: d.id, zaloUserId: d.zaloUserId! }));
}

async function admins(): Promise<Recipient[]> {
  const rows = await db.query.users.findMany({
    where: and(eq(schema.users.active, true), isNotNull(schema.users.zaloUserId)),
    columns: { id: true, zaloUserId: true },
  });
  return rows.map((u) => ({ type: "ADMIN", id: u.id, zaloUserId: u.zaloUserId! }));
}

const customerOf = (o: FullOrder): Recipient | null =>
  o.zaloUserId ? { type: "ORDER", id: o.id, zaloUserId: o.zaloUserId } : null;
const driverOf = (o: FullOrder): Contact | null => o.driver && { type: "DRIVER", ...pickIds(o.driver) };
const pickIds = (d: { id: string; zaloUserId: string | null; telegramUserId: string | null }) => ({
  id: d.id,
  zaloUserId: d.zaloUserId,
  telegramUserId: d.telegramUserId,
});

async function sendAll(list: (Contact | null)[], kind: string, text: string, orderId: string | null) {
  for (const r of list) {
    if (r?.telegramUserId) await sendPrivate(r.telegramUserId, text);
    if (r?.zaloUserId) await deliver({ ...r, zaloUserId: r.zaloUserId }, kind, text, orderId);
  }
}

/** Loại tin admin → bộ lọc và dòng đầu của tin trong nhóm điều hành Telegram. */
const GROUP_KINDS = {
  new_order: ["order_new", "🆕 Đơn mới"],
  empty_trip_booked: ["order_new", "🆕 Khách đặt chuyến tài xế đăng"],
  driver_request: ["driver_request", "🙋 Tài xế xin nhận đơn"],
  no_driver: ["no_driver", "⏰ Chờ lâu chưa có tài xế"],
  assigned: ["order_progress", "🚗 Có tài xế nhận đơn"],
  driver_withdrew: ["order_progress", "⚠️ Tài xế bỏ chuyến"],
  cancelled: ["order_progress", "🚫 Đơn bị huỷ"],
  confirmed: ["payment", "💰 Khách đã thanh toán"],
  confirmed_no_deposit: ["order_progress", "✅ Chuyến đã chốt"],
  payment_short: ["payment", "⚠️ Khách chuyển thiếu"],
  payment_refund: ["payment", "↩️ Cần hoàn tiền"],
  refund_account: ["payment", "↩️ Khách gửi tài khoản nhận hoàn"],
  bank_unmatched: ["payment", "❓ Tiền vào chưa rõ đơn"],
  review: ["order_progress", "⭐ Khách đánh giá chuyến"],
  chat_handoff: ["chat", "💬 Khách chat website"],
} as const satisfies Record<string, readonly [TelegramEvent, string]>;
type AdminKind = keyof typeof GROUP_KINDS;

const orderPath = (o: { id: string }) => `/admin/don-hang/${o.id}`;

const tellGroup = (kind: AdminKind, text: string, path: string, action?: GroupAlert["action"]) =>
  alertGroups({ event: GROUP_KINDS[kind][0], title: GROUP_KINDS[kind][1], text, path, action });

/** Báo admin qua Zalo cá nhân và nhóm điều hành Telegram. `path`: trang quản trị cần mở. */
async function tellAdmins(
  kind: AdminKind,
  text: string,
  path: string,
  opts: { orderId?: string; linkLabel?: string; groupText?: string; action?: GroupAlert["action"] } = {},
) {
  const link = `${opts.linkLabel ? `${opts.linkLabel} ` : ""}${appUrl()}${path}`;
  await Promise.all([
    tellGroup(kind, opts.groupText ?? text, path, opts.action),
    admins().then((list) => sendAll(list, kind, `${text}\n${link}`, opts.orderId ?? null)),
  ]);
}

// ---------- Nội dung ----------

/** Dòng giờ về, thêm sau dòng "Đón ... tại ...". */
const returnLine = (o: FullOrder) => (o.returnTime ? `\nKhứ hồi, giờ về: ${formatDateTime(o.returnTime)}` : "");

const route = (o: FullOrder) => `${o.originZone.name} → ${o.destinationZone.name}`;

function forDrivers(o: FullOrder, heading?: string) {
  const text = driverShareText({
    code: o.code,
    origin: o.originZone.name,
    destination: o.destinationZone.name,
    pickupTime: o.pickupTime,
    returnTime: o.returnTime,
    vehicleType: o.vehicleType,
    passengerCount: o.passengerCount,
    totalPrice: o.totalPrice,
    driverNetIncome: o.driverNetIncome,
    pickupAddress: o.pickupAddress,
    note: o.note,
  });
  return heading ? text.replace(/^🚗 ĐƠN MỚI/, heading) : text;
}

/** Đăng đơn vào nhóm Telegram tài xế. Trong nhóm có thể có người ngoài: không địa chỉ, ghi chú hay thông tin khách. */
const postToDrivers = (o: FullOrder, title: string) =>
  postToDriverGroups(
    o,
    `${title}: ${route(o)}`,
    [
      `🕒 ${formatTripTime(o)}`,
      `🚙 ${VEHICLE_LABELS[o.vehicleType]} · ${o.passengerCount} khách`,
      `💰 Giá ${formatVnd(o.totalPrice)} · tài xế nhận ${formatVnd(o.driverNetIncome)}`,
      `Mã đơn ${o.code}`,
    ].join("\n"),
  );

function orderSummary(o: FullOrder) {
  return [
    `Mã đơn ${o.code}: ${route(o)}`,
    `Đón lúc ${formatTripTime(o)} · ${VEHICLE_LABELS[o.vehicleType]}`,
    `Giá ${formatVnd(o.totalPrice)}`,
  ].join("\n");
}

function vehicleLine(o: FullOrder) {
  const v = o.vehicle;
  return v ? `${v.licensePlate}${v.model ? ` (${v.model}${v.color ? `, ${v.color}` : ""})` : ""}` : "";
}

/** Tin trả lời khi khách vừa liên kết đơn. */
export function customerLinkedText(o: FullOrder) {
  return [
    "Đã bật thông báo Zalo cho đơn đặt xe của bạn.",
    orderSummary(o),
    "Chúng tôi sẽ nhắn khi có tài xế nhận, khi nhận được tiền và trước giờ đón.",
    `Xem đơn: ${trackingUrl(o)}`,
  ].join("\n");
}

// ---------- Sự kiện đơn ----------

export function notifyOrderCreated(orderId: string) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (!o) return;
    const summary = `${o.code}: ${route(o)} · ${formatTripTime(o)}\nGiá ${formatVnd(o.totalPrice)} (tham khảo ${formatVnd(o.referencePrice)})`;
    const [drivers] = await Promise.all([
      activeDrivers(),
      tellGroup("new_order", `${summary}\n${VEHICLE_LABELS[o.vehicleType]} · ${o.passengerCount} khách`, orderPath(o)),
      o.status === "PENDING_DRIVER" && postToDrivers(o, "🚗 ĐƠN MỚI"),
    ]);
    await sendAll(drivers, "new_order", forDrivers(o), o.id);
    await sendAll(await admins(), "new_order", `Đơn mới ${summary}${drivers.length ? `\nĐã báo ${drivers.length} tài xế qua Zalo.` : ""}\n${appUrl()}${orderPath(o)}`, o.id);
  });
}

export function notifyPriceRaised(orderId: string) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (!o || o.status !== "PENDING_DRIVER") return;
    await closeDriverPosts(o.id, "⬆️ Khách đã tăng giá, xem tin mới bên dưới");
    await postToDrivers(o, "⬆️ KHÁCH TĂNG GIÁ");
    await sendAll(await activeDrivers(), "price_raised", forDrivers(o, "⬆️ KHÁCH TĂNG GIÁ"), o.id);
  });
}

export function notifyAssigned(orderId: string) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (!o || o.status !== "DRIVER_ASSIGNED") return;
    const deadline = o.paymentDeadline ? ` trước ${formatDateTime(o.paymentDeadline).slice(-5)}` : "";
    await sendAll(
      [customerOf(o)],
      "assigned",
      [
        `Đã có tài xế nhận chuyến ${o.code} (${route(o)}).`,
        `Xe: ${VEHICLE_LABELS[o.vehicleType]} ${vehicleLine(o)}`,
        `Vui lòng chọn cọc hoặc thanh toán toàn bộ và chuyển khoản${deadline} để giữ chuyến:`,
        trackingUrl(o),
      ].join("\n"),
      o.id,
    );
    await tellAdmins("assigned", `${o.driver?.fullName ?? "Tài xế"} đã nhận đơn ${o.code} (${route(o)}). Chờ khách chuyển khoản.`, orderPath(o), { orderId: o.id });
  });
}

/** Có người xin nhận đơn (Zalo hoặc Telegram): báo admin vào duyệt. */
export function notifyDriverRequest(requestId: string) {
  queueNotify(async () => {
    const r = await db.query.driverRequests.findFirst({ where: eq(schema.driverRequests.id, requestId), with: { driver: true } });
    const o = r && (await loadOrder({ id: r.orderId }));
    if (!r || !o || r.status !== "PENDING" || o.status !== "PENDING_DRIVER") return;
    const who = r.driver ? `${r.driver.fullName} · ${formatPhone(r.driver.phone)} (tài xế HTX)` : `Tài xế chưa có tài khoản: ${r.info ?? "chưa gửi thông tin"}`;
    await tellAdmins("driver_request", `Xin nhận đơn ${o.code} (${route(o)}, ${formatTripTime(o)}).\n${who}`, orderPath(o), {
      orderId: o.id,
      linkLabel: "Duyệt tại:",
      groupText: `Đơn ${o.code}: ${route(o)} · ${formatTripTime(o)}\n${VEHICLE_LABELS[o.vehicleType]} · tài xế nhận ${formatVnd(o.driverNetIncome)}\n${who}`,
      action: { type: "request", id: r.id, rows: requestButtons(r.id, Boolean(r.driver)) },
    });
  });
}

/** Đơn vừa có tài xế: báo kết quả cho những người đã xin nhận đơn (cập nhật từ thời điểm `since`). */
export function notifyRequestsDecided(orderId: string, since: Date, adminId?: string) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (!o) return;
    const rows = await db.query.driverRequests.findMany({
      where: and(
        eq(schema.driverRequests.orderId, orderId),
        inArray(schema.driverRequests.status, ["APPROVED", "CLOSED"]),
        gte(schema.driverRequests.updatedAt, since),
      ),
    });
    const admin = adminId ? await db.query.users.findFirst({ where: eq(schema.users.id, adminId), columns: { name: true } }) : null;
    const taken = `${o.driver?.fullName ?? "tài xế"}${o.vehicle ? ` · ${o.vehicle.licensePlate}` : ""}`;
    const by = admin ? `${admin.name} đã duyệt` : "Đã giao đơn";
    const idsOf = (status: string) => rows.filter((r) => r.status === status).map((r) => r.id);
    await Promise.all([
      closeDriverPosts(orderId, "✅ Đã có tài xế nhận"),
      closeGroupMessages("request", idsOf("APPROVED"), "approved", `✅ ${by} lúc ${formatTime(new Date())}: ${taken}`),
      closeGroupMessages("request", idsOf("CLOSED"), "closed", `☑️ Đơn đã giao cho người khác: ${taken}`),
    ]);
    for (const r of rows) {
      await sendAll(
        [{ type: "DRIVER", id: r.driverId, zaloUserId: r.zaloUserId, telegramUserId: r.telegramUserId }],
        "request_decided",
        r.status === "APPROVED"
          ? `HTX đã xác nhận bạn chạy chuyến ${o.code} (${route(o)}, ${formatTripTime(o)}).${o.status === "DRIVER_ASSIGNED" ? " Đang chờ khách thanh toán, HTX sẽ báo khi chuyến chốt." : ""}\nXem chuyến: ${appUrl()}/tai-xe?tab=cua-toi`
          : `Đơn ${o.code} đã giao cho tài xế khác. Cảm ơn bạn đã đăng ký. Xem đơn khác: ${appUrl()}/tai-xe`,
        o.id,
      );
    }
  });
}

/** Admin từ chối một yêu cầu nhận đơn. */
export function notifyRequestRejected(requestId: string, adminName: string) {
  queueNotify(async () => {
    const r = await db.query.driverRequests.findFirst({ where: eq(schema.driverRequests.id, requestId), with: { order: { columns: { code: true } } } });
    if (!r) return;
    await closeGroupMessages("request", [r.id], "rejected", `❌ ${adminName} đã từ chối lúc ${formatTime(new Date())}`);
    const { hotline } = await getSetting("company");
    // Bot Telegram không chuyển tin nhắn cho nhân viên như Zalo OA.
    const contact = r.zaloUserId ? "bạn nhắn tại đây" : hotline ? `gọi hotline ${hotline}` : "liên hệ HTX";
    await sendAll(
      [{ type: "DRIVER", id: r.driverId, zaloUserId: r.zaloUserId, telegramUserId: r.telegramUserId }],
      "request_decided",
      `HTX chưa xác nhận bạn cho đơn ${r.order.code}. Cần trao đổi thêm, ${contact}. Xem đơn khác: ${appUrl()}/tai-xe`,
      r.orderId,
    );
  });
}

/** Khách đặt chuyến xe rỗng: báo tài xế đã đăng chuyến và admin; khách (nếu đặt qua Zalo) nhận link thanh toán. */
export function notifyEmptyTripBooked(orderId: string) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    // Không cần cọc: chuyến chốt ngay, chỉ cần tin "đã chốt".
    if (o?.status === "CONFIRMED") return sendConfirmed(o, false);
    if (!o || o.status !== "DRIVER_ASSIGNED") return;
    const deadline = o.paymentDeadline ? ` trước ${formatDateTime(o.paymentDeadline).slice(-5)}` : "";
    await sendAll(
      [customerOf(o)],
      "empty_trip_booked",
      [
        `Đã giữ chỗ chuyến ${o.code} (${route(o)}), đón ${formatTripTime(o)}, giá ${formatVnd(o.totalPrice)}.`,
        `Xe: ${VEHICLE_LABELS[o.vehicleType]} ${vehicleLine(o)}`,
        `Vui lòng chọn cọc hoặc thanh toán toàn bộ và chuyển khoản${deadline} để giữ chuyến:`,
        trackingUrl(o),
      ].join("\n"),
      o.id,
    );
    await sendAll(
      [driverOf(o)],
      "empty_trip_booked",
      `Có khách đặt chuyến bạn đã đăng: ${o.code} (${route(o)}), đón ${formatTripTime(o)}, ${o.passengerCount} khách, giá ${formatVnd(o.totalPrice)} (bạn nhận ${formatVnd(o.driverNetIncome)}). Chờ khách chuyển khoản, HTX sẽ báo khi xác nhận.`,
      o.id,
    );
    await tellAdmins(
      "empty_trip_booked",
      `Khách đặt chuyến đã đăng của ${o.driver?.fullName ?? "tài xế"}: ${o.code} (${route(o)}), ${formatVnd(o.totalPrice)}. Chờ khách chuyển khoản.`,
      orderPath(o),
      { orderId: o.id },
    );
  });
}

export function notifyConfirmed(orderId: string, reassigned = false) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (o?.status === "CONFIRMED") await sendConfirmed(o, reassigned);
  });
}

async function sendConfirmed(o: FullOrder, reassigned: boolean) {
  const remaining = o.totalPrice - o.amountPaid;
  // Đơn không cọc: chốt khi có tài xế, HTX chưa nhận tiền nào.
  const unpaid = o.amountPaid === 0;
  await tellGroup(
    unpaid ? "confirmed_no_deposit" : "confirmed",
    reassigned
      ? `Đơn ${o.code} (${route(o)}) đã có tài xế mới: ${o.driver?.fullName ?? ""}. Khách đã trả ${formatVnd(o.amountPaid)} từ trước, chuyến chốt luôn.`
      : unpaid
        ? `Đơn ${o.code} (${route(o)}, ${formatTripTime(o)}) đã chốt với ${o.driver?.fullName ?? "tài xế"}. Không cọc, khách trả tài xế ${formatVnd(remaining)}.`
        : `Đã nhận ${formatVnd(o.amountPaid)} cho đơn ${o.code} (${route(o)}, ${formatTripTime(o)}). Chuyến đã chốt với ${o.driver?.fullName ?? "tài xế"}.`,
    orderPath(o),
  );
  await sendAll(
    [customerOf(o)],
    "confirmed",
    [
      reassigned
        ? `Đã có tài xế mới cho chuyến ${o.code}. Giá và số tiền bạn đã trả giữ nguyên.`
        : unpaid
          ? `Chuyến ${o.code} (${route(o)}) đã có tài xế và được xác nhận. Bạn không cần đặt cọc.`
          : `HTX đã nhận ${formatVnd(o.amountPaid)} cho chuyến ${o.code}. Chuyến đã được xác nhận.`,
      `Tài xế: ${o.driver?.fullName ?? ""} · ${o.driver ? formatPhone(o.driver.phone) : ""}`,
      `Xe: ${vehicleLine(o)}`,
      `Đón: ${formatDateTime(o.pickupTime)} tại ${o.pickupAddress}${returnLine(o)}`,
      remaining > 0 ? `${unpaid ? "Trả tài xế" : "Còn lại"} ${formatVnd(remaining)}${unpaid ? "" : " trả tài xế"} khi kết thúc chuyến.` : "Bạn đã thanh toán đủ.",
      `Hợp đồng và chi tiết: ${trackingUrl(o)}`,
    ].join("\n"),
    o.id,
  );
  await sendAll(
    [driverOf(o)],
    "confirmed",
    [
      unpaid ? `Chuyến ${o.code} (${route(o)}) đã chốt với bạn. Khách không cọc.` : `Khách đã thanh toán chuyến ${o.code}. Chuyến đã chốt.`,
      `Khách: ${o.customer.fullName} · ${formatPhone(o.customer.phone)}`,
      `Đón: ${formatDateTime(o.pickupTime)} tại ${o.pickupAddress}${returnLine(o)}`,
      `Trả: ${o.dropoffAddress}`,
      remaining > 0 ? `Thu của khách khi xong chuyến: ${formatVnd(remaining)}` : "Khách đã trả toàn bộ cho HTX.",
      unpaid && `Phí HTX ${formatVnd(o.platformFee)} ghi vào công nợ khi chuyến hoàn thành.`,
      `${appUrl()}/tai-xe?tab=cua-toi`,
    ]
      .filter(Boolean)
      .join("\n"),
    o.id,
  );
}

/** Tài xế bỏ chuyến: báo khách, báo tài xế cũ (kèm phí huỷ), mở lại đơn cho tài xế khác và báo admin. */
export function notifyReleased(orderId: string, prevDriverId: string, penalty: number) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (!o || o.status !== "PENDING_DRIVER") return;
    await sendAll(
      [customerOf(o)],
      "released",
      [
        `Tài xế trước không chạy được chuyến ${o.code}. HTX đang tìm tài xế khác cho bạn.`,
        o.amountPaid > 0
          ? `Giá và ${formatVnd(o.amountPaid)} bạn đã trả giữ nguyên. Nếu không muốn chờ, bạn có thể huỷ và được hoàn toàn bộ.`
          : "Bạn chưa cần trả tiền.",
        trackingUrl(o),
      ].join("\n"),
      o.id,
    );
    const prev = await db.query.drivers.findFirst({ where: eq(schema.drivers.id, prevDriverId) });
    if (prev) {
      await sendAll(
        [{ type: "DRIVER", ...pickIds(prev) }],
        "driver_withdrew",
        `Bạn đã rời chuyến ${o.code} (${route(o)}, ${formatTripTime(o)}).${penalty > 0 ? ` Ghi nợ phí huỷ ${formatVnd(penalty)}.` : ""}`,
        o.id,
      );
    }
    const others = (await activeDrivers()).filter((d) => d.id !== prevDriverId);
    await postToDrivers(o, "🔁 ĐƠN MỞ LẠI");
    await sendAll(others, "reopened", forDrivers(o, "🔁 ĐƠN MỞ LẠI"), o.id);
    await tellAdmins(
      "driver_withdrew",
      `${prev?.fullName ?? "Tài xế"} bỏ chuyến ${o.code} (${route(o)}, ${formatTripTime(o)}). Đơn mở lại${o.amountPaid > 0 ? `, khách đã trả ${formatVnd(o.amountPaid)}` : ""}.`,
      orderPath(o),
      { orderId: o.id },
    );
  });
}

export function notifyCancelled(orderId: string, driverId: string | null) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (!o || o.status !== "CANCELLED") return;
    const waiting = await db
      .update(schema.driverRequests)
      .set({ status: "CLOSED" })
      .where(and(eq(schema.driverRequests.orderId, o.id), eq(schema.driverRequests.status, "PENDING")))
      .returning();
    await Promise.all([
      closeDriverPosts(o.id, "🚫 Đơn đã huỷ"),
      closeGroupMessages("request", waiting.map((r) => r.id), "closed", "🚫 Đơn đã huỷ"),
    ]);
    for (const r of waiting) {
      await sendAll([{ type: "DRIVER", id: r.driverId, zaloUserId: r.zaloUserId, telegramUserId: r.telegramUserId }], "request_decided", `Đơn ${o.code} đã huỷ nên không cần tài xế nữa. Xem đơn khác: ${appUrl()}/tai-xe`, o.id);
    }
    const reason = o.cancelReason ? `Lý do: ${o.cancelReason}` : "";
    await sendAll(
      [customerOf(o)],
      "cancelled",
      [
        `Chuyến ${o.code} (${route(o)}) đã huỷ.`,
        reason,
        o.refundAmount > 0 ? `HTX sẽ hoàn ${formatVnd(o.refundAmount)}. Vui lòng nhập số tài khoản nhận tiền tại: ${trackingUrl(o)}` : "",
        o.forfeitAmount > 0 ? `Theo chính sách huỷ trong ${(await getSetting("booking_rules")).freeCancelHours} giờ trước giờ đón, HTX giữ lại ${formatVnd(o.forfeitAmount)} tiền cọc.` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      o.id,
    );
    if (driverId && o.driver?.id === driverId) {
      await sendAll([driverOf(o)], "cancelled", `Chuyến ${o.code} (${route(o)}, ${formatTripTime(o)}) đã huỷ. ${reason}`, o.id);
    }
    if (o.cancelledBy !== "ADMIN") {
      await tellAdmins(
        "cancelled",
        `Đơn ${o.code} đã huỷ (${o.cancelledBy === "CUSTOMER" ? "khách huỷ" : "hệ thống"}). ${reason}${o.refundAmount > 0 ? `\nCần hoàn cho khách ${formatVnd(o.refundAmount)}.` : ""}${o.forfeitAmount > 0 ? `\nHTX giữ ${formatVnd(o.forfeitAmount)} cọc.` : ""}`,
        orderPath(o),
        { orderId: o.id },
      );
    }
  });
}

/** Lời mời đánh giá: bot gửi qua Zalo, hoặc admin sao chép gửi tay cho khách chưa liên kết. */
export const reviewInviteText = (o: { code: string; trackingToken: string; locale: string }) =>
  o.locale === "en"
    ? `Thank you for travelling with us (trip ${o.code}). How was it? Your review takes less than a minute: ${trackingUrl(o)}#danh-gia`
    : `Cảm ơn bạn đã đi chuyến ${o.code} cùng HTX. Bạn dành một phút đánh giá chuyến đi giúp HTX nhé: ${trackingUrl(o)}#danh-gia`;

export function notifyCompleted(orderId: string) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (o) await sendAll([customerOf(o)], "review_invite", reviewInviteText(o), o.id);
  });
}

export function notifyReview(orderId: string) {
  queueNotify(async () => {
    const [o, r] = await Promise.all([loadOrder({ id: orderId }), db.query.reviews.findFirst({ where: eq(schema.reviews.orderId, orderId) })]);
    if (!o || !r) return;
    await tellAdmins(
      "review",
      [
        `Đơn ${o.code} (${route(o)}): ${r.rating}/5 sao${o.driver ? ` · tài xế ${o.driver.fullName}` : ""}.`,
        r.comment,
        r.rating <= 2 && "Khách chưa hài lòng, nên gọi lại sớm.",
        r.comment && r.allowPublic && "Khách cho đăng nhận xét, chờ duyệt.",
      ]
        .filter(Boolean)
        .join("\n"),
      "/admin/danh-gia",
      { orderId: o.id },
    );
  });
}

export function notifyRefunded(orderId: string) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (!o) return;
    await sendAll(
      [customerOf(o)],
      "refunded",
      `HTX đã chuyển hoàn ${formatVnd(o.refundedAmount)} cho chuyến ${o.code}${o.refundAccount ? ` vào tài khoản ${o.refundAccount.bankName} ${o.refundAccount.accountNumber}` : ""}. Cảm ơn bạn.`,
      o.id,
    );
  });
}

export function notifyRefundAccount(orderId: string) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (!o?.refundAccount) return;
    await tellAdmins(
      "refund_account",
      `Khách đơn ${o.code} đã gửi tài khoản nhận hoàn ${formatVnd(o.refundAmount - o.refundedAmount)}: ${o.refundAccount.bankName} ${o.refundAccount.accountNumber} (${o.refundAccount.accountName}).`,
      orderPath(o),
      {
        orderId: o.id,
        // Không đưa số tài khoản của khách vào nhóm chat.
        groupText: `Đơn ${o.code}: cần hoàn ${formatVnd(o.refundAmount - o.refundedAmount)}. Xem tài khoản nhận tiền trong trang quản trị.`,
      },
    );
  });
}

/** Khách chuyển chưa đủ số cần thanh toán. */
export function notifyPaymentShort(orderId: string, received: number, shortBy: number) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (!o) return;
    await sendAll(
      [customerOf(o)],
      "payment_short",
      `HTX đã nhận ${formatVnd(received)} cho chuyến ${o.code}, còn thiếu ${formatVnd(shortBy)}. Vui lòng chuyển nốt (nội dung ${o.code}) để giữ chuyến: ${trackingUrl(o)}`,
      o.id,
    );
    await tellAdmins(
      "payment_short",
      `Đơn ${o.code}: khách chuyển ${formatVnd(received)}, còn thiếu ${formatVnd(shortBy)}.`,
      orderPath(o),
      { orderId: o.id },
    );
  });
}

/** Khách chuyển dư, hoặc chuyển vào đơn đã huỷ: HTX cần hoàn. */
export function notifyPaymentToRefund(orderId: string, received: number) {
  queueNotify(async () => {
    const o = await loadOrder({ id: orderId });
    if (!o) return;
    const left = o.refundAmount - o.refundedAmount;
    if (left <= 0) return;
    const why = o.status === "CANCELLED" ? "đơn đã huỷ" : "chuyển dư so với số cần thanh toán";
    await sendAll(
      [customerOf(o)],
      "payment_refund",
      `HTX đã nhận ${formatVnd(received)} cho chuyến ${o.code} (${why}). HTX sẽ hoàn cho bạn ${formatVnd(left)}. Vui lòng nhập số tài khoản nhận tiền tại: ${trackingUrl(o)}`,
      o.id,
    );
    await tellAdmins(
      "payment_refund",
      `Đơn ${o.code}: khách chuyển ${formatVnd(received)} (${why}). Cần hoàn ${formatVnd(left)}.`,
      orderPath(o),
      { orderId: o.id },
    );
  });
}

/** Khách ở khung chat website cần nhân viên, hoặc nhắn tiếp khi nhân viên đã tiếp nhận. `waiting`: chưa ai tiếp nhận. */
export function notifyChat(conversationId: string, text: string, waiting: boolean) {
  queueNotify(async () => {
    await tellAdmins("chat_handoff", text.slice(0, 500), `/admin/chat/${conversationId}`, {
      linkLabel: "Trả lời tại:",
      action: waiting ? { type: "chat", id: conversationId, rows: chatButtons(conversationId) } : undefined,
    });
  });
}

/** Tiền vào tài khoản HTX nhưng nội dung không có mã đơn. */
export function notifyBankUnmatched(amount: number, content: string) {
  queueNotify(async () => {
    await tellAdmins("bank_unmatched", `Tiền vào ${formatVnd(amount)} chưa khớp đơn nào. Nội dung: "${content.slice(0, 120)}".`, "/admin/thanh-toan", {
      linkLabel: "Gán đơn tại",
    });
  });
}

// ---------- Nhắc định kỳ (cron) ----------

/**
 * - Đơn chờ quá N phút chưa có tài xế: nhắc khách tăng giá, báo admin (một lần mỗi đơn).
 * - Chuyến đã chốt, còn dưới 24 giờ tới giờ đón: nhắc khách và tài xế.
 * - Tài xế/admin sắp hết 7 ngày kể từ lần nhắn OA cuối: nhắc nhắn lại để không lỡ đơn.
 */
export async function runZaloReminders() {
  const [zalo, telegram] = await Promise.all([getZalo(), getTelegram()]);
  if (!zaloReady(zalo) && !telegram.botToken) return { remind: 0, trip: 0, keepalive: 0 };
  const rules = await getSetting("booking_rules");
  const now = Date.now();

  const due = await db
    .update(schema.orders)
    .set({ remindedAt: new Date(now) })
    .where(
      and(
        eq(schema.orders.status, "PENDING_DRIVER"),
        isNull(schema.orders.remindedAt),
        lt(schema.orders.createdAt, new Date(now - rules.noDriverRemindMinutes * 60_000)),
        gt(schema.orders.pickupTime, new Date(now)),
      ),
    )
    .returning({ id: schema.orders.id });
  for (const { id } of due) {
    const o = await loadOrder({ id });
    if (!o) continue;
    const minutes = Math.round((now - o.createdAt.getTime()) / 60_000);
    await sendAll(
      [customerOf(o)],
      "remind_raise",
      [
        `Chuyến ${o.code} (${route(o)}) đã chờ ${minutes} phút nhưng chưa có tài xế nhận ở giá ${formatVnd(o.totalPrice)}.`,
        o.totalPrice < o.referencePrice
          ? `Giá tham khảo là ${formatVnd(o.referencePrice)}. Tăng giá sẽ dễ có tài xế hơn:`
          : maxDiscountOf(rules) > 0
            ? "Bạn có thể tăng giá để tài xế nhận nhanh hơn:"
            : "HTX vẫn đang tìm tài xế cho bạn. Theo dõi đơn:",
        trackingUrl(o),
      ].join("\n"),
      o.id,
    );
    await tellAdmins("no_driver", `Đơn ${o.code} (${route(o)}, ${formatTripTime(o)}) chờ ${minutes} phút chưa có tài xế.`, orderPath(o), { orderId: o.id });
  }

  const trips = await db
    .update(schema.orders)
    .set({ tripRemindedAt: new Date(now) })
    .where(
      and(
        eq(schema.orders.status, "CONFIRMED"),
        isNull(schema.orders.tripRemindedAt),
        gt(schema.orders.pickupTime, new Date(now)),
        lte(schema.orders.pickupTime, new Date(now + 24 * 3600_000)),
        // Vừa xác nhận xong thì khách đã nhận đủ thông tin, không nhắc ngay.
        lt(schema.orders.confirmedAt, new Date(now - 2 * 3600_000)),
      ),
    )
    .returning({ id: schema.orders.id });
  for (const { id } of trips) {
    const o = await loadOrder({ id });
    if (!o) continue;
    await sendAll(
      [customerOf(o)],
      "trip_reminder",
      `Nhắc chuyến ${o.code}: đón lúc ${formatDateTime(o.pickupTime)} tại ${o.pickupAddress}${returnLine(o)}.\nTài xế ${o.driver?.fullName ?? ""} · ${o.driver ? formatPhone(o.driver.phone) : ""} · xe ${vehicleLine(o)}.\n${trackingUrl(o)}`,
      o.id,
    );
    await sendAll(
      [driverOf(o)],
      "trip_reminder",
      `Nhắc chuyến ${o.code}: đón lúc ${formatDateTime(o.pickupTime)} tại ${o.pickupAddress}${returnLine(o)}.\nKhách ${o.customer.fullName} · ${formatPhone(o.customer.phone)}.`,
      o.id,
    );
  }

  // Khứ hồi: nhắc thêm trước giờ về (xe đang ở nơi đến, khách cần hẹn điểm đón).
  const returns = await db
    .update(schema.orders)
    .set({ returnRemindedAt: new Date(now) })
    .where(
      and(
        inArray(schema.orders.status, ["CONFIRMED", "IN_PROGRESS"]),
        isNull(schema.orders.returnRemindedAt),
        lt(schema.orders.pickupTime, new Date(now)),
        gt(schema.orders.returnTime, new Date(now)),
        lte(schema.orders.returnTime, new Date(now + 12 * 3600_000)),
      ),
    )
    .returning({ id: schema.orders.id });
  for (const { id } of returns) {
    const o = await loadOrder({ id });
    if (!o?.returnTime) continue;
    const text = `Nhắc chiều về chuyến ${o.code} (${o.destinationZone.name} → ${o.originZone.name}): ${formatDateTime(o.returnTime)}, đón tại ${o.dropoffAddress}.`;
    await sendAll(
      [customerOf(o)],
      "trip_reminder",
      `${text}\nTài xế ${o.driver?.fullName ?? ""} · ${o.driver ? formatPhone(o.driver.phone) : ""} · xe ${vehicleLine(o)}.\n${trackingUrl(o)}`,
      o.id,
    );
    await sendAll([driverOf(o)], "trip_reminder", `${text}\nKhách ${o.customer.fullName} · ${formatPhone(o.customer.phone)}.`, o.id);
  }

  return { remind: due.length, trip: trips.length, returnTrip: returns.length, keepalive: zaloReady(zalo) ? await keepAlive(now) : 0 };
}

/** Một lần cho mỗi đợt im lặng: tài xế/admin đã 6 ngày chưa nhắn OA. */
async function keepAlive(now: number) {
  const recipients = [...(await activeDrivers()), ...(await admins())];
  if (!recipients.length) return 0;
  const contacts = await db.query.zaloContacts.findMany({
    where: and(
      inArray(schema.zaloContacts.zaloUserId, recipients.map((r) => r.zaloUserId)),
      lt(schema.zaloContacts.lastInteractionAt, new Date(now - 6 * 86400_000)),
      gt(schema.zaloContacts.lastInteractionAt, new Date(now - ZALO_WINDOW_MS + 3600_000)),
    ),
  });
  let sent = 0;
  for (const c of contacts) {
    const already = await db.query.zaloMessages.findFirst({
      where: and(
        eq(schema.zaloMessages.zaloUserId, c.zaloUserId),
        eq(schema.zaloMessages.kind, "keepalive"),
        gt(schema.zaloMessages.createdAt, c.lastInteractionAt!),
      ),
      orderBy: [desc(schema.zaloMessages.createdAt)],
    });
    if (already) continue;
    const r = recipients.find((x) => x.zaloUserId === c.zaloUserId)!;
    await deliver(
      r,
      "keepalive",
      "Zalo chỉ cho phép OA nhắn bạn trong 7 ngày kể từ tin nhắn cuối của bạn. Nhắn DON (hoặc bất kỳ) để tiếp tục nhận báo đơn mới.",
    );
    sent++;
  }
  return sent;
}
