import type { Metadata } from "next";
import { JsonLd } from "@/components/site/json-ld";
import { PageHero } from "@/components/site/page-hero";
import { RouteCard } from "@/components/site/route-card";
import { dict, isLocale, lp, zoneName } from "@/i18n";
import { HUB_CODE, listRoutePages, routePath } from "@/lib/routes";
import { getBookingData } from "@/lib/site";
import { heroPhoto } from "@/lib/site-photos";

export async function generateMetadata({ params }: PageProps<"/[lang]/thue-xe">): Promise<Metadata> {
  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : "vi";
  const t = dict(lang).routes;
  return {
    title: t.listMetaTitle,
    description: t.listMetaDescription,
    alternates: { canonical: lp(lang, "/thue-xe"), languages: { vi: "/thue-xe", en: "/en/thue-xe" } },
    openGraph: { title: t.listMetaTitle, description: t.listMetaDescription, images: ["/brand/og.png"] },
  };
}

export default async function RoutesPage({ params }: PageProps<"/[lang]/thue-xe">) {
  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : "vi";
  const t = dict(lang).routes;
  const data = await getBookingData();
  const pages = listRoutePages(data);
  const hub = data.zones.find((z) => z.code === HUB_CODE);
  const hubName = hub ? zoneName(hub, lang) : "";
  const groups = [
    { id: "tu-tphcm", title: t.fromHub(hubName), items: pages.filter((r) => r.origin.code === HUB_CODE) },
    { id: "ve-tphcm", title: t.toHub(hubName), items: pages.filter((r) => r.destination.code === HUB_CODE) },
    { id: "tuyen-khac", title: hub ? t.otherRoutes : t.listTitle, items: pages.filter((r) => r.origin.code !== HUB_CODE && r.destination.code !== HUB_CODE) },
  ].filter((g) => g.items.length);
  const site = process.env.APP_URL ?? "";

  return (
    <main>
      <JsonLd
        graph={[
          { "@type": "ItemList", itemListElement: pages.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}${lp(lang, routePath(r))}` })) },
        ]}
      />
      <PageHero title={t.listMetaTitle} crumb={t.listTitle} intro={t.listIntro} lang={lang} src={heroPhoto("PHAN_THIET")} />
      <div className="mx-auto max-w-6xl px-4 pb-14 sm:pb-20">
      {groups.length === 0 && <p className="mt-6">{dict(lang).home.noRoutes}</p>}
      {groups.map((g) => (
        <section key={g.title} id={g.id} className="scroll-mt-20 pt-10 sm:pt-14">
          <h2 className="font-heading text-2xl font-bold sm:text-3xl">{g.title}</h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((r) => (
              <li key={r.slug}>
                <RouteCard route={r} lang={lang} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      </div>
    </main>
  );
}
