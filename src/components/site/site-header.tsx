import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { CarFront, Phone, Route, Search } from "lucide-react";
import { dict, lp, type Locale } from "@/i18n";
import { LangSwitch } from "./lang-switch";

export function SiteHeader({ hotline, lang }: { hotline: string; lang: Locale }) {
  const t = dict(lang).header;
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-brand-black/95 text-white backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <Link href={lp(lang, "/")} className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-md bg-white">
            <Image src="/brand/logo-256.png" alt="" width={30} height={28} />
          </span>
          <span className="leading-tight">
            <span className="block text-[10px] font-medium tracking-wider text-white/60">{t.company}</span>
            <span className="block font-heading text-sm font-bold tracking-wide">VINADUONG</span>
          </span>
        </Link>
        <nav className="ml-auto flex items-center gap-1 text-sm">
          <Link href={lp(lang, "/chuyen-xe")} className="flex items-center gap-1.5 rounded-md px-3 py-2 text-white/80 hover:bg-white/10 hover:text-white">
            <Route className="size-4" />
            <span className="hidden sm:inline">{t.trips}</span>
          </Link>
          <Link href={lp(lang, "/tra-cuu")} className="flex items-center gap-1.5 rounded-md px-3 py-2 text-white/80 hover:bg-white/10 hover:text-white">
            <Search className="size-4" />
            <span className="hidden sm:inline">{t.lookup}</span>
          </Link>
          <Link href="/tai-xe" className="hidden items-center gap-1.5 rounded-md px-3 py-2 text-white/80 hover:bg-white/10 hover:text-white md:flex">
            <CarFront className="size-4" />
            <span>{t.drivers}</span>
          </Link>
          <Suspense>
            <LangSwitch lang={lang} />
          </Suspense>
          {hotline && (
            <a
              href={`tel:${hotline.replace(/\s/g, "")}`}
              className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 font-medium hover:bg-primary/90"
            >
              <Phone className="size-4" />
              <span className="hidden min-[400px]:inline">{hotline}</span>
            </a>
          )}
        </nav>
      </div>
      {/* Điện thoại: hàng trên đã đầy, lối vào cho tài xế nằm ở dòng riêng. */}
      <Link
        href="/tai-xe"
        className="flex items-center justify-center gap-1.5 border-t border-white/10 py-1.5 text-xs text-white/80 hover:text-white md:hidden"
      >
        <CarFront className="size-3.5" /> {dict(lang).footer.drivers}
      </Link>
    </header>
  );
}
