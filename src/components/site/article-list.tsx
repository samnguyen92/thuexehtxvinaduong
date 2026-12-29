import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { articlePath, type ArticleSummary } from "@/lib/articles";
import { coverOf } from "@/lib/guide-images";

/** Lưới bài cẩm nang. `compact`: chỉ hình và tiêu đề, một bài thì thẻ nằm ngang. Cẩm nang chỉ có tiếng Việt nên chữ để thẳng ở đây. */
export function ArticleGrid({ articles, heading: H = "h3", compact = false }: { articles: ArticleSummary[]; heading?: "h2" | "h3"; compact?: boolean }) {
  const wide = compact && articles.length === 1;
  return (
    <ul className={`mt-6 grid gap-4 ${wide ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
      {articles.map((x) => (
        <li key={x.id} className="min-w-0">
          <Link href={articlePath(x)} className={`group flex h-full flex-col overflow-hidden rounded-2xl border bg-background transition-colors hover:border-primary ${wide ? "sm:flex-row sm:items-center" : ""}`}>
            {/* Hình bìa chỉ để trang trí, tiêu đề ngay dưới đã nói đủ. */}
            <Image src={coverOf(x.zone?.code).src} alt="" width={1200} height={630} sizes="(min-width: 1024px) 368px, (min-width: 640px) 50vw, 100vw" className={`aspect-[1200/630] w-full object-cover ${wide ? "sm:w-1/2" : ""}`} />
            <div className={`flex flex-1 flex-col gap-2 p-5 ${wide ? "sm:p-10" : ""}`}>
              <H className={`flex-1 font-heading text-lg leading-snug font-semibold text-balance break-words group-hover:text-primary ${wide ? "sm:text-2xl" : ""}`}>{x.title}</H>
              {!compact && <span className="flex-1 text-sm leading-relaxed text-muted-foreground">{x.excerpt}</span>}
              <span className="flex items-center gap-1 pt-1 text-sm font-medium text-primary">
                Đọc bài <ArrowRight className="size-4" />
              </span>
            </div>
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
      <ArticleGrid articles={articles} compact />
    </section>
  );
}
