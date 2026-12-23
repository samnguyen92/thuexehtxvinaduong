import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { HUB_CODE } from "@/lib/routes";
import { ArticleForm } from "./article-form";

export const metadata: Metadata = { title: "Soạn bài cẩm nang" };

export default async function EditArticle({ params }: PageProps<"/admin/cam-nang/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const isNew = id === "moi";
  if (!isNew && !z.uuid().safeParse(id).success) notFound();
  const [article, zones] = await Promise.all([
    isNew ? undefined : db.query.articles.findFirst({ where: eq(schema.articles.id, id) }),
    db.query.zones.findMany({ orderBy: [asc(schema.zones.sortOrder), asc(schema.zones.name)], columns: { id: true, name: true, code: true } }),
  ]);
  if (!isNew && !article) notFound();
  return (
    <>
      <PageHeader
        title={isNew ? "Viết bài mới" : "Sửa bài"}
        description={
          <Link href="/admin/cam-nang" className="text-primary hover:underline">
            ← Tất cả bài cẩm nang
          </Link>
        }
      />
      <ArticleForm
        key={article?.id ?? "moi"}
        article={article && { id: article.id, slug: article.slug, title: article.title, excerpt: article.excerpt, body: article.body, zoneId: article.zoneId, published: article.published, slugLocked: Boolean(article.publishedAt) }}
        zones={zones.filter((x) => x.code !== HUB_CODE)}
      />
    </>
  );
}
