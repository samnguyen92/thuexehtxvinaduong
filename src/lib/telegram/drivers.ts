import "server-only";
import { and, asc, eq, gt, isNull, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { openDriverRequest, type DriverRequestOutcome } from "@/lib/driver-requests";
import { VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { getSetting } from "@/lib/settings";
import { formatDateTime } from "@/lib/time";
import { notifyDriverRequest } from "@/lib/zalo/notify";
import { claimButton } from "./buttons";
import { answerCallback, answerWithLink, askPhone, displayName, escapeHtml, sendAndHidePhoneButton, sendHtml, type TelegramUpdate, type TelegramUser } from "./client";
import { CLAIM_START, DRIVER_START, driverClaimUrl } from "./link";

/**
 * Tài xế trên Telegram: bấm Nhận đơn trong nhóm, chia sẻ số điện thoại để liên kết, xem đơn đang chờ.
 * Xin nhận đơn luôn chờ HTX duyệt. Không lộ địa chỉ, ghi chú hay thông tin khách trước khi chuyến chốt.
 */

type Message = NonNullable<TelegramUpdate["message"]>;
type Callback = NonNullable<TelegramUpdate["callback_query"]>;

const r = schema.driverRequests;
const appUrl = () => process.env.APP_URL ?? "";
const LOCKED = "Tài khoản tài xế của bạn đang tạm khoá. Vui lòng liên hệ admin HTX.";

const findDriver = (telegramUserId: string) =>
  db.query.drivers.findFirst({ where: eq(schema.drivers.telegramUserId, telegramUserId), columns: { id: true, status: true, fullName: true } });

async function callHtx() {
  const { hotline } = await getSetting("company");
  return hotline ? `gọi hotline ${hotline}` : "liên hệ HTX";
}

/** Câu trả lời (văn bản thường) cho một lượt xin nhận đơn của người đã đủ thông tin; báo admin nếu là yêu cầu mới. */
async function outcomeText(res: DriverRequestOutcome) {
  switch (res.state) {
    case "suspended":
      return LOCKED;
    case "gone":
      return "Đơn này không còn chờ tài xế.";
    case "rejected":
      return `HTX chưa xác nhận bạn cho đơn ${res.order.code}. Cần trao đổi thêm, ${await callHtx()}.`;
    case "limit":
      return `Bạn đang xin nhận ${res.open} đơn. Chờ HTX trả lời rồi đăng ký thêm.`;
    default:
      if (res.isNew) notifyDriverRequest(res.requestId);
      return res.isNew
        ? `Đã gửi HTX yêu cầu nhận đơn ${res.order.code}. Đơn chưa giữ cho bạn đến khi HTX duyệt, bot sẽ nhắn riêng kết quả.`
        : `Bạn đã xin nhận đơn ${res.order.code} rồi. Chờ HTX duyệt.`;
  }
}

/** Nút Nhận đơn. Người chưa liên kết được đưa sang chat riêng với bot để chia sẻ số điện thoại. */
export async function claimFromButton(token: string, botUsername: string, q: Callback, orderId: string) {
  const telegramUserId = String(q.from.id);
  const driver = await findDriver(telegramUserId);
  if (!driver) {
    const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, orderId), columns: { code: true, status: true } });
    if (order?.status !== "PENDING_DRIVER") return answerCallback(token, q.id, "Đơn này không còn chờ tài xế.", true);
    return answerWithLink(token, q.id, driverClaimUrl(botUsername, order.code));
  }
  return answerCallback(token, q.id, await outcomeText(await openDriverRequest({ telegramUserId }, driver, { id: orderId })), true);
}

/** Tin nhắn riêng của tài xế. Trả false nếu không phải việc của tài xế. */
export async function handleDriverPrivate(token: string, msg: Message): Promise<boolean> {
  if (!msg.from) return false;
  const chatId = String(msg.chat.id);
  const telegramUserId = String(msg.from.id);
  if (msg.contact) {
    await linkByPhone(token, chatId, msg.from, msg.contact);
    return true;
  }
  const text = (msg.text ?? "").trim();
  const start = text.match(/^\/start\s+(\S+)$/)?.[1];
  const orderCode = start?.startsWith(CLAIM_START) ? start.slice(CLAIM_START.length).toUpperCase() : null;
  const wantsLink = start === DRIVER_START || /^\/taixe\b/i.test(text);
  const wantsList = /^\/don\b/i.test(text);
  if (!orderCode && !wantsLink && !wantsList) return false;

  const driver = (await findDriver(telegramUserId)) ?? null;
  if (orderCode) {
    const res = await openDriverRequest({ telegramUserId }, driver, { code: orderCode });
    if (res.state === "need_info") {
      const o = res.order;
      await askPhone(
        token,
        chatId,
        `Bạn muốn nhận đơn <b>${o.code}</b>: ${escapeHtml(`${o.originZone.name} → ${o.destinationZone.name}`)}, ${formatDateTime(o.pickupTime)}.\n\nBấm <b>Chia sẻ số điện thoại</b> bên dưới để HTX biết bạn là ai. Chỉ cần làm một lần.`,
      );
    } else await sendHtml(token, chatId, escapeHtml(await outcomeText(res)));
    return true;
  }
  if (!driver) {
    await askPhone(token, chatId, "Bấm <b>Chia sẻ số điện thoại</b> bên dưới để liên kết với tài khoản tài xế HTX. Dùng đúng số bạn đã đăng ký với HTX.");
    return true;
  }
  if (driver.status === "SUSPENDED") {
    await sendHtml(token, chatId, LOCKED);
    return true;
  }
  if (wantsList) await sendOpenOrders(token, chatId);
  else await sendHtml(token, chatId, `Bạn đã liên kết với tài xế <b>${escapeHtml(driver.fullName)}</b>.\nGửi /don để xem đơn đang chờ.`);
  return true;
}

/** Số điện thoại do Telegram xác thực (người dùng bấm nút chia sẻ số của chính mình). */
async function linkByPhone(token: string, chatId: string, from: TelegramUser, contact: NonNullable<Message["contact"]>) {
  // Danh thiếp của người khác: không chứng minh được số này của người gửi.
  if (contact.user_id !== from.id) {
    await askPhone(token, chatId, "Đây không phải số của Telegram này. Bấm nút <b>Chia sẻ số điện thoại</b> bên dưới, đừng gửi danh thiếp.");
    return;
  }
  const phone = normalizePhone(contact.phone_number);
  if (!phone) {
    await sendAndHidePhoneButton(token, chatId, `Bot chỉ nhận số di động Việt Nam. Vui lòng ${escapeHtml(await callHtx())}.`);
    return;
  }
  const telegramUserId = String(from.id);
  const d = schema.drivers;
  const driver = await db.query.drivers.findFirst({ where: eq(d.phone, phone), columns: { id: true, status: true, fullName: true } });
  if (driver?.status === "SUSPENDED") {
    await sendAndHidePhoneButton(token, chatId, LOCKED);
    return;
  }
  if (driver) {
    // Một Telegram chỉ gắn với một tài xế.
    await db.transaction(async (tx) => {
      await tx.update(d).set({ telegramUserId: null, telegramName: null }).where(and(eq(d.telegramUserId, telegramUserId), ne(d.id, driver.id)));
      await tx.update(d).set({ telegramUserId, telegramName: displayName(from) || null }).where(eq(d.id, driver.id));
    });
  }

  // Những đơn đã bấm nhận trước khi chia sẻ số: giờ đủ thông tin để báo HTX.
  const info = `${displayName(from).slice(0, 100) || "Không rõ tên"}, ${formatPhone(phone)} (số Telegram đã xác thực)`;
  const waiting = await db
    .update(r)
    .set(driver ? { driverId: driver.id } : { info })
    .where(and(eq(r.telegramUserId, telegramUserId), eq(r.status, "PENDING"), isNull(r.info), isNull(r.driverId)))
    .returning({ id: r.id, orderId: r.orderId });
  const codes: string[] = [];
  for (const w of waiting) {
    const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, w.orderId), columns: { code: true, status: true } });
    if (order?.status !== "PENDING_DRIVER") continue;
    codes.push(order.code);
    notifyDriverRequest(w.id);
  }
  const sent = codes.length ? `Đã gửi HTX yêu cầu nhận đơn <b>${codes.join(", ")}</b>. Đơn chưa giữ cho bạn đến khi HTX duyệt.` : "";
  await sendAndHidePhoneButton(
    token,
    chatId,
    (driver
      ? [`✅ Đã liên kết với tài xế <b>${escapeHtml(driver.fullName)}</b>. Bot sẽ nhắn riêng khi HTX duyệt đơn, khách thanh toán và trước giờ đón.`, sent, "Gửi /don để xem đơn đang chờ."]
      : sent
        ? [sent, `Số ${formatPhone(phone)} chưa có trong danh sách tài xế nên HTX sẽ gọi bạn để xác nhận. Cần gấp, ${escapeHtml(await callHtx())}.`]
        : [`Số ${formatPhone(phone)} chưa có trong danh sách tài xế HTX. Vui lòng ${escapeHtml(await callHtx())} để được thêm, rồi gửi lại /taixe.`]
    )
      .filter(Boolean)
      .join("\n\n"),
  );
}

async function sendOpenOrders(token: string, chatId: string) {
  const list = await db.query.orders.findMany({
    where: and(eq(schema.orders.status, "PENDING_DRIVER"), gt(schema.orders.pickupTime, new Date())),
    orderBy: [asc(schema.orders.pickupTime)],
    limit: 8,
    with: { originZone: true, destinationZone: true },
  });
  if (!list.length) {
    await sendHtml(token, chatId, "Hiện chưa có đơn nào đang chờ tài xế.");
    return;
  }
  await sendHtml(
    token,
    chatId,
    [
      `<b>Đơn đang chờ tài xế</b>`,
      ...list.map((o) =>
        escapeHtml(
          `• ${o.code}: ${o.originZone.name} → ${o.destinationZone.name}, ${formatDateTime(o.pickupTime)}, ${VEHICLE_LABELS[o.vehicleType]}, tài xế nhận ${formatVnd(o.driverNetIncome)}`,
        ),
      ),
      `Tất cả đơn: ${appUrl()}/tai-xe`,
    ].join("\n"),
    { keyboard: list.map((o) => [claimButton(o.id, `🙋 Nhận ${o.code}`)]) },
  );
}
