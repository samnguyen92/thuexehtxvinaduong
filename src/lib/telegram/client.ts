import "server-only";
import { timingSafeEqual } from "node:crypto";
import { getSetting } from "@/lib/settings";

/** TELEGRAM_API_BASE: trỏ sang máy chủ giả lập khi chạy thử trên máy. */
const API = process.env.TELEGRAM_API_BASE || "https://api.telegram.org";

export const getTelegram = () => getSetting("telegram");

export class TelegramError extends Error {
  constructor(
    message: string,
    readonly code: number,
    /** Chat id mới khi nhóm thường được nâng cấp thành siêu nhóm. */
    readonly migrateToChatId?: string,
  ) {
    super(message);
  }
}

async function call<T>(token: string, method: string, body: object = {}): Promise<T> {
  const res = await fetch(`${API}/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({ ok: false }))) as {
    ok: boolean;
    result?: T;
    description?: string;
    error_code?: number;
    parameters?: { migrate_to_chat_id?: number };
  };
  if (!json.ok) {
    if (res.status === 401 || res.status === 404) throw new TelegramError("Token của bot không đúng hoặc đã bị thu hồi", res.status);
    const moved = json.parameters?.migrate_to_chat_id;
    throw new TelegramError(json.description ?? `Telegram trả lỗi HTTP ${res.status}`, json.error_code ?? res.status, moved != null ? String(moved) : undefined);
  }
  return json.result as T;
}

export const getMe = (token: string) => call<{ id: number; username: string; first_name: string }>(token, "getMe");
export const getWebhookInfo = (token: string) => call<{ url: string }>(token, "getWebhookInfo");
export const deleteWebhook = (token: string) => call(token, "deleteWebhook");

export const setWebhook = (token: string, url: string, secretToken: string) =>
  call(token, "setWebhook", { url, secret_token: secretToken, allowed_updates: ["message", "callback_query"] });

/** Menu lệnh hiện khi gõ "/" trong nhóm và trong chat riêng với bot. */
export const setCommands = (token: string) =>
  Promise.all([
    call(token, "setMyCommands", {
      scope: { type: "all_group_chats" },
      commands: [{ command: "lienket", description: "Liên kết nhóm nhận báo (kèm mã từ trang quản trị)" }],
    }),
    call(token, "setMyCommands", {
      scope: { type: "all_private_chats" },
      commands: [
        { command: "don", description: "Tài xế: xem đơn đang chờ" },
        { command: "taixe", description: "Tài xế: liên kết để nhận đơn" },
      ],
    }),
  ]);

export type InlineButton = { text: string; url: string } | { text: string; data: string };
/** Các hàng nút dưới tin. Mảng rỗng: gỡ hết nút. */
export type Keyboard = InlineButton[][];

const markup = (rows: Keyboard) => ({
  reply_markup: { inline_keyboard: rows.map((r) => r.map((b) => ("url" in b ? b : { text: b.text, callback_data: b.data }))) },
});

export async function sendHtml(token: string, chatId: string, html: string, opts: { threadId?: string; keyboard?: Keyboard } = {}) {
  const r = await call<{ message_id: number }>(token, "sendMessage", {
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(opts.threadId ? { message_thread_id: Number(opts.threadId) } : {}),
    ...(opts.keyboard?.length ? markup(opts.keyboard) : {}),
  });
  return r.message_id;
}

const ignoreUnchanged = (e: unknown) => {
  if (!(e instanceof TelegramError && /not modified/i.test(e.message))) throw e;
};

export const editHtml = (token: string, chatId: string, messageId: number, html: string, keyboard: Keyboard) =>
  call(token, "editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text: html,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...markup(keyboard),
  }).catch(ignoreUnchanged);

export const editKeyboard = (token: string, chatId: string, messageId: number, keyboard: Keyboard) =>
  call(token, "editMessageReplyMarkup", { chat_id: chatId, message_id: messageId, ...markup(keyboard) }).catch(ignoreUnchanged);

/** Hiện nút gửi số điện thoại của chính người dùng (chỉ dùng được trong chat riêng). */
export const askPhone = (token: string, chatId: string, html: string) =>
  call(token, "sendMessage", {
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    reply_markup: { keyboard: [[{ text: "📱 Chia sẻ số điện thoại", request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
  });

/** Gửi tin và cất nút chia sẻ số điện thoại. */
export const sendAndHidePhoneButton = (token: string, chatId: string, html: string) =>
  call(token, "sendMessage", {
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    reply_markup: { remove_keyboard: true },
  });

/** Trả lời lượt bấm bằng cách mở chat riêng với bot (đường dẫn t.me của chính bot). */
export const answerWithLink = (token: string, id: string, url: string) =>
  call(token, "answerCallbackQuery", { callback_query_id: id, url }).catch(() => {});

/** Trả lời lượt bấm nút, chỉ người bấm thấy. Nút hết hạn thì bỏ qua lỗi. */
export const answerCallback = (token: string, id: string, text = "", alert = false) =>
  call(token, "answerCallbackQuery", { callback_query_id: id, text: text.slice(0, 200), show_alert: alert }).catch(() => {});

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function verifySecret(expected: string, got: string | null) {
  if (!expected || !got) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------- Dữ liệu Telegram gửi tới ----------

export type TelegramUser = { id: number; first_name?: string; last_name?: string; username?: string };

export type TelegramUpdate = {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number; type: string; title?: string };
    message_thread_id?: number;
    is_topic_message?: boolean;
    from?: TelegramUser;
    text?: string;
    contact?: { phone_number: string; user_id?: number };
  };
  callback_query?: {
    id: string;
    from: TelegramUser;
    data?: string;
    message?: { message_id: number; chat: { id: number } };
  };
};

export const displayName = (u: TelegramUser) =>
  [u.first_name, u.last_name].filter(Boolean).join(" ") || (u.username ? `@${u.username}` : "");
