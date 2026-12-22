"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { saveDocument } from "@/lib/ai/documents";
import { DocumentError, extractFromFile, extractFromUrl, normalizeText } from "@/lib/ai/text";
import { MAX_DOC_CHARS, MAX_FILE_BYTES } from "./limits";

const ID = z.uuid();
const GONE = { ok: false, error: "Tài liệu này đã bị xoá" } as const;

function done(message: string): ActionResult {
  revalidatePath("/admin/tai-lieu");
  return { ok: true, message };
}

const cleanTitle = (s: string) => normalizeText(s).replace(/\n/g, " ").slice(0, 200);

/** Chạy việc đọc tài liệu, đổi lỗi đọc thành câu báo cho người dùng. */
async function guard(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof DocumentError) return { ok: false, error: e.message };
    throw e;
  }
}

function checkLength(content: string) {
  if (content.length > MAX_DOC_CHARS) throw new DocumentError(`Nội dung quá dài (tối đa ${MAX_DOC_CHARS.toLocaleString("vi-VN")} ký tự). Hãy chia nhỏ tài liệu`);
}

/** Mỗi lần một file: Vercel giới hạn tổng dung lượng một yêu cầu. replaceId: thay tài liệu cùng tên. */
export async function addFile(fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, error: "File trống" };
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: "File vượt quá 4 MB" };
  const replaceId = fd.get("replaceId") ? ID.parse(fd.get("replaceId")) : undefined;
  return guard(async () => {
    const content = await extractFromFile(file.name, Buffer.from(await file.arrayBuffer()));
    checkLength(content);
    const title = cleanTitle(file.name.replace(/\.[^.]+$/, "")) || "Tài liệu";
    if (!(await saveDocument({ title, content, source: "file", sourceUrl: null }, replaceId))) return GONE;
    return done(`${replaceId ? "Đã thay" : "Đã thêm"} “${title}”`);
  });
}

export async function addUrl(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const url = String(fd.get("url") ?? "").trim();
  const dup = await db.query.documents.findFirst({ where: eq(schema.documents.sourceUrl, url), columns: { title: true } });
  if (dup) return { ok: false, error: `Link này đã có (“${dup.title}”). Bấm Tải lại ở tài liệu đó để cập nhật` };
  return guard(async () => {
    const page = await extractFromUrl(url);
    checkLength(page.text);
    const title = cleanTitle(page.title) || url;
    await saveDocument({ title, content: page.text, source: "url", sourceUrl: url });
    return done(`Đã thêm “${title}”`);
  });
}

const TextSchema = z.object({
  title: z.string().min(1, "Nhập tiêu đề"),
  content: z.string().min(20, "Nội dung quá ngắn (ít nhất 20 ký tự)"),
});

/** Thêm văn bản, hoặc sửa tiêu đề và nội dung của tài liệu có sẵn (khi form có id). */
export async function saveText(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = fd.get("id") ? ID.parse(fd.get("id")) : undefined;
  const parsed = TextSchema.safeParse({ title: cleanTitle(String(fd.get("title") ?? "")), content: normalizeText(String(fd.get("content") ?? "")) });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  return guard(async () => {
    checkLength(parsed.data.content);
    if (!(await saveDocument(id ? parsed.data : { ...parsed.data, source: "text" }, id))) return GONE;
    return done(`Đã lưu “${parsed.data.title}”`);
  });
}

export async function reloadUrl(id: string): Promise<ActionResult> {
  await requireAdmin();
  const doc = await db.query.documents.findFirst({ where: eq(schema.documents.id, ID.parse(id)), columns: { title: true, sourceUrl: true } });
  if (!doc?.sourceUrl) return GONE;
  return guard(async () => {
    const page = await extractFromUrl(doc.sourceUrl!);
    checkLength(page.text);
    if (!(await saveDocument({ title: doc.title, content: page.text }, id))) return GONE;
    return done(`Đã cập nhật “${doc.title}”`);
  });
}

export async function setDocumentActive(id: string, active: boolean): Promise<ActionResult> {
  await requireAdmin();
  await db.update(schema.documents).set({ active: z.boolean().parse(active) }).where(eq(schema.documents.id, ID.parse(id)));
  return done(active ? "AI sẽ dùng tài liệu này" : "AI ngừng dùng tài liệu này");
}

export async function deleteDocument(id: string): Promise<ActionResult> {
  await requireAdmin();
  await db.delete(schema.documents).where(eq(schema.documents.id, ID.parse(id)));
  return done("Đã xoá tài liệu");
}

export async function getDocumentContent(id: string) {
  await requireAdmin();
  const doc = await db.query.documents.findFirst({ where: eq(schema.documents.id, ID.parse(id)), columns: { content: true } });
  return doc?.content ?? null;
}
