import "server-only";
import { cache } from "react";
import { and, desc, eq, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { plain } from "@/lib/ai/text";

const a = schema.articles;

export const articlePath = (x: { slug: string }) => `/cam-nang/${x.slug}`;
export const toSlug = (s: string) => plain(s).replace(/ /g, "-").slice(0, 80).replace(/-+$/, "");

/** Các bài đang đăng, mới nhất trước. Trang và đầu trang cùng dùng nên chỉ đọc một lần mỗi lượt dựng trang. */
export const listArticles = cache(() =>
  db.query.articles.findMany({
    where: eq(a.published, true),
    orderBy: [desc(a.publishedAt), desc(a.createdAt)],
    columns: { id: true, slug: true, title: true, excerpt: true, zoneId: true, publishedAt: true, updatedAt: true },
    with: { zone: { columns: { code: true } } },
  }),
);
export type ArticleSummary = Awaited<ReturnType<typeof listArticles>>[number];

export const getArticle = cache((slug: string) => db.query.articles.findFirst({ where: and(eq(a.slug, slug), eq(a.published, true)), with: { zone: { columns: { code: true } } } }));

export type ArticleInput = { title: string; excerpt: string; body: string; zoneId: string | null; slug: string };
type SaveResult = { ok: true; id: string; published: boolean; touchedSite: boolean } | { ok: false; error: string };

/** publish: true = lưu và đăng, false = lưu và gỡ xuống, undefined = chỉ lưu, giữ nguyên trạng thái. */
export async function saveArticle(id: string | undefined, input: ArticleInput, publish?: boolean): Promise<SaveResult> {
  const old = id ? await db.query.articles.findFirst({ where: eq(a.id, id) }) : undefined;
  if (id && !old) return { ok: false, error: "Bài này đã bị xoá" };
  const published = publish ?? old?.published ?? false;
  if (published && !input.excerpt) return { ok: false, error: "Nhập tóm tắt trước khi đăng: Google và danh sách bài dùng phần này" };
  if (published && input.body.length < 200) return { ok: false, error: "Nội dung quá ngắn để đăng (ít nhất 200 ký tự)" };
  // Đã từng đăng thì giữ địa chỉ cũ.
  const slug = old?.publishedAt ? old.slug : toSlug(input.slug || input.title);
  if (!slug) return { ok: false, error: "Tiêu đề cần có chữ hoặc số" };
  const TAKEN = { ok: false, error: `Địa chỉ “${slug}” đã có bài khác dùng, hãy đổi phần địa chỉ` } as const;
  if (await db.query.articles.findFirst({ where: and(eq(a.slug, slug), id ? ne(a.id, id) : undefined), columns: { id: true } })) return TAKEN;
  const values = { ...input, slug, published, publishedAt: old?.publishedAt ?? (published ? new Date() : null) };
  const [row] = id
    ? await db.update(a).set(values).where(eq(a.id, id)).returning({ id: a.id })
    : await db.insert(a).values(values).onConflictDoNothing().returning({ id: a.id });
  if (!row) return id ? { ok: false, error: "Bài này đã bị xoá" } : TAKEN;
  return { ok: true, id: row.id, published, touchedSite: published || Boolean(old?.published) };
}
