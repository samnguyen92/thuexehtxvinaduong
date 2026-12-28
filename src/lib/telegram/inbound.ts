import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { markChatRead, staffTakeOver } from "@/lib/chat";
import { approveDriverRequest, rejectDriverRequest } from "@/lib/driver-requests";
import { getSetting } from "@/lib/settings";
import { parseButton, rejectButtons, requestButtons, vehicleButtons } from "./buttons";
import {
  answerCallback,
  displayName,
  editKeyboard,
  escapeHtml,
  getTelegram,
  sendHtml,
  type Keyboard,
  type TelegramUpdate,
} from "./client";
import { claimFromButton, handleDriverPrivate } from "./drivers";
import { TELEGRAM_EVENTS, withOpenLink } from "./groups";
import { handleLeadButton, isLeadAction } from "./leads";
import { ADMIN_START, consumeTelegramCode } from "./link";

/** Số xe tối đa hiện thành nút; nhiều hơn thì chọn trong trang quản trị. */
const MAX_VEHICLES = 8;

type Message = NonNullable<TelegramUpdate["message"]>;
type Callback = NonNullable<TelegramUpdate["callback_query"]>;

export async function handleTelegramUpdate(u: TelegramUpdate) {
  const tg = await getTelegram();
  if (!tg.botToken) return;
  // Chống xử lý trùng khi Telegram gửi lại. Mã cập nhật chỉ duy nhất trong từng bot.
  const [fresh] = await db
    .insert(schema.webhookEvents)
    .values({ eventId: `telegram:${tg.botUsername}:${u.update_id}`, source: "telegram" })
    .onConflictDoNothing()
    .returning({ eventId: schema.webhookEvents.eventId });
  if (!fresh) return;

  if (u.callback_query) return handleButton(tg.botToken, tg.botUsername, u.callback_query);
  if (!u.message) return;
  if (u.message.chat.type === "private") return handlePrivate(tg.botToken, u.message);
  return handleGroup(tg.botToken, tg.botUsername, u.message);
}

// ---------- Nhóm: chỉ phản hồi lệnh /lienket ----------

async function handleGroup(token: string, botUsername: string, msg: Message) {
  const cmd = (msg.text ?? "").trim().match(/^\/lienket(?:@(\w+))?(?:\s+(\S+))?/i);
  if (!cmd || (cmd[1] && cmd[1].toLowerCase() !== botUsername.toLowerCase())) return;
  const chatId = String(msg.chat.id);
  const threadId = msg.is_topic_message && msg.message_thread_id ? String(msg.message_thread_id) : "";
  const reply = (html: string) => sendHtml(token, chatId, html, { threadId: threadId || undefined });

  const code = await consumeTelegramCode(["GROUP", "DRIVER_GROUP", "LEAD_GROUP"], (cmd[2] ?? "").toUpperCase());
  if (!code) {
    await reply("❌ Mã liên kết không đúng hoặc đã hết hạn.\nLấy mã mới trong trang quản trị, mục <b>Telegram</b>.");
    return;
  }
  const title = msg.chat.title || "Nhóm Telegram";
  const kind = code.kind === "DRIVER_GROUP" ? ("DRIVER" as const) : code.kind === "LEAD_GROUP" ? ("LEAD" as const) : ("STAFF" as const);
  const events = kind === "STAFF" ? TELEGRAM_EVENTS : [];
  await db
    .insert(schema.telegramGroups)
    .values({ chatId, threadId, title, kind, events })
    .onConflictDoUpdate({
      target: [schema.telegramGroups.chatId, schema.telegramGroups.threadId],
      set: { title, kind, events, enabled: true, lastError: null },
    });
  if (kind === "DRIVER") {
    await reply(
      `✅ Đã liên kết nhóm tài xế <b>${escapeHtml(title)}</b>.\nĐơn mới sẽ đăng vào đây. Muốn chạy đơn nào, bấm <b>Nhận đơn</b> dưới tin; HTX duyệt rồi bot nhắn riêng cho bạn.`,
    );
    return;
  }
  if (kind === "LEAD") {
    await reply(`✅ Đã liên kết nhóm liên hệ khách <b>${escapeHtml(title)}</b>.\nKhách tiềm năng sẽ báo vào đây. Bấm <b>Tôi liên hệ</b> trước khi nhắn khách để không ai nhắn trùng.`);
    return;
  }
  await reply(`✅ Đã liên kết nhóm <b>${escapeHtml(title)}</b>.\nTừ giờ đơn mới, tài xế xin nhận đơn và khách cần hỗ trợ sẽ báo vào đây.`);
}

// ---------- Chat riêng ----------

async function handlePrivate(token: string, msg: Message) {
  if (!msg.from) return;
  const chatId = String(msg.chat.id);
  const start = (msg.text ?? "").trim().match(/^\/start\s+(\S+)$/)?.[1];
  if (start?.startsWith(ADMIN_START)) {
    const code = await consumeTelegramCode(["ADMIN"], start.slice(ADMIN_START.length));
    const user = code?.targetId
      ? await db.query.users.findFirst({ where: and(eq(schema.users.id, code.targetId), eq(schema.users.active, true)), columns: { id: true, name: true } })
      : null;
    if (!user) {
      await sendHtml(token, chatId, "❌ Đường dẫn liên kết không đúng hoặc đã hết hạn. Lấy đường dẫn mới trong trang quản trị, mục <b>Telegram</b>.");
      return;
    }
    const telegramUserId = String(msg.from.id);
    // Một Telegram chỉ gắn với một tài khoản quản trị.
    await db.transaction(async (tx) => {
      await tx.update(schema.users).set({ telegramUserId: null, telegramName: null }).where(eq(schema.users.telegramUserId, telegramUserId));
      await tx.update(schema.users).set({ telegramUserId, telegramName: displayName(msg.from!) || null }).where(eq(schema.users.id, user.id));
    });
    await sendHtml(token, chatId, `✅ Đã liên kết với tài khoản quản trị <b>${escapeHtml(user.name)}</b>.\nBạn bấm được các nút Duyệt, Từ chối, Tiếp nhận trong nhóm điều hành.`);
    return;
  }
  if (await handleDriverPrivate(token, msg)) return;
  const { hotline, shortName } = await getSetting("company");
  await sendHtml(
    token,
    chatId,
    [`Xin chào, đây là bot của ${escapeHtml(shortName)}. Bot chưa trả lời câu hỏi qua tin nhắn riêng.`, `Đặt xe tại: ${process.env.APP_URL ?? ""}`, "Tài xế: gửi /taixe để liên kết, /don để xem đơn đang chờ.", hotline && `Hotline: ${escapeHtml(hotline)}`].filter(Boolean).join("\n"),
  );
}

// ---------- Nút bấm ----------

async function handleButton(token: string, botUsername: string, q: Callback) {
  const answer = (text = "", alert = false) => answerCallback(token, q.id, text, alert);
  const button = parseButton(q.data ?? "");
  if (!button || !q.message) return answer("Nút này không còn dùng được.");
  if (button.action === "claim") return claimFromButton(token, botUsername, q, button.id);
  const admin = await db.query.users.findFirst({
    where: and(eq(schema.users.telegramUserId, String(q.from.id)), eq(schema.users.active, true)),
    columns: { id: true, name: true },
  });
  if (isLeadAction(button.action)) return handleLeadButton(q, button.action, button.id, admin ?? null, answer);
  if (!admin) return answer("Telegram của bạn chưa liên kết với tài khoản quản trị. Mở trang quản trị → Telegram → Telegram của bạn, liên kết rồi bấm lại.", true);

  if (button.action === "take") return takeChat(button.id, admin, answer);

  const { chat, message_id } = q.message;
  const request = await db.query.driverRequests.findFirst({
    where: eq(schema.driverRequests.id, button.id),
    with: { driver: true, order: { columns: { id: true, status: true, vehicleType: true } } },
  });
  if (request?.status !== "PENDING" || request.order.status !== "PENDING_DRIVER") return answer("Yêu cầu này đã được xử lý.", true);
  const show = (rows: Keyboard) => editKeyboard(token, String(chat.id), message_id, withOpenLink(rows, `/admin/don-hang/${request.orderId}`));

  switch (button.action) {
    case "back":
      await show(requestButtons(request.id, Boolean(request.driver)));
      return answer();
    case "reject":
      await show(rejectButtons(request.id));
      return answer("Bấm lần nữa để từ chối");
    case "rejected": {
      const res = await rejectDriverRequest(request.id, admin.name);
      return answer(res.ok ? "Đã từ chối" : res.error, !res.ok);
    }
    case "approve": {
      if (!request.driver) return answer("Người này chưa có tài khoản tài xế. Thêm ở mục Tài xế rồi duyệt trong trang quản trị.", true);
      const vehicles = await vehiclesFor(request.driver.id, request.order.vehicleType);
      if (!vehicles.length) return answer("HTX chưa có xe nào đang hoạt động đúng hạng khách đặt. Thêm xe ở mục Xe.", true);
      await show(vehicleButtons(request.id, vehicles.slice(0, MAX_VEHICLES)));
      return answer(vehicles.length > MAX_VEHICLES ? "Chọn xe. Xe khác: mở trang quản trị" : "Chọn xe để giao đơn");
    }
    case "assign": {
      if (!request.driver || !button.vehicleId) return answer("Nút này không còn dùng được.");
      const res = await approveDriverRequest(request.id, admin.id, { driverId: request.driver.id, vehicleId: button.vehicleId });
      return answer(res.ok ? `Đã giao đơn cho ${request.driver.fullName}` : res.error, !res.ok);
    }
  }
}

/** Xe đúng hạng khách đặt; xe tài xế này chạy gần nhất đứng đầu. */
async function vehiclesFor(driverId: string, vehicleType: (typeof schema.vehicles.$inferSelect)["vehicleType"]) {
  const [vehicles, last] = await Promise.all([
    db.query.vehicles.findMany({
      where: and(eq(schema.vehicles.status, "ACTIVE"), eq(schema.vehicles.vehicleType, vehicleType)),
      orderBy: [asc(schema.vehicles.licensePlate)],
      columns: { id: true, licensePlate: true, model: true },
    }),
    db.query.orders.findMany({ where: eq(schema.orders.driverId, driverId), orderBy: [desc(schema.orders.createdAt)], limit: 10, columns: { vehicleId: true } }),
  ]);
  const usual = last.map((o) => o.vehicleId).find((id) => vehicles.some((v) => v.id === id));
  return vehicles
    .sort((a, b) => Number(b.id === usual) - Number(a.id === usual))
    .map((v) => ({ id: v.id, label: [v.licensePlate, v.model].filter(Boolean).join(" · ") }));
}

async function takeChat(id: string, admin: { id: string; name: string }, answer: (text: string, alert?: boolean) => Promise<unknown>) {
  const chat = await db.query.chatConversations.findFirst({
    where: eq(schema.chatConversations.id, id),
    columns: { status: true },
    with: { assignee: { columns: { id: true, name: true } } },
  });
  if (!chat) return answer("Không tìm thấy hội thoại.", true);
  if (chat.status === "closed") return answer("Hội thoại này đã đóng.", true);
  if (await staffTakeOver(id, admin.id, admin.name)) {
    // Đã xem tin báo trong nhóm: tin khách nhắn tiếp theo phải được báo lại.
    await markChatRead(id);
    return answer("Bạn đã tiếp nhận, AI ngừng trả lời. Trả lời khách trong trang quản trị, mục Chat khách hàng.", true);
  }
  return answer(chat.assignee?.id === admin.id ? "Bạn đang xử lý khách này rồi." : `${chat.assignee?.name ?? "Người khác"} đã tiếp nhận khách này trước.`, true);
}
