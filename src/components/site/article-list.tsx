import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { articlePath, type ArticleSummary } from "@/lib/articles";

/** Lưới bài cẩm nang. Cẩm nang chỉ có tiếng Việt nên chữ để thẳng ở đây. */
export function ArticleGrid({ articles, heading: H = "h3" }: { articles: ArticleSummary[]; heading?: "h2" | "h3" }) {
  return (
    <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {articles.map((x) => (
        <li key={x.id} className="min-w-0">
          <Link href={articlePath(x)} className="group flex h-full flex-col gap-2 rounded-xl border bg-background p-5 transition-colors hover:border-primary">
            <H className="font-heading text-lg leading-snug font-semibold text-balance break-words group-hover:text-primary">{x.title}</H>
            <p className="flex-1 text-sm leading-relaxed text-muted-foreground">{x.excerpt}</p>
            <span className="flex items-center gap-1 pt-1 text-sm font-medium text-primary">
              Đọc bài <ArrowRight className="size-4" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Mục cẩm nang trên trang chủ và trang tuyến. Chưa có bài thì không hiện gì. */
export function ArticleSection({ articles, title }: { articles: ArticleSummary[]; title: string }) {
  if (!articles.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-12 sm:pt-16">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-heading text-2xl font-bold text-balance sm:text-3xl">{title}</h2>
        <Link href="/cam-nang" className="flex items-center gap-1 font-medium text-primary">
          Tất cả bài <ArrowRight className="size-4" />
        </Link>
      </div>
      <ArticleGrid articles={articles} />
    </section>
  );
}
