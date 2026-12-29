import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Armchair, ArrowRight, Baby, Briefcase, CarFront, CircleUserRound, Luggage, PiggyBank, Tag, Users } from "lucide-react";
import { CarFacts } from "@/components/site/car-facts";
import { FaqList, faqJsonLd } from "@/components/site/faq-list";
import { JsonLd } from "@/components/site/json-ld";
import { PageHero } from "@/components/site/page-hero";
import { Perks } from "@/components/site/perks";
import { PlaceCard } from "@/components/site/place-card";
import { TrustGrid } from "@/components/site/trust-grid";
import { dict, lp, zoneName, type Locale } from "@/i18n";
import { formatVnd } from "@/lib/labels";
import { maxDiscountOf, returnOfferOf } from "@/lib/pricing";
import { HUB_CODE, listRoutePages } from "@/lib/routes";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { CAR_PHOTOS } from "@/lib/site-photos";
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

const FAQ_ICONS = { price: Tag, self: CircleUserRound, full: Users, shared: CarFront };
/** Icon theo thứ tự các lý do trong từ điển. */
const REASON_ICONS = { "4_SEAT": [Users, Briefcase, PiggyBank], "7_SEAT": [Baby, Luggage, Armchair] };

const SECTION = "mx-auto max-w-6xl px-4";
const H2 = "font-heading text-2xl font-bold text-balance sm:text-3xl";

export async function VehicleLanding({ info, lang }: { info: VehiclePageInfo; lang: Locale }) {
  const [{ data, rows }, rules, company] = await Promise.all([fares(info), getSetting("booking_rules"), getSetting("company")]);
  const d = dict(lang);
  const t = d.vehiclePage;
  const other = VEHICLE_PAGES.find((v) => v !== info)!;
  const returnOffer = returnOfferOf(rules);
  const faq = [
    ...(rows.length ? [{ id: "price", q: t.faqPriceQ(info.seats), a: t.faqPriceA(rows.map((r) => `${zoneName(r.route.destination, lang)} ${formatVnd(r.price)}`).join(", ")) }] : []),
    { id: "full", q: t.faqFullQ(info.seats), a: t.faqFullA[info.vehicleType] },
    { id: "self", q: t.faqSelfQ, a: t.faqSelfA },
    ...d.home
      .faq({ deposit: rules.depositRequired, feePercent: rules.feePercent, freeCancelHours: rules.freeCancelHours, minLeadHours: rules.minLeadHours, returnOffer })
      .filter((f) => f.id === "shared"),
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
      <PageHero title={t.title(info.seats)} accent={t.accent} lang={lang} lead={
          <>
            <CarFacts vehicle={info.vehicleType} lang={lang} className="mt-4 flex gap-6" />
            <Perks lang={lang} returnPercent={returnOffer?.discountPercent} className="hidden sm:grid" />
          </>
        }>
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
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
            {rows.map(({ route }) => (
              <li key={route.slug}>
                <PlaceCard route={{ ...route, prices: route.prices.filter((x) => x.vehicleType === info.vehicleType) }} lang={lang} />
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
            {t.reasons[info.vehicleType].map((x, i) => {
              const Icon = REASON_ICONS[info.vehicleType][i];
              return (
                <li key={x} className="flex items-center gap-4 text-lg font-medium">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-6" />
                  </span>
                  {x}
                </li>
              );
            })}
          </ul>
          <Link href={lp(lang, other.path)} className="mt-5 inline-flex items-center gap-1 py-2 font-medium text-primary hover:underline">
            {t.other(other.seats)} <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      <TrustGrid company={company} lang={lang} />

      <section className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <h2 className={H2}>{d.home.faqTitle}</h2>
        <FaqList items={faq} icons={FAQ_ICONS} />
      </section>
    </main>
  );
}
