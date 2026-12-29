import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { dict, lp, type Locale } from "@/i18n";
import { HeroBackdrop } from "./hero-backdrop";

/** Đầu trang nền ảnh tối cho các trang phụ. */
export function PageHero({ title, accent, crumb = title, intro, lead, lang, src, children }: { title: string; accent?: string; crumb?: string; intro?: string; /** Icon hay hình dưới tiêu đề. */ lead?: ReactNode; lang: Locale; src?: string; children?: ReactNode }) {
  const t = dict(lang).routes;
  return (
    <section className="relative isolate overflow-hidden bg-brand-black text-white">
      <HeroBackdrop src={src} />
      <div className={`mx-auto max-w-6xl px-4 ${children ? "grid gap-6 py-6 lg:grid-cols-[1fr_28rem] lg:items-start lg:gap-12 lg:py-12" : "py-10 sm:py-16"}`}>
        <div>
          <nav aria-label={t.breadcrumb} className="flex items-center gap-1 text-sm text-white/70">
            <Link href={lp(lang, "/")} className="hover:text-white">
              {t.home}
            </Link>
            <ChevronRight className="size-4" />
            <span aria-current="page">{crumb}</span>
          </nav>
          <h1 className="mt-3 font-heading text-[1.75rem] leading-tight font-bold text-balance sm:text-4xl lg:text-5xl">
            {title} {accent && <span className="block text-primary brightness-125">{accent}</span>}
          </h1>
          {intro && <p className="mt-4 max-w-xl text-white/85 sm:text-lg">{intro}</p>}
          {lead}
        </div>
        {children}
      </div>
    </section>
  );
}
