import Link from "next/link";
import { dict, lp, type Locale } from "@/i18n";
import { listArticles } from "@/lib/articles";
import { HUB_CODE, listRoutePages, routePath, shortZone } from "@/lib/routes";
import { getBookingData } from "@/lib/site";
import type { Company } from "@/lib/settings";

export async function SiteFooter({ company, lang }: { company: Company; lang: Locale }) {
  const t = dict(lang).footer;
  const r = dict(lang).routes;
  const routes = listRoutePages(await getBookingData())
    .filter((p) => p.origin.code === HUB_CODE)
    .slice(0, 8);
  const guides = lang === "vi" && (await listArticles()).length > 0;
  const lines = [
    company.taxCode && `${t.taxCode}: ${company.taxCode}`,
    company.transportLicense && `${t.license}: ${company.transportLicense}`,
    company.address && `${t.address}: ${company.address}`,
    company.hotline && `Hotline: ${company.hotline}`,
    company.email && `Email: ${company.email}`,
  ].filter(Boolean);
  return (
    <footer className="bg-brand-black text-white/70">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-10 pb-6 text-sm sm:grid-cols-2 lg:grid-cols-[2fr_1.5fr_1fr]">
        <div>
          <p className="font-heading text-base font-semibold text-white">{company.name}</p>
          <ul className="mt-2 space-y-1">
            {lines.map((l) => (
              <li key={l as string}>{l}</li>
            ))}
          </ul>
        </div>
        <nav aria-label={r.listTitle}>
          <Link href={lp(lang, "/thue-xe")} className="font-heading font-semibold text-white hover:underline">
            {r.listTitle}
          </Link>
          <ul className="mt-2 grid gap-2">
            {routes.map((p) => (
              <li key={p.slug}>
                <Link href={lp(lang, routePath(p))} className="hover:text-white">
                  {r.pair(shortZone(p.origin, lang), shortZone(p.destination, lang))}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-col gap-2 lg:items-end">
          {guides && (
            <Link href="/cam-nang" className="hover:text-white">
              Cẩm nang
            </Link>
          )}
          <Link href={lp(lang, "/chinh-sach")} className="hover:text-white">
            {t.policy}
          </Link>
          <Link href={lp(lang, "/tra-cuu")} className="hover:text-white">
            {t.lookup}
          </Link>
          <Link href="/tai-xe" className="hover:text-white">
            {t.drivers}
          </Link>
        </div>
      </div>
      <p className="border-t border-white/10 px-4 pt-4 pb-20 text-center text-xs text-white/60 sm:pb-4">
        © {new Date().getFullYear()} {company.shortName}. {t.tagline}
      </p>
    </footer>
  );
}
