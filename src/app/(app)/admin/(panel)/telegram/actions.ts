"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { TelegramEvent } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { saveSetting, patchSetting } from "@/lib/settings";
import { deleteWebhook, getMe, getTelegram, getWebhookInfo, setCommands, setWebhook } from "@/lib/telegram/client";
import { TELEGRAM_EVENTS, sendTestToGroup } from "@/lib/telegram/groups";
import { createTelegramCode } from "@/lib/telegram/link";

function done(message: string): ActionResult {
  revalidatePath("/admin/telegram");
  return { ok: true, message };
}
const fail = (e: unknown): ActionResult => ({ ok: false, error: e instanceof Error ? e.message : "Không gọi được Telegram" });

/** Lưu token, kiểm tra với Telegram và đăng ký webhook. Để trống token: đăng ký lại webhook của bot đang dùng. */
export async function saveTelegramBot(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const cur = await getTelegram();
  const token = String(fd.get("botToken") ?? "").trim() || cur.botToken;
  if (!/^\d{5,}:[\w-]{30,}$/.test(token)) return { ok: false, error: "Token không đúng dạng. Sao chép nguyên dòng BotFather gửi, ví dụ 123456789:AA..." };
  const webhook = `${process.env.APP_URL ?? ""}/api/telegram/webhook`;
  if (!webhook.startsWith("https://")) return { ok: false, error: "Telegram chỉ gửi tin tới địa chỉ https. Kết nối bot trên website thật, hoặc đặt APP_URL là địa chỉ https." };
  try {
    const [me, info] = await Promise.all([getMe(token), getWebhookInfo(token)]);
    // Mỗi bot chỉ nối được với một hệ thống: không giành bot của trang khác (vd trang CSKH).
    if (token !== cur.botToken && info.url && info.url !== webhook) {
      return { ok: false, error: `Bot @${me.username} đang nối với ${new URL(info.url).host}. Tạo bot mới riêng cho trang đặt xe, nếu không bên kia sẽ ngừng nhận tin.` };
    }
    // Lưu khoá trước khi đăng ký để tin đầu tiên Telegram gửi tới không bị từ chối.
    const secretToken = randomBytes(32).toString("base64url");
    await saveSetting("telegram", { botToken: token, botUsername: me.username, botName: me.first_name, secretToken, lastWebhookAt: token === cur.botToken ? cur.lastWebhookAt : 0 });
    try {
      await setWebhook(token, webhook, secretToken);
    } catch (e) {
      await saveSetting("telegram", cur);
      throw e;
    }
    await setCommands(token).catch(() => {});
    return done(`Đã kết nối @${me.username}`);
  } catch (e) {
    return fail(e);
  }
}

export async function disconnectTelegram(): Promise<ActionResult> {
  await requireAdmin();
  const { botToken } = await getTelegram();
  // Token đã bị thu hồi thì vẫn cho ngắt.
  if (botToken) await deleteWebhook(botToken).catch(() => {});
  await patchSetting("telegram", { botToken: "", secretToken: "", botUsername: "", botName: "", lastWebhookAt: 0 });
  return done("Đã ngắt kết nối bot");
}

export async function newGroupCode(): Promise<ActionResult> {
  await requireAdmin();
  await createTelegramCode("GROUP");
  return done("Đã tạo mã liên kết");
}

export async function newDriverGroupCode(): Promise<ActionResult> {
  await requireAdmin();
  const { botToken } = await getTelegram();
  await createTelegramCode("DRIVER_GROUP");
  // Bot kết nối từ trước chưa có menu lệnh của tài xế.
  if (botToken) await setCommands(botToken).catch(() => {});
  return done("Đã tạo mã liên kết nhóm tài xế");
}

export async function newLeadGroupCode(): Promise<ActionResult> {
  await requireAdmin();
  await createTelegramCode("LEAD_GROUP");
  return done("Đã tạo mã liên kết nhóm liên hệ khách");
}

export async function newMyLink(): Promise<ActionResult> {
  const admin = await requireAdmin();
  await createTelegramCode("ADMIN", admin.id);
  return done("Đã tạo đường dẫn liên kết");
}

export async function unlinkMyTelegram(): Promise<ActionResult> {
  const admin = await requireAdmin();
  await db.update(schema.users).set({ telegramUserId: null, telegramName: null }).where(eq(schema.users.id, admin.id));
  return done("Đã huỷ liên kết Telegram của bạn");
}

export async function saveGroup(id: string, _prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const events = TELEGRAM_EVENTS.filter((e: TelegramEvent) => fd.get(e) === "on");
  await db.update(schema.telegramGroups).set({ events, enabled: fd.get("enabled") === "on" }).where(eq(schema.telegramGroups.id, z.uuid().parse(id)));
  return done("Đã lưu nhóm");
}

export async function testGroup(id: string): Promise<ActionResult> {
  await requireAdmin();
  const res = await sendTestToGroup(z.uuid().parse(id));
  return res.ok ? done("Đã gửi tin thử, kiểm tra nhóm") : (revalidatePath("/admin/telegram"), { ok: false, error: res.error });
}

export async function removeGroup(id: string): Promise<ActionResult> {
  await requireAdmin();
  await db.delete(schema.telegramGroups).where(eq(schema.telegramGroups.id, z.uuid().parse(id)));
  return done("Đã gỡ nhóm, bot không báo vào nhóm này nữa");
}
