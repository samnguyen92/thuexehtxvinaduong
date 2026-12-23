import Link from "next/link";
import { dict, lp, type Locale } from "@/i18n";
import { listArticles } from "@/lib/articles";
import { HUB_CODE, listRoutePages, routePath, shortZone } from "@/lib/routes";
import { getBookingData } from "@/lib/site";
import type { Company } from "@/lib/settings";
import { VEHICLE_PAGES } from "@/lib/vehicle-pages";

export async function SiteFooter({ company, lang }: { company: Company; lang: Locale }) {
  const d = dict(lang);
  const t = d.footer;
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
  const groups = [
    { title: t.popular, links: routes.map((p) => ({ href: lp(lang, routePath(p)), label: d.routes.pair(shortZone(p.origin, lang), shortZone(p.destination, lang)) })) },
    {
      title: t.services,
      links: [
        ...VEHICLE_PAGES.map((v) => ({ href: lp(lang, v.path), label: d.vehiclePage.title(v.seats) })),
        { href: lp(lang, "/thue-xe"), label: d.header.allRoutes },
        { href: lp(lang, "/thue-xe#ve-tphcm"), label: t.toHub },
        { href: lp(lang, "/chuyen-xe"), label: d.header.trips },
        { href: lp(lang, "/#bang-gia"), label: d.header.priceTable },
      ],
    },
    {
      title: t.info,
      links: [
        { href: lp(lang, "/gioi-thieu"), label: d.header.about },
        ...(guides ? [{ href: "/cam-nang", label: d.header.guides }] : []),
        { href: lp(lang, "/#hoi-dap"), label: d.header.faq },
        { href: lp(lang, "/chinh-sach"), label: t.policy },
        { href: lp(lang, "/tra-cuu"), label: t.lookup },
        { href: lp(lang, "/lien-he"), label: d.header.contact },
        { href: "/tai-xe", label: t.drivers },
      ],
    },
  ];
  return (
    <footer className="bg-brand-black text-white/70">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-4 pt-12 pb-10 text-sm lg:grid-cols-[1.6fr_1fr_1.1fr_1.1fr]">
        <div className="col-span-2 lg:col-span-1 lg:pr-6">
          <p className="font-heading text-base font-semibold text-white">{company.name}</p>
          <p className="mt-2 leading-relaxed">{t.tagline}</p>
          <ul className="mt-3 space-y-1.5">
            {lines.map((l) => (
              <li key={l as string}>{l}</li>
            ))}
          </ul>
        </div>
        {groups.map((g) => (
          <nav key={g.title} aria-label={g.title} className="last:col-span-2 lg:last:col-span-1">
            <p className="font-heading font-semibold text-white">{g.title}</p>
            <ul className={`mt-2 grid ${g.title === t.info ? "grid-cols-2 gap-x-6 lg:grid-cols-1" : ""}`}>
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="block py-1.5 hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p className="border-t border-white/10 px-4 pt-4 pb-20 text-center text-xs text-white/60 sm:pb-4">
        © {new Date().getFullYear()} {company.shortName}
      </p>
    </footer>
  );
}
