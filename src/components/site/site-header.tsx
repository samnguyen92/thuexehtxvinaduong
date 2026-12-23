import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { Phone } from "lucide-react";
import { dict, lp, type Locale } from "@/i18n";
import { listArticles } from "@/lib/articles";
import { telHref } from "@/lib/phone";
import { LangSwitch } from "./lang-switch";
import { MobileMenu } from "./mobile-menu";

export async function SiteHeader({ hotline, lang }: { hotline: string; lang: Locale }) {
  const t = dict(lang).header;
  // Cẩm nang chỉ có tiếng Việt, và chỉ vào menu khi đã đăng bài.
  const guides = lang === "vi" && (await listArticles()).length > 0;
  const links = [
    { href: lp(lang, "/#bang-gia"), label: t.prices },
    { href: lp(lang, "/chuyen-xe"), label: t.trips },
    ...(guides ? [{ href: "/cam-nang", label: "Cẩm nang" }] : []),
    { href: lp(lang, "/tra-cuu"), label: t.lookup },
    { href: lp(lang, "/#hoi-dap"), label: t.faq },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-brand-black text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
        <Link href={lp(lang, "/")} className="flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-md bg-white">
            <Image src="/brand/logo-256.png" alt="" width={34} height={31} priority />
          </span>
          <span className="leading-tight">
            <span className="block text-[10px] font-medium tracking-wider text-white/60">{t.company}</span>
            <span className="block font-heading text-base font-bold tracking-wide">VINADUONG</span>
          </span>
        </Link>
        <nav className="ml-6 hidden items-center gap-1 text-sm font-medium whitespace-nowrap xl:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-2 text-white/80 hover:bg-white/10 hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 text-sm">
          <Link href="/tai-xe" className="hidden rounded-md px-3 py-2 whitespace-nowrap text-white/70 hover:bg-white/10 hover:text-white xl:block">
            {t.drivers}
          </Link>
          <Suspense>
            <LangSwitch lang={lang} />
          </Suspense>
          {hotline && (
            <a
              href={telHref(hotline)}
              aria-label={`${t.call} ${hotline}`}
              className="flex h-11 items-center gap-1.5 rounded-full bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Phone className="size-4" />
              <span className="hidden tabular-nums min-[400px]:inline">{hotline}</span>
            </a>
          )}
          <MobileMenu links={[{ href: lp(lang, "/#dat-xe"), label: t.book }, ...links, { href: "/tai-xe", label: t.drivers }]} hotline={hotline} label={t.menu} />
        </div>
      </div>
    </header>
  );
}
