"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ActionResult } from "@/lib/action-result";
import { runBookingAgent } from "@/lib/ai/booking-agent";
import { requireAdmin } from "@/lib/auth";
import { getSetting, patchSetting } from "@/lib/settings";

export async function saveAi(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const get = (k: string) => String(fd.get(k) ?? "").trim();
  const cur = await getSetting("ai");
  const apiKey = get("apiKey") || cur.apiKey;
  const enabled = get("enabled") === "1";
  const model = get("model") || "anthropic/claude-haiku-5.5";
  const resetHours = Math.max(1, Math.min(168, Number(get("resetHours")) || 12));
  if (enabled && !apiKey) return { ok: false, error: "Nhập API key OpenRouter trước khi bật" };
  if (apiKey && !apiKey.startsWith("sk-or-")) return { ok: false, error: "API key OpenRouter bắt đầu bằng sk-or-" };
  if (!/^[\w.-]+\/[\w.:-]+$/.test(model)) return { ok: false, error: "Tên model dạng nhà-cung-cấp/tên-model, vd anthropic/claude-haiku-5.5" };
  await patchSetting("ai", { enabled, apiKey, model, resetHours, ...(apiKey !== cur.apiKey ? { lastError: "" } : {}) });
  revalidatePath("/admin/ai");
  return { ok: true, message: enabled ? "Đã lưu. AI đang trả lời khách trên Zalo OA." : "Đã lưu. AI đang tắt." };
}

const testId = (adminId: string) => `TEST:${adminId}`;

/** Chat thử với AI ngay trong trang admin: dùng cấu hình thật nhưng không tạo đơn. */
export async function aiTestChat(text: string): Promise<{ ok: true; reply: string } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  const msg = text.trim();
  if (!msg) return { ok: false, error: "Nhập tin nhắn" };
  try {
    const res = await runBookingAgent(testId(admin.id), msg, { displayName: "Admin chạy thử", dryRun: true });
    return { ok: true, reply: res.reply };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" };
  }
}

export async function aiTestReset(): Promise<ActionResult> {
  const admin = await requireAdmin();
  await db.delete(schema.aiSessions).where(eq(schema.aiSessions.zaloUserId, testId(admin.id)));
  return { ok: true, message: "Đã bắt đầu hội thoại mới" };
}
