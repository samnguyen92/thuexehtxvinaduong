import "server-only";
import { and, asc, eq, gt, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { ORDER_STATUS_LABELS, VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { loadOrder } from "@/lib/orders";
import { maxDiscountOf } from "@/lib/pricing";
import { getSetting } from "@/lib/settings";
import { formatDateTime } from "@/lib/time";
import { recordAiError, runBookingAgent } from "@/lib/ai/booking-agent";
import { getDisplayName, type ZaloEvent } from "./client";
import { handleDriverRequest } from "./driver-requests";
import { findLinkCode } from "./link";
import { customerLinkedText, deliver, trackingUrl } from "./notify";

const appUrl = () => process.env.APP_URL ?? "";

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .trim()
    .toUpperCase();

/** Xử lý một sự kiện webhook Zalo OA. */
export async function handleZaloEvent(e: ZaloEvent) {
  const userId = e.sender?.id ?? e.follower?.id;
  const name = e.event_name ?? "";
  if (!userId) return;

  // Chống xử lý trùng khi Zalo gửi lại webhook.
  const eventId = e.message?.msg_id ?? `${name}:${userId}:${e.timestamp ?? ""}`;
  const [fresh] = await db
    .insert(schema.webhookEvents)
    .values({ eventId: `zalo:${eventId}`, source: "zalo" })
    .onConflictDoNothing()
    .returning({ eventId: schema.webhookEvents.eventId });
  if (!fresh) return;

  if (name === "unfollow") {
    await db.update(schema.zaloContacts).set({ followed: false }).where(eq(schema.zaloContacts.zaloUserId, userId));
    return;
  }
  // Chỉ những sự kiện người dùng chủ động mới mở lại khung 7 ngày được nhắn.
  if (name !== "follow" && !name.startsWith("user_send_")) return;

  const now = new Date();
  const existing = await db.query.zaloContacts.findFirst({ where: eq(schema.zaloContacts.zaloUserId, userId) });
  await db
    .insert(schema.zaloContacts)
    .values({
      zaloUserId: userId,
      lastInteractionAt: now,
      followed: name === "follow" ? true : (existing?.followed ?? false),
      displayName: existing?.displayName ?? (await getDisplayName(userId)) ?? null,
    })
    .onConflictDoUpdate({
      target: schema.zaloContacts.zaloUserId,
      set: { lastInteractionAt: now, ...(name === "follow" ? { followed: true } : {}) },
    });

  const reply = (kind: string, text: string, orderId: string | null = null) =>
    deliver({ type: "ORDER", id: null, zaloUserId: userId }, kind, text, orderId);

  if (name === "follow") {
    await reply("reply", await helpText());
    return;
  }
  if (name !== "user_send_text") return;
  const text = e.message?.text ?? "";

  // 1. Gửi mã liên kết.
  const link = await findLinkCode(text);
  if (link) {
    await linkTarget(link.targetType, link.targetId, userId);
    return;
  }

  // 2. Tài xế nhắn DON: danh sách đơn đang chờ.
  const driver = await db.query.drivers.findFirst({ where: eq(schema.drivers.zaloUserId, userId) });
  if (driver && /^(DON|DON MOI|XEM DON)$/.test(plain(text))) {
    await deliver({ type: "DRIVER", id: driver.id, zaloUserId: userId }, "reply", await openOrdersText());
    return;
  }

  // 3. Tài xế (có hoặc chưa có tài khoản) xin nhận đơn: "NHAN TX...", rồi gửi thông tin liên hệ.
  if (await handleDriverRequest({ userId, driver: driver ?? null, text, plainText: plain(text) })) return;

  // 4. Khách nhắn mã đơn đã liên kết: báo trạng thái.
  const code = plain(text).match(/TX\d{9}/)?.[0];
  if (code) {
    const order = await loadOrder({ code });
    if (order && order.zaloUserId === userId) {
      await reply(
        "reply",
        `Đơn ${order.code}: ${ORDER_STATUS_LABELS[order.status]}.\n${order.originZone.name} → ${order.destinationZone.name}, ${formatDateTime(order.pickupTime)}.\n${trackingUrl(order)}`,
        order.id,
      );
      return;
    }
  }

  // 5. Khách nhắn tự do: AI đặt xe trả lời (nếu bật). Tài xế/admin không qua AI.
  const admin = driver ? null : await db.query.users.findFirst({ where: eq(schema.users.zaloUserId, userId), columns: { id: true } });
  if (!driver && !admin) {
    const ai = await getSetting("ai");
    if (ai.enabled && ai.apiKey) {
      try {
        const contact = await db.query.zaloContacts.findFirst({ where: eq(schema.zaloContacts.zaloUserId, userId) });
        const res = await runBookingAgent(userId, text, { displayName: contact?.displayName });
        await reply("ai_reply", res.reply, res.orderId);
      } catch (err) {
        console.error("[ai] Lỗi trả lời Zalo:", err);
        await recordAiError(err);
        await reply("reply", await helpText());
      }
      return;
    }
  }

  // 6. Không bật AI: người lần đầu nhắn nhận hướng dẫn. Những tin sau để nhân viên trả lời trên OA.
  if (!existing && !driver) await reply("reply", await helpText());
}

async function linkTarget(type: string, targetId: string, userId: string) {
  if (type === "ORDER") {
    await db.update(schema.orders).set({ zaloUserId: userId }).where(eq(schema.orders.id, targetId));
    const o = await loadOrder({ id: targetId });
    if (o) await deliver({ type: "ORDER", id: o.id, zaloUserId: userId }, "linked", customerLinkedText(o), o.id);
    return;
  }
  if (type === "DRIVER") {
    // Một Zalo chỉ gắn với một tài xế.
    await db.transaction(async (tx) => {
      await tx.update(schema.drivers).set({ zaloUserId: null }).where(and(eq(schema.drivers.zaloUserId, userId), ne(schema.drivers.id, targetId)));
      await tx.update(schema.drivers).set({ zaloUserId: userId }).where(eq(schema.drivers.id, targetId));
    });
    const d = await db.query.drivers.findFirst({ where: eq(schema.drivers.id, targetId), columns: { fullName: true } });
    await deliver(
      { type: "DRIVER", id: targetId, zaloUserId: userId },
      "linked",
      [
        `Đã liên kết Zalo với tài xế ${d?.fullName ?? ""}. Từ giờ bạn nhận báo đơn mới tại đây.`,
        "Nhắn DON để xem các đơn đang chờ.",
        "Lưu ý: Zalo chỉ cho OA nhắn bạn trong 7 ngày kể từ tin nhắn cuối của bạn. Hãy nhắn DON ít nhất mỗi tuần một lần.",
        `Nhận đơn: ${appUrl()}/tai-xe`,
      ].join("\n"),
    );
    return;
  }
  if (type === "ADMIN") {
    await db.transaction(async (tx) => {
      await tx.update(schema.users).set({ zaloUserId: null }).where(and(eq(schema.users.zaloUserId, userId), ne(schema.users.id, targetId)));
      await tx.update(schema.users).set({ zaloUserId: userId }).where(eq(schema.users.id, targetId));
    });
    await deliver(
      { type: "ADMIN", id: targetId, zaloUserId: userId },
      "linked",
      "Đã liên kết Zalo với tài khoản quản trị. Bạn sẽ nhận báo đơn mới, đơn có tài xế nhận, đơn chờ lâu và đơn bị huỷ.",
    );
  }
}

async function openOrdersText() {
  const list = await db.query.orders.findMany({
    where: and(eq(schema.orders.status, "PENDING_DRIVER"), gt(schema.orders.pickupTime, new Date())),
    orderBy: [asc(schema.orders.pickupTime)],
    limit: 5,
    with: { originZone: true, destinationZone: true },
  });
  if (!list.length) return `Hiện chưa có đơn nào đang chờ. Bạn sẽ được báo ngay khi có đơn mới.`;
  return [
    `${list.length} đơn đang chờ tài xế:`,
    ...list.map(
      (o) =>
        `• ${o.code}: ${o.originZone.name} → ${o.destinationZone.name}, ${formatDateTime(o.pickupTime)}, ${VEHICLE_LABELS[o.vehicleType]}, tài xế nhận ${formatVnd(o.driverNetIncome)}`,
    ),
    `Nhận đơn: ${appUrl()}/tai-xe`,
  ].join("\n");
}

async function helpText() {
  const [company, rules] = await Promise.all([getSetting("company"), getSetting("booking_rules")]);
  return [
    `Chào bạn, đây là kênh đặt xe đường dài của ${company.shortName}.`,
    `Đặt xe${maxDiscountOf(rules) > 0 ? ", tự trả giá" : ", xem giá ngay"}: ${appUrl()}`,
    `Tài xế HTX đăng nhập nhận đơn: ${appUrl()}/tai-xe`,
    "Đã đặt xe? Gửi mã liên kết hiện trên trang theo dõi đơn để nhận thông báo tại đây.",
    company.hotline ? `Hotline: ${company.hotline}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
