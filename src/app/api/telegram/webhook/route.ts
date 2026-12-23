import { after } from "next/server";
import { patchSetting } from "@/lib/settings";
import { getTelegram, verifySecret, type TelegramUpdate } from "@/lib/telegram/client";
import { handleTelegramUpdate } from "@/lib/telegram/inbound";

// Duyệt tài xế kéo theo gửi nhiều tin Zalo và Telegram.
export const maxDuration = 60;

/** Webhook bot Telegram. Địa chỉ này được đăng ký tự động khi lưu token trong trang quản trị. */
export async function POST(request: Request) {
  const tg = await getTelegram();
  if (!verifySecret(tg.secretToken, request.headers.get("x-telegram-bot-api-secret-token"))) {
    return new Response("Forbidden", { status: 403 });
  }
  const update = (await request.json().catch(() => null)) as TelegramUpdate | null;
  if (typeof update?.update_id !== "number") return new Response("Bad request", { status: 400 });
  // Trả 200 ngay để Telegram không gửi lại.
  after(async () => {
    try {
      await patchSetting("telegram", { lastWebhookAt: Date.now() });
      await handleTelegramUpdate(update);
    } catch (e) {
      console.error("[telegram] Lỗi xử lý webhook:", e);
    }
  });
  return Response.json({ ok: true });
}
