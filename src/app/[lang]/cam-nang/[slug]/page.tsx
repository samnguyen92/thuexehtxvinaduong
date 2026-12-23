import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronRight, Phone } from "lucide-react";
import { ArticleBody } from "@/components/site/article-body";
import { ArticleSection } from "@/components/site/article-list";
import { JsonLd } from "@/components/site/json-ld";
import { Button } from "@/components/ui/button";
import { dict } from "@/i18n";
import { readingMinutes } from "@/lib/article-text";
import { articlePath, getArticle, listArticles } from "@/lib/articles";
import { coverOf } from "@/lib/guide-images";
import { formatVnd } from "@/lib/labels";
import { telHref } from "@/lib/phone";
import { HUB_CODE, listRoutePages, routePath, shortZone } from "@/lib/routes";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";

// Đăng, sửa bài và đổi giá đều gọi revalidateSite(); mốc này chỉ để phòng hờ.
export const revalidate = 3600;
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  return params.lang === "vi" ? (await listArticles()).map((a) => ({ slug: a.slug })) : [];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/cam-nang/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  const article = lang === "vi" && (await getArticle(slug));
  if (!article) return {};
  const { title, excerpt: description } = article;
  return {
    title,
    description,
    alternates: { canonical: articlePath(article) },
    openGraph: {
      type: "article",
      siteName: "HTX Vinaduong",
      title,
      description,
      images: [{ url: coverOf(article.zone?.code).src, width: 1200, height: 630 }],
      publishedTime: article.publishedAt?.toISOString(),
      modifiedTime: article.updatedAt.toISOString(),
    },
  };
}

const day = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

export default async function ArticlePage({ params }: PageProps<"/[lang]/cam-nang/[slug]">) {
  const { lang, slug } = await params;
  if (lang !== "vi") redirect("/en");
  const article = await getArticle(slug);
  if (!article) notFound();
  const [all, data, company] = await Promise.all([listArticles(), getBookingData(), getSetting("company")]);
  const route = article.zoneId ? listRoutePages(data).find((r) => r.origin.code === HUB_CODE && r.destination.id === article.zoneId) : undefined;
  const t = dict("vi");
  // Bài cùng nơi đến lên trước, còn lại theo thứ tự mới nhất.
  const same = (x: { zoneId: string | null }) => Number(article.zoneId !== null && x.zoneId === article.zoneId);
  const more = all.filter((x) => x.id !== article.id).sort((x, y) => same(y) - same(x)).slice(0, 3);
  const cover = coverOf(article.zone?.code);
  const site = process.env.APP_URL ?? "";
  const org = { "@type": "Organization", name: company.name, url: site };

  return (
    <main className="pb-12 sm:pb-16">
      <JsonLd
        graph={[
          {
            "@type": "Article",
            headline: article.title,
            description: article.excerpt,
            image: `${site}${cover.src}`,
            inLanguage: "vi",
            mainEntityOfPage: `${site}${articlePath(article)}`,
            datePublished: article.publishedAt?.toISOString(),
            dateModified: article.updatedAt.toISOString(),
            author: org,
            publisher: org,
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: t.routes.home, item: `${site}/` },
              { "@type": "ListItem", position: 2, name: "Cẩm nang", item: `${site}/cam-nang` },
              { "@type": "ListItem", position: 3, name: article.title },
            ],
          },
        ]}
      />
      <article className="mx-auto max-w-3xl px-4 pt-6 sm:pt-10">
        <nav aria-label={t.routes.breadcrumb} className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          <Link href="/" className="hover:text-foreground">
            {t.routes.home}
          </Link>
          <ChevronRight className="size-4" />
          <Link href="/cam-nang" className="hover:text-foreground">
            Cẩm nang
          </Link>
        </nav>
        <h1 className="mt-3 font-heading text-[1.75rem] leading-tight font-bold text-balance break-words sm:text-4xl">{article.title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Cập nhật {day.format(article.updatedAt)} · {readingMinutes(article.body)} phút đọc
        </p>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{article.excerpt}</p>
        <Image src={cover.src} alt={cover.alt} width={1200} height={630} preload sizes="(min-width: 768px) 736px, 100vw" className="mt-6 h-auto w-full rounded-2xl" />
        <div className="mt-8">
          <ArticleBody body={article.body} />
        </div>
        <aside className="mt-10 rounded-2xl bg-brand-black p-5 text-white sm:p-7">
          <h2 className="font-heading text-xl font-semibold text-balance">
            {route ? `Thuê xe riêng ${shortZone(route.origin, "vi")} đi ${shortZone(route.destination, "vi")}` : "Thuê xe riêng có tài xế"}
          </h2>
          {route ? (
            <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
              {route.prices.map((p) => (
                <li key={p.vehicleType}>
                  <span className="block text-sm text-white/70">{t.common.vehicle[p.vehicleType]}, một chiều</span>
                  <b className="font-heading text-2xl tabular-nums">{formatVnd(p.price)}</b>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-3 text-sm text-white/70">Giá trọn gói cho cả xe, đã gồm xăng, cầu đường và tài xế.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button size="lg" className="h-12 px-6 text-base" nativeButton={false} render={<Link href={route ? routePath(route) : "/#dat-xe"} />}>
              Xem giá và đặt xe
            </Button>
            {company.hotline && (
              <a href={telHref(company.hotline)} className="flex h-12 items-center gap-2 rounded-lg border border-white/30 px-5 font-medium hover:bg-white/10">
                <Phone className="size-4" /> {company.hotline}
              </a>
            )}
          </div>
        </aside>
      </article>
      <ArticleSection articles={more} title="Đọc thêm" />
    </main>
  );
}
