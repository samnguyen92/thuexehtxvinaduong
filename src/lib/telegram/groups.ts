import "server-only";
import { and, eq, gt, inArray, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import type { TelegramEvent, TelegramRef } from "@/db/schema";
import { TelegramError, editHtml, escapeHtml, getTelegram, sendHtml, type InlineButton, type Keyboard } from "./client";

/** Nhóm điều hành: nơi bot báo việc cho nhân viên HTX. Gửi hỏng không được làm hỏng nghiệp vụ. */

export const TELEGRAM_EVENT_LABELS: Record<TelegramEvent, string> = {
  order_new: "Đơn mới, khách đặt chuyến tài xế đăng",
  driver_request: "Tài xế xin nhận đơn (có nút Duyệt)",
  no_driver: "Đơn chờ lâu chưa có tài xế",
  order_progress: "Có tài xế nhận, tài xế bỏ chuyến, đơn huỷ",
  payment: "Tiền vào, thiếu tiền, cần hoàn tiền",
  chat: "Khách chat cần nhân viên (có nút Tiếp nhận)",
};
export const TELEGRAM_EVENTS = Object.keys(TELEGRAM_EVENT_LABELS) as TelegramEvent[];

type Group = typeof schema.telegramGroups.$inferSelect;
const g = schema.telegramGroups;
const m = schema.telegramMessages;

/** Nút mở trang quản trị. Telegram chỉ nhận nút https; chạy trên máy (http) thì ghi đường dẫn vào tin. */
function openLink(path: string): { row: InlineButton[]; suffix: string } {
  const url = `${process.env.APP_URL ?? ""}${path}`;
  return url.startsWith("https://") ? { row: [{ text: "Mở trang quản trị", url }], suffix: "" } : { row: [], suffix: `\n${escapeHtml(url)}` };
}

/** Bàn phím của một tin: các nút xử lý, rồi hàng nút mở trang quản trị. */
export function withOpenLink(rows: Keyboard, path: string): Keyboard {
  const { row } = openLink(path);
  return row.length ? [...rows, row] : rows;
}

function explain(e: unknown) {
  const raw = e instanceof Error ? e.message : String(e);
  if (/kicked|not a member|chat not found|blocked/i.test(raw)) return `Bot không còn trong nhóm (${raw}). Thêm lại bot vào nhóm.`;
  if (/not enough rights|have no rights/i.test(raw)) return `Bot không có quyền gửi tin trong nhóm (${raw}).`;
  return raw;
}

/** Gửi vào một nhóm và ghi kết quả. */
async function sendToGroup(token: string, group: Group, html: string, keyboard: Keyboard) {
  let chatId = group.chatId;
  const opts = { threadId: group.threadId || undefined, keyboard };
  try {
    let messageId: number;
    try {
      messageId = await sendHtml(token, chatId, html, opts);
    } catch (e) {
      if (!(e instanceof TelegramError) || !e.migrateToChatId) throw e;
      chatId = e.migrateToChatId;
      await db.update(g).set({ chatId }).where(eq(g.id, group.id)).catch(() => {});
      messageId = await sendHtml(token, chatId, html, opts);
    }
    await db.update(g).set({ lastSentAt: new Date(), lastError: null }).where(eq(g.id, group.id));
    return { ok: true as const, chatId, messageId };
  } catch (e) {
    const error = explain(e);
    console.error(`[telegram] Không gửi được vào nhóm "${group.title}":`, error);
    await db.update(g).set({ lastError: error }).where(eq(g.id, group.id)).catch(() => {});
    return { ok: false as const, error };
  }
}

export type GroupAlert = {
  event: TelegramEvent;
  /** Dòng đầu in đậm, đã có biểu tượng. */
  title: string;
  /** Văn bản thường; được escape trước khi gửi. */
  text: string;
  path: string;
  /** Tin có nút xử lý: việc tương ứng, để sửa tin khi việc đã xong. */
  action?: { type: TelegramRef; id: string; rows: Keyboard };
};

/** Báo vào mọi nhóm đang bật loại tin này. Không ném lỗi. */
export async function alertGroups(a: GroupAlert) {
  try {
    const { botToken } = await getTelegram();
    if (!botToken) return;
    const groups = (await db.query.telegramGroups.findMany({ where: eq(g.enabled, true) })).filter((x) => x.events.includes(a.event));
    if (!groups.length) return;
    const html = `<b>${escapeHtml(a.title)}</b>\n${escapeHtml(a.text)}${openLink(a.path).suffix}`;
    const keyboard = withOpenLink(a.action?.rows ?? [], a.path);
    await Promise.all(
      groups.map(async (group) => {
        const sent = await sendToGroup(botToken, group, html, keyboard);
        if (sent.ok && a.action) {
          await db.insert(m).values({ groupId: group.id, chatId: sent.chatId, messageId: sent.messageId, refType: a.action.type, refId: a.action.id, html, path: a.path });
        }
      }),
    );
  } catch (e) {
    console.error("[telegram] Lỗi báo vào nhóm:", e);
  }
}

export async function sendTestToGroup(groupId: string) {
  const [{ botToken }, group] = await Promise.all([getTelegram(), db.query.telegramGroups.findFirst({ where: eq(g.id, groupId) })]);
  if (!botToken || !group) return { ok: false as const, error: "Chưa kết nối bot hoặc nhóm không còn" };
  return sendToGroup(botToken, group, `✅ <b>Tin thử</b>\nNhóm ${escapeHtml(group.title)} đang nhận báo từ hệ thống đặt xe.`, []);
}

/** Chỉ sửa tin trong khoảng này; tin cũ hơn không còn ai xem. */
const SYNC_WINDOW_MS = 7 * 86400_000;

/** Việc đã được xử lý: gỡ nút khỏi các tin đã gửi và ghi kết quả vào cuối tin. Không ném lỗi. */
export async function closeGroupMessages(type: TelegramRef, ids: string[], state: string, line: string) {
  if (!ids.length) return;
  try {
    const { botToken } = await getTelegram();
    if (!botToken) return;
    const rows = await db.query.telegramMessages.findMany({
      where: and(eq(m.refType, type), inArray(m.refId, ids), ne(m.state, state), gt(m.createdAt, new Date(Date.now() - SYNC_WINDOW_MS))),
    });
    await Promise.all(
      rows.map(async (row) => {
        try {
          await editHtml(botToken, row.chatId, row.messageId, `${row.html}\n\n${escapeHtml(line)}`, withOpenLink([], row.path));
          await db.update(m).set({ state }).where(eq(m.id, row.id));
        } catch (e) {
          console.error("[telegram] Không sửa được tin trong nhóm:", e instanceof Error ? e.message : e);
        }
      }),
    );
  } catch (e) {
    console.error("[telegram] Lỗi cập nhật tin trong nhóm:", e);
  }
}
