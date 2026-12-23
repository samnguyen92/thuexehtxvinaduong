import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ExternalLink, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db, schema } from "@/db";
import { articlePath } from "@/lib/articles";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Cẩm nang" };

export default async function AdminArticles() {
  await requireAdmin();
  const a = schema.articles;
  const rows = await db
    .select({ id: a.id, slug: a.slug, title: a.title, excerpt: a.excerpt, published: a.published, updatedAt: a.updatedAt, zone: schema.zones.name })
    .from(a)
    .leftJoin(schema.zones, eq(a.zoneId, schema.zones.id))
    .orderBy(a.published, desc(a.updatedAt));
  return (
    <>
      <PageHeader
        title="Cẩm nang"
        description="Bài viết giúp khách tìm thấy HTX trên Google. Bài nháp chỉ bạn thấy, bấm Đăng thì bài mới lên website."
        actions={
          <Button nativeButton={false} render={<Link href="/admin/cam-nang/moi" />}>
            <Plus /> Viết bài mới
          </Button>
        }
      />
      <ul className="divide-y rounded-xl border bg-background">
        {rows.length === 0 && <li className="p-10 text-center text-sm text-muted-foreground">Chưa có bài nào.</li>}
        {rows.map((x) => (
          <li key={x.id} className="grid gap-1 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/admin/cam-nang/${x.id}`} className="font-medium break-words hover:text-primary hover:underline">
                {x.title}
              </Link>
              <Badge variant={x.published ? "default" : "secondary"}>{x.published ? "Đang đăng" : "Bản nháp"}</Badge>
            </div>
            {x.excerpt && <p className="max-w-3xl text-sm text-muted-foreground">{x.excerpt}</p>}
            <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              <span>{x.zone ?? "Không gắn tuyến"}</span>
              <span>sửa {formatDateTime(x.updatedAt)}</span>
              {x.published && (
                <a href={articlePath(x)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-primary underline">
                  Xem trên web <ExternalLink className="size-3" />
                </a>
              )}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
