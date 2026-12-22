"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { markChatRead, staffReply, staffSetStatus, staffTakeOver } from "@/lib/chat";

function done(message: string): ActionResult {
  revalidatePath("/admin", "layout");
  return { ok: true, message };
}

export async function replyChat(id: string, text: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const body = z.string().trim().min(1).max(2000).safeParse(text);
  if (!body.success) return { ok: false, error: "Nhập nội dung (tối đa 2.000 ký tự)" };
  await staffReply(z.uuid().parse(id), admin.id, admin.name, body.data);
  return done("Đã gửi");
}

export async function takeChat(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  await staffTakeOver(z.uuid().parse(id), admin.id, admin.name);
  return done("Bạn đã tiếp nhận, AI ngừng trả lời hội thoại này");
}

export async function setChatStatus(id: string, status: "bot" | "closed"): Promise<ActionResult> {
  const admin = await requireAdmin();
  const s = z.enum(["bot", "closed"]).parse(status);
  await staffSetStatus(z.uuid().parse(id), s, admin.name);
  return done(s === "bot" ? "AI tiếp tục trả lời" : "Đã đóng hội thoại");
}

export async function readChat(id: string) {
  await requireAdmin();
  await markChatRead(z.uuid().parse(id));
  revalidatePath("/admin", "layout");
}
