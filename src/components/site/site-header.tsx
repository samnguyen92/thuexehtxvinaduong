import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Phone } from "lucide-react";
import { dict, lp, zoneName, type Locale } from "@/i18n";
import { listArticles } from "@/lib/articles";
import { formatVnd } from "@/lib/labels";
import { telHref } from "@/lib/phone";
import { HUB_CODE, listRoutePages, routePath } from "@/lib/routes";
import { getBookingData } from "@/lib/site";
import { CAR_PHOTOS, placePhoto } from "@/lib/site-photos";
import { VEHICLE_PAGES } from "@/lib/vehicle-pages";
import { LangSwitch } from "./lang-switch";
import { MobileMenu } from "./mobile-menu";
import { NavMenu } from "./nav-menu";

const LINK = "rounded-md px-3 py-2 text-white/80 hover:bg-white/10 hover:text-white";
const ITEM = "flex items-center gap-3 rounded-xl p-2 hover:bg-muted";

export async function SiteHeader({ hotline, lang }: { hotline: string; lang: Locale }) {
  const d = dict(lang);
  const t = d.header;
  // Cẩm nang chỉ có tiếng Việt, và chỉ vào menu khi đã đăng bài.
  const guides = lang === "vi" && (await listArticles()).length > 0;
  const routes = listRoutePages(await getBookingData())
    .filter((r) => r.origin.code === HUB_CODE)
    .slice(0, 8);
  const links = [
    { href: lp(lang, "/chuyen-xe"), label: t.trips },
    ...(guides ? [{ href: "/cam-nang", label: t.guides }] : []),
    { href: lp(lang, "/gioi-thieu"), label: t.about },
    { href: lp(lang, "/lien-he"), label: t.contact },
  ];
  const lookup = { href: lp(lang, "/tra-cuu"), label: t.lookup };
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-brand-black text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
        <Link href={lp(lang, "/")} className="flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-md bg-white">
            <Image src="/brand/logo-256.png" alt="" width={34} height={31} priority />
          </span>
          <span className="leading-tight">
            <span className="block text-[10px] font-medium tracking-wider whitespace-nowrap text-white/60">{t.company}</span>
            <span className="block font-heading text-base font-bold tracking-wide">VINADUONG</span>
          </span>
        </Link>
        <nav className="ml-4 hidden items-center text-sm font-medium whitespace-nowrap xl:flex">
          <NavMenu href={lp(lang, "/thue-xe")} label={t.routes} className="w-[34rem]">
            <ul className="grid grid-cols-2 gap-1">
              {routes.map((r) => (
                <li key={r.slug}>
                  <Link href={lp(lang, routePath(r))} className={ITEM}>
                    <Image src={placePhoto(r.destination.code)} alt="" width={64} height={48} className="h-12 w-16 rounded-lg object-cover" />
                    <span>
                      <span className="block font-semibold">{zoneName(r.destination, lang)}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {d.home.from} {formatVnd(r.from)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between border-t px-2 pt-3 pb-1 font-medium text-primary">
              <Link href={lp(lang, "/thue-xe")} className="flex items-center gap-1 hover:underline">
                {t.allRoutes} <ArrowRight className="size-4" />
              </Link>
              <Link href={lp(lang, "/#bang-gia")} className="hover:underline">
                {t.priceTable}
              </Link>
            </div>
          </NavMenu>
          <NavMenu href={lp(lang, VEHICLE_PAGES[1].path)} label={t.vehicles} className="w-80">
            <ul className="grid gap-1">
              {VEHICLE_PAGES.map((v) => (
                <li key={v.path}>
                  <Link href={lp(lang, v.path)} className={ITEM}>
                    <Image src={CAR_PHOTOS[v.vehicleType]} alt="" width={80} height={56} className="h-14 w-20 rounded-lg object-cover" />
                    <span className="whitespace-normal">
                      <span className="block font-semibold">{d.home.fleet[v.vehicleType].title}</span>
                      <span className="text-muted-foreground">{d.home.fleet[v.vehicleType].fit}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </NavMenu>
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={LINK}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 text-sm whitespace-nowrap">
          <Link href={lookup.href} className={`hidden xl:block ${LINK}`}>
            {lookup.label}
          </Link>
          <Suspense>
            <LangSwitch lang={lang} />
          </Suspense>
          {hotline ? (
            <a
              href={telHref(hotline)}
              aria-label={`${t.call} ${hotline}`}
              className="flex h-11 items-center gap-1.5 rounded-full bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Phone className="size-4" />
              <span className="hidden tabular-nums min-[400px]:inline">{hotline}</span>
            </a>
          ) : (
            <Link href={lp(lang, "/#dat-xe")} className="flex h-11 items-center rounded-full bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90">
              {t.book}
            </Link>
          )}
          <MobileMenu
            book={{ href: lp(lang, "/#dat-xe"), label: t.book }}
            groups={[
              { title: t.routes, links: [...routes.map((r) => ({ href: lp(lang, routePath(r)), label: zoneName(r.destination, lang) })), { href: lp(lang, "/thue-xe"), label: t.allRoutes }, { href: lp(lang, "/#bang-gia"), label: t.priceTable }] },
              { title: t.vehicles, links: VEHICLE_PAGES.map((v) => ({ href: lp(lang, v.path), label: d.home.fleet[v.vehicleType].title })) },
            ]}
            links={[...links, lookup]}
            driver={{ href: "/tai-xe", label: t.drivers }}
            hotline={hotline}
            label={t.menu}
          />
        </div>
      </div>
    </header>
  );
}
