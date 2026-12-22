"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { firstIssue, type ActionResult } from "@/lib/action-result";
import { runBookingAgent } from "@/lib/ai/booking-agent";
import { requireAdmin } from "@/lib/auth";
import { revalidateSite } from "@/lib/revalidate";
import { getSetting, patchSetting } from "@/lib/settings";

export async function saveAi(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const get = (k: string) => String(fd.get(k) ?? "").trim();
  const cur = await getSetting("ai");
  const apiKey = get("apiKey") || cur.apiKey;
  const enabled = get("enabled") === "1";
  const webEnabled = get("webEnabled") === "1";
  const webDailyLimit = Math.max(10, Math.min(100_000, Math.round(Number(get("webDailyLimit")) || 500)));
  const model = get("model") || "anthropic/claude-haiku-5.5";
  const resetHours = Math.max(1, Math.min(168, Number(get("resetHours")) || 12));
  if ((enabled || webEnabled) && !apiKey) return { ok: false, error: "Nhập API key OpenRouter trước khi bật" };
  if (apiKey && !apiKey.startsWith("sk-or-")) return { ok: false, error: "API key OpenRouter bắt đầu bằng sk-or-" };
  if (!/^[\w.-]+\/[\w.:-]+$/.test(model)) return { ok: false, error: "Tên model dạng nhà-cung-cấp/tên-model, vd anthropic/claude-haiku-5.5" };
  await patchSetting("ai", {
    enabled,
    webEnabled,
    webDailyLimit,
    welcomeVi: get("welcomeVi").slice(0, 500),
    welcomeEn: get("welcomeEn").slice(0, 500),
    apiKey,
    model,
    resetHours,
    ...(apiKey !== cur.apiKey ? { lastError: "" } : {}),
  });
  revalidatePath("/admin/ai");
  // Nút chat nằm ở layout trang khách.
  revalidateSite();
  const on = [webEnabled && "website", enabled && "Zalo OA"].filter(Boolean).join(" và ");
  return { ok: true, message: on ? `Đã lưu. AI đang trả lời khách trên ${on}.` : "Đã lưu. AI đang tắt." };
}

const FaqSchema = z.object({
  id: z.uuid().optional(),
  question: z.string().trim().min(3, "Nhập câu khách hỏi").max(500),
  answer: z.string().trim().min(3, "Nhập câu trả lời").max(2000),
  active: z.boolean(),
});

export async function saveFaq(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = FaqSchema.safeParse({
    id: fd.get("id") || undefined,
    question: String(fd.get("question") ?? ""),
    answer: String(fd.get("answer") ?? ""),
    active: fd.get("active") === "1",
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, ...values } = parsed.data;
  if (id) await db.update(schema.faqs).set(values).where(eq(schema.faqs.id, id));
  else await db.insert(schema.faqs).values(values);
  revalidatePath("/admin/ai");
  return { ok: true, message: "Đã lưu câu trả lời mẫu" };
}

export async function deleteFaq(id: string): Promise<ActionResult> {
  await requireAdmin();
  await db.delete(schema.faqs).where(eq(schema.faqs.id, z.uuid().parse(id)));
  revalidatePath("/admin/ai");
  return { ok: true, message: "Đã xoá câu trả lời mẫu" };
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
