import type { Metadata } from "next";
import { JsonLd } from "@/components/site/json-ld";
import { RouteCard } from "@/components/site/route-card";
import { dict, isLocale, lp, zoneName } from "@/i18n";
import { HUB_CODE, listRoutePages, routePath } from "@/lib/routes";
import { getBookingData } from "@/lib/site";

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
    { title: t.fromHub(hubName), items: pages.filter((r) => r.origin.code === HUB_CODE) },
    { title: t.toHub(hubName), items: pages.filter((r) => r.destination.code === HUB_CODE) },
    { title: hub ? t.otherRoutes : t.listTitle, items: pages.filter((r) => r.origin.code !== HUB_CODE && r.destination.code !== HUB_CODE) },
  ].filter((g) => g.items.length);
  const site = process.env.APP_URL ?? "";

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <JsonLd
        graph={[
          { "@type": "ItemList", itemListElement: pages.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}${lp(lang, routePath(r))}` })) },
        ]}
      />
      <h1 className="font-heading text-3xl font-bold text-balance sm:text-4xl">{t.listTitle}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">{t.listIntro}</p>
      {groups.length === 0 && <p className="mt-6">{dict(lang).home.noRoutes}</p>}
      {groups.map((g) => (
        <section key={g.title} className="mt-8">
          <h2 className="font-heading text-xl font-semibold">{g.title}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((r) => (
              <li key={r.slug}>
                <RouteCard route={r} lang={lang} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
