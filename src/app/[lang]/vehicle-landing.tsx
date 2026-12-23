import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { FaqList, faqJsonLd } from "@/components/site/faq-list";
import { JsonLd } from "@/components/site/json-ld";
import { PageHero } from "@/components/site/page-hero";
import { TrustGrid } from "@/components/site/trust-grid";
import { dict, lp, zoneName, type Locale } from "@/i18n";
import { formatVnd } from "@/lib/labels";
import { maxDiscountOf, returnOfferOf } from "@/lib/pricing";
import { HUB_CODE, listRoutePages, routePath } from "@/lib/routes";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { CAR_PHOTOS } from "@/lib/site-photos";
import { formatDuration } from "@/lib/time";
import { VEHICLE_PAGES, type VehiclePageInfo } from "@/lib/vehicle-pages";
import { BookingForm } from "./booking-form";

/** Các tuyến từ TP.HCM có giá cho loại xe này. */
async function fares(info: VehiclePageInfo) {
  const data = await getBookingData();
  const rows = listRoutePages(data).flatMap((route) => {
    const price = route.prices.find((p) => p.vehicleType === info.vehicleType)?.price;
    return route.origin.code === HUB_CODE && price ? [{ route, price }] : [];
  });
  return { data, rows };
}

export async function vehicleMetadata(info: VehiclePageInfo, lang: Locale): Promise<Metadata> {
  const t = dict(lang).vehiclePage;
  const { rows } = await fares(info);
  const title = rows.length ? t.metaTitle(info.seats, formatVnd(Math.min(...rows.map((r) => r.price)))) : t.title(info.seats);
  const description = t.metaDescription(info.seats, rows.slice(0, 5).map((r) => zoneName(r.route.destination, lang)).join(", "));
  return {
    title,
    description,
    alternates: { canonical: lp(lang, info.path), languages: { vi: info.path, en: lp("en", info.path) } },
    openGraph: { type: "website", siteName: "HTX Vinaduong", title, description, images: ["/brand/og.png"] },
  };
}

const SECTION = "mx-auto max-w-6xl px-4";
const H2 = "font-heading text-2xl font-bold text-balance sm:text-3xl";

export async function VehicleLanding({ info, lang }: { info: VehiclePageInfo; lang: Locale }) {
  const [{ data, rows }, rules, company] = await Promise.all([fares(info), getSetting("booking_rules"), getSetting("company")]);
  const d = dict(lang);
  const t = d.vehiclePage;
  const car = d.home.fleet[info.vehicleType];
  const other = VEHICLE_PAGES.find((v) => v !== info)!;
  const returnOffer = returnOfferOf(rules);
  const faq = [
    ...(rows.length ? [{ q: t.faqPriceQ(info.seats), a: t.faqPriceA(rows.map((r) => `${zoneName(r.route.destination, lang)} ${formatVnd(r.price)}`).join(", ")) }] : []),
    { q: t.faqSelfQ, a: t.faqSelfA },
    ...d.home
      .faq({ deposit: rules.depositRequired, feePercent: rules.feePercent, freeCancelHours: rules.freeCancelHours, minLeadHours: rules.minLeadHours, returnOffer })
      .filter((f) => ["shared", "roundtrip", "deposit", "lead"].includes(f.id)),
  ];
  const site = process.env.APP_URL ?? "";
  const url = `${site}${lp(lang, info.path)}`;
  return (
    <main>
      <JsonLd
        graph={[
          {
            "@type": "Service",
            name: t.title(info.seats),
            serviceType: t.title(info.seats),
            url,
            provider: { "@type": "LocalBusiness", "@id": `${site}/#htx`, name: company.name, url: site, ...(company.hotline ? { telephone: company.hotline } : {}) },
            areaServed: data.zones.map((z) => zoneName(z, lang)),
            offers: rows.map((r) => ({ "@type": "Offer", name: `${zoneName(r.route.origin, lang)} – ${zoneName(r.route.destination, lang)}`, price: r.price, priceCurrency: "VND" })),
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: d.routes.home, item: `${site}${lp(lang, "/")}` },
              { "@type": "ListItem", position: 2, name: t.title(info.seats) },
            ],
          },
          faqJsonLd(faq),
        ]}
      />
      <PageHero title={t.title(info.seats)} accent={t.accent} intro={`${car.fit}. ${car.text}`} lang={lang}>
        <div id="dat-xe" className="scroll-mt-20 rounded-2xl bg-background p-4 text-foreground shadow-2xl sm:p-6">
          <h2 className="mb-4 font-heading text-xl font-semibold">{d.home.bookTitle}</h2>
          {data.routes.length ? (
            <BookingForm
              key={info.path}
              zones={data.zones}
              routes={data.routes}
              maxDiscount={maxDiscountOf(rules)}
              minLeadHours={rules.minLeadHours}
              feePercent={rules.feePercent}
              deposit={rules.depositRequired}
              returnOffer={returnOffer}
              hotline={company.hotline}
              initialVehicle={info.vehicleType}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{d.home.noRoutes}</p>
          )}
        </div>
      </PageHero>

      {rows.length > 0 && (
        <section className={`${SECTION} pt-12 sm:pt-16`}>
          <h2 className={H2}>{t.priceTitle(info.seats)}</h2>
          <p className="mt-2 text-muted-foreground">{d.routes.priceIntro}</p>
          <ul className="mt-6 divide-y overflow-hidden rounded-2xl border bg-background">
            {rows.map(({ route, price }) => (
              <li key={route.slug}>
                <Link href={lp(lang, routePath(route))} className="flex items-center gap-4 px-4 py-4 hover:bg-muted/60 sm:px-6">
                  <span className="flex-1">
                    <span className="block font-heading font-semibold">{d.routes.pair(zoneName(route.origin, lang), zoneName(route.destination, lang))}</span>
                    <span className="text-sm text-muted-foreground">
                      {[route.distanceKm && `${route.distanceKm} km`, route.durationMinutes && formatDuration(route.durationMinutes, lang)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="font-heading text-lg font-bold text-primary tabular-nums">{formatVnd(price)}</span>
                  <ArrowRight className="hidden size-4 text-muted-foreground sm:block" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`${SECTION} grid items-center gap-6 pt-12 sm:pt-16 lg:grid-cols-2 lg:gap-12`}>
        <div className="relative aspect-[16/10] overflow-hidden rounded-2xl">
          <Image src={CAR_PHOTOS[info.vehicleType]} alt="" fill sizes="(min-width: 1024px) 552px, 100vw" className="object-cover" />
          <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white">{d.home.illustration}</span>
        </div>
        <div>
          <h2 className={H2}>{t.chooseTitle(info.seats)}</h2>
          <ul className="mt-5 grid gap-3">
            {t.reasons[info.vehicleType].map((x) => (
              <li key={x} className="flex gap-2.5">
                <Check className="mt-0.5 size-5 shrink-0 text-primary" /> {x}
              </li>
            ))}
          </ul>
          <Link href={lp(lang, other.path)} className="mt-5 inline-flex items-center gap-1 py-2 font-medium text-primary hover:underline">
            {t.other(other.seats)} <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      <TrustGrid company={company} lang={lang} />

      <section className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <h2 className={H2}>{d.home.faqTitle}</h2>
        <FaqList items={faq} />
      </section>
    </main>
  );
}
