"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";
import { db, schema } from "@/db";
import { firstIssue, type ActionResult } from "@/lib/action-result";
import { generateImage } from "@/lib/ai/openrouter";
import { requireAdmin } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { IMAGE_MODELS, MAX_PROMPT } from "./presets";

const Schema = z.object({
  prompt: z.string().trim().min(10, "Mô tả ảnh rõ hơn một chút").max(MAX_PROMPT, `Mô tả tối đa ${MAX_PROMPT} ký tự`),
  model: z.enum(IMAGE_MODELS.map((m) => m.value)),
  ratio: z.enum(["16:9", "4:3", "1:1", "3:4"]),
});

export async function createImage(input: { prompt: string; ratio: string; model: string }): Promise<ActionResult> {
  await requireAdmin();
  const parsed = Schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { apiKey } = await getSetting("ai");
  if (!apiKey) return { ok: false, error: "Chưa có API key OpenRouter. Nhập ở mục AI đặt xe." };
  try {
    const img = await generateImage(apiKey, parsed.data);
    const { data, info } = await sharp(img.data).resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    await db.insert(schema.siteImages).values({
      prompt: parsed.data.prompt,
      model: parsed.data.model,
      data,
      width: info.width,
      height: info.height,
      bytes: info.size,
      costUsd: String(img.costUsd),
    });
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") return { ok: false, error: "Tạo ảnh quá lâu nên đã dừng, hãy thử lại" };
    console.error("Tạo ảnh lỗi", e);
    return { ok: false, error: e instanceof Error && e.name !== "DrizzleQueryError" ? e.message : "Không lưu được ảnh" };
  }
  revalidatePath("/admin/hinh-anh");
  return { ok: true, message: "Đã tạo ảnh" };
}

export async function deleteImage(id: string): Promise<ActionResult> {
  await requireAdmin();
  await db.delete(schema.siteImages).where(eq(schema.siteImages.id, z.uuid().parse(id)));
  revalidatePath("/admin/hinh-anh");
  return { ok: true, message: "Đã xoá ảnh" };
}
