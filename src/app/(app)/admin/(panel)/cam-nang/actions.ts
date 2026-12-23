"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { firstIssue } from "@/lib/action-result";
import type { ActionResult } from "@/lib/action-result";
import { normalizeText } from "@/lib/ai/text";
import { saveArticle } from "@/lib/articles";
import { requireAdmin } from "@/lib/auth";
import { revalidateSite } from "@/lib/revalidate";
import { MAX_BODY, MAX_EXCERPT, MAX_TITLE } from "./limits";

const Schema = z.object({
  title: z.string().min(1, "Nhập tiêu đề").max(MAX_TITLE, `Tiêu đề tối đa ${MAX_TITLE} ký tự`),
  excerpt: z.string().max(MAX_EXCERPT, `Tóm tắt tối đa ${MAX_EXCERPT} ký tự`),
  body: z.string().max(MAX_BODY, "Bài quá dài, hãy tách thành hai bài"),
  zoneId: z.uuid().nullable(),
  slug: z.string().max(200),
});

export type SaveState = { ok: true; id: string; message: string } | { ok: false; error: string };

export async function saveArticleForm(fd: FormData): Promise<SaveState> {
  await requireAdmin();
  const text = (k: string) => normalizeText(String(fd.get(k) ?? ""));
  const line = (k: string) => text(k).replace(/\n+/g, " ");
  const parsed = Schema.safeParse({ title: line("title"), excerpt: line("excerpt"), body: text("body"), zoneId: fd.get("zoneId") || null, slug: line("slug") });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const intent = fd.get("intent");
  const id = fd.get("id") ? z.uuid().parse(fd.get("id")) : undefined;
  const res = await saveArticle(id, parsed.data, intent === "publish" ? true : intent === "unpublish" ? false : undefined);
  if (!res.ok) return res;
  revalidatePath("/admin/cam-nang", "layout");
  if (res.touchedSite) revalidateSite();
  return { ok: true, id: res.id, message: intent === "publish" ? "Đã đăng bài lên website" : intent === "unpublish" ? "Đã gỡ bài khỏi website" : res.published ? "Đã lưu, website đã cập nhật" : "Đã lưu bản nháp" };
}

export async function deleteArticle(id: string): Promise<ActionResult> {
  await requireAdmin();
  const [row] = await db.delete(schema.articles).where(eq(schema.articles.id, z.uuid().parse(id))).returning();
  revalidatePath("/admin/cam-nang", "layout");
  if (row?.published) revalidateSite();
  return { ok: true, message: "Đã xoá bài" };
}
