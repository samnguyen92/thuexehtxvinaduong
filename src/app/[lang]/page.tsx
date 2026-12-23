import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Phone } from "lucide-react";
import { ArticleSection } from "@/components/site/article-list";
import { listArticles } from "@/lib/articles";
import { BookRouteLink } from "@/components/site/book-route-link";
import { FaqList, faqJsonLd } from "@/components/site/faq-list";
import { JsonLd } from "@/components/site/json-ld";
import { HeroBackdrop } from "@/components/site/hero-backdrop";
import { PlaceCard } from "@/components/site/place-card";
import { TripCard } from "@/components/site/trip-card";
import { ReviewSection } from "@/components/site/review-section";
import { TrustGrid } from "@/components/site/trust-grid";
import { Button } from "@/components/ui/button";
import { listOpenEmptyTrips } from "@/lib/empty-trips";
import { dict, isLocale, lp, zoneName } from "@/i18n";
import { VEHICLE_TYPES, formatVnd } from "@/lib/labels";
import { telHref } from "@/lib/phone";
import { maxDiscountOf, returnOfferOf } from "@/lib/pricing";
import { listRoutePages, routePath } from "@/lib/routes";
import { listPublicReviews, publicRating } from "@/lib/reviews";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { CAR_PHOTOS, HERO_PHOTO } from "@/lib/site-photos";
import { VEHICLE_PAGES } from "@/lib/vehicle-pages";
import { BookingForm } from "./booking-form";

// Bảng giá đổi trong trang quản trị gọi revalidateSite(); chuyến tài xế đăng đổi thường nên làm mới mỗi phút.
export const revalidate = 60;
// Địa chỉ lạ một tầng (vd /abc.php) là 404, không phải trang chủ.
export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  return { alternates: { canonical: lang === "en" ? "/en" : "/", languages: { vi: "/", en: "/en" } } };
}

const SECTION = "mx-auto max-w-6xl px-4";
const H2 = "font-heading text-2xl font-bold text-balance sm:text-3xl";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : "vi";
  const t = dict(lang);
  const h = t.home;
  const [{ zones, routes }, rules, company, trips, reviews, rating, articles] = await Promise.all([
    getBookingData(),
    getSetting("booking_rules"),
    getSetting("company"),
    listOpenEmptyTrips({ limit: 4 }),
    listPublicReviews({ limit: 6 }),
    publicRating(),
    // Cẩm nang chỉ có tiếng Việt.
    lang === "vi" ? listArticles() : [],
  ]);
  const guides = articles.slice(0, 3);
  const deposit = rules.depositRequired;
  const maxDiscount = maxDiscountOf(rules);
  const returnOffer = returnOfferOf(rules);
  const promises = h.promises(deposit, returnOffer?.discountPercent);

  // Bảng giá: các tuyến đi từ vùng đầu tiên (TP.HCM).
  const hub = zones[0];
  const pages = listRoutePages({ zones, routes });
  const table = zones
    .filter((z) => z.id !== hub?.id)
    .map((z) => ({
      zone: z,
      page: pages.find((r) => r.origin.id === hub?.id && r.destination.id === z.id),
      prices: VEHICLE_TYPES.map(
        (v) => routes.find((r) => r.originZoneId === hub?.id && r.destinationZoneId === z.id && r.vehicleType === v)?.basePrice,
      ),
    }))
    .filter((row) => row.prices.some(Boolean));
  const places = table.filter((row) => row.page);
  const lowest = (i: number) => Math.min(...table.flatMap((row) => row.prices[i] ?? []));

  const faq = h.faq({ deposit, feePercent: rules.feePercent, freeCancelHours: rules.freeCancelHours, minLeadHours: rules.minLeadHours, returnOffer });

  const site = process.env.APP_URL ?? "";
  return (
    <main>
      <JsonLd
        graph={[
          {
            "@type": "LocalBusiness",
            "@id": `${site}/#htx`,
            name: company.name,
            description: t.meta.description,
            areaServed: zones.map((z) => zoneName(z, lang)),
            url: site,
            logo: `${site}/brand/logo.png`,
            image: `${site}/brand/og.png`,
            ...(company.hotline ? { telephone: company.hotline } : {}),
            ...(company.email ? { email: company.email } : {}),
            ...(company.address ? { address: company.address } : {}),
            ...(company.taxCode ? { taxID: company.taxCode } : {}),
            ...(company.foundedYear ? { foundingDate: company.foundedYear } : {}),
          },
          faqJsonLd(faq),
        ]}
      />

      <section className="relative isolate overflow-hidden bg-brand-black text-white">
        <HeroBackdrop />
        <div className={`${SECTION} grid gap-6 py-8 sm:py-12 lg:grid-cols-[1fr_28rem] lg:items-start lg:gap-12 lg:py-16`}>
          <div className="lg:pt-4">
            <p className="text-xs font-semibold tracking-[0.18em] text-white/80 sm:text-sm">
              <span className="mr-3 inline-block h-px w-8 bg-primary align-middle" />
              {h.kicker}
            </p>
            <h1 className="mt-3 font-heading text-[2rem] leading-[1.1] font-bold text-balance sm:text-5xl lg:text-[3.4rem]">
              {h.title} <span className="block text-primary brightness-125">{h.titleAccent}</span>
            </h1>
            <p className="mt-3 text-sm text-white/85 sm:hidden">{h.mobileTagline}</p>
            <p className="mt-5 hidden max-w-xl text-lg text-white/85 sm:block">{h.intro}</p>
          </div>
          <div id="dat-xe" className="scroll-mt-20 rounded-2xl bg-background p-4 text-foreground shadow-2xl sm:p-6">
            <h2 className="mb-4 font-heading text-xl font-semibold">{h.bookTitle}</h2>
            {routes.length ? (
              <BookingForm
                zones={zones}
                routes={routes}
                maxDiscount={maxDiscount}
                minLeadHours={rules.minLeadHours}
                feePercent={rules.feePercent}
                deposit={deposit}
                returnOffer={returnOffer}
                hotline={company.hotline}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{h.noRoutes}</p>
            )}
          </div>
        </div>
        <div className="border-t border-white/10 bg-brand-black">
          <ul className={`${SECTION} grid gap-x-8 gap-y-3 py-6 text-sm text-white/85 sm:grid-cols-2 ${promises.length > 3 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
            {promises.map((p) => (
              <li key={p} className="flex gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" /> {p}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {places.length > 0 && hub && (
        <section className={`${SECTION} pt-14 sm:pt-20`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className={H2}>{h.placesTitle}</h2>
              <p className="mt-2 text-muted-foreground">{h.placesIntro(zoneName(hub, lang))}</p>
            </div>
            <Link href={lp(lang, "/thue-xe")} className="flex items-center gap-1 py-1 font-medium text-primary">
              {t.routes.seeAll} <ArrowRight className="size-4" />
            </Link>
          </div>
          <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
            {places.map((row) => row.page && (
              <li key={row.zone.id}>
                <PlaceCard route={row.page} lang={lang} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <TrustGrid company={company} lang={lang} />

      {table.length > 0 && hub && (
        <section id="bang-gia" className={`${SECTION} scroll-mt-16 pt-12 sm:pt-16`}>
          <h2 className={H2}>{h.priceTitle(zoneName(hub, lang))}</h2>
          <p className="mt-2 text-muted-foreground">{h.priceIntro}</p>
          <div className="mt-6 overflow-x-auto rounded-xl border bg-background">
            <table className="w-full text-sm sm:text-base">
              <thead className="bg-muted/60 text-left text-sm">
                <tr>
                  <th className="px-3 py-3 font-medium sm:px-4">{h.destination}</th>
                  {VEHICLE_TYPES.map((v) => (
                    <th key={v} className="px-2 py-3 text-right font-medium sm:px-4">
                      {t.common.vehicle[v]}
                    </th>
                  ))}
                  <th className="hidden sm:table-cell">
                    <span className="sr-only">{h.bookRoute}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {table.map((row) => (
                  <tr key={row.zone.id} className="border-t">
                    <td className="px-3 py-3 font-medium sm:px-4">
                      {row.page ? (
                        <Link href={lp(lang, routePath(row.page))} className="underline decoration-primary/40 underline-offset-4 hover:text-primary">
                          {zoneName(row.zone, lang)}
                        </Link>
                      ) : (
                        zoneName(row.zone, lang)
                      )}
                      <span className="mt-1.5 block sm:hidden">
                        <BookRouteLink origin={hub.id} destination={row.zone.id} label={h.bookRouteTo(zoneName(row.zone, lang))}>
                          {h.bookRoute}
                        </BookRouteLink>
                      </span>
                    </td>
                    {row.prices.map((p, i) => (
                      <td key={i} className="px-2 py-3 text-right font-semibold whitespace-nowrap tabular-nums sm:px-4">
                        {p ? formatVnd(p) : "—"}
                      </td>
                    ))}
                    <td className="hidden px-4 py-3 text-right sm:table-cell">
                      <BookRouteLink origin={hub.id} destination={row.zone.id} label={h.bookRouteTo(zoneName(row.zone, lang))}>
                        {h.bookRoute}
                      </BookRouteLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Link href={lp(lang, "/thue-xe")} className="mt-4 inline-flex items-center gap-1 py-2 font-medium text-primary">
            {t.routes.seeAll} <ArrowRight className="size-4" />
          </Link>
        </section>
      )}

      {trips.length > 0 && (
        <section className={`${SECTION} pt-12 sm:pt-16`}>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className={H2}>{h.tripsTitle}</h2>
              <p className="mt-2 text-muted-foreground">{h.tripsIntro}</p>
            </div>
            <Link href={lp(lang, "/chuyen-xe")} className="flex items-center gap-1 font-medium text-primary">
              {h.seeAll} <ArrowRight className="size-4" />
            </Link>
          </div>
          <ul className="mt-6 grid gap-3 lg:grid-cols-2">
            {trips.map((trip) => (
              <li key={trip.id}>
                <TripCard trip={trip} lang={lang} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`${SECTION} pt-12 sm:pt-16`}>
        <h2 className={H2}>{h.fleetTitle}</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {VEHICLE_TYPES.map((v, i) => {
            const car = h.fleet[v as keyof typeof h.fleet];
            const vehiclePage = VEHICLE_PAGES.find((x) => x.vehicleType === v);
            return (
              <li key={v} className="overflow-hidden rounded-2xl border bg-background shadow-sm">
                <div className="relative aspect-[16/10]">
                  <Image src={CAR_PHOTOS[v]} alt="" fill sizes="(min-width: 1152px) 552px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
                  <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white">{h.illustration}</span>
                </div>
                <div className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <h3 className="font-heading text-xl font-semibold">
                      {vehiclePage ? (
                        <Link href={lp(lang, vehiclePage.path)} className="hover:text-primary">
                          {t.vehiclePage.title(vehiclePage.seats)}
                        </Link>
                      ) : (
                        car.title
                      )}
                    </h3>
                    {Number.isFinite(lowest(i)) && (
                      <p className="text-sm">
                        {h.from} <b className="font-heading text-lg text-primary tabular-nums">{formatVnd(lowest(i))}</b>
                      </p>
                    )}
                  </div>
                  <p className="mt-1 text-sm font-medium">{car.fit}</p>
                  <p className="mt-1.5 text-sm text-muted-foreground">{car.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-14 bg-brand-black py-14 text-white sm:mt-20 sm:py-20">
        <div className={SECTION}>
          <h2 className={H2}>{h.stepsTitle}</h2>
          <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {h.steps(deposit, maxDiscount > 0).map((s, i) => (
              <li key={s.title}>
                <span className="font-heading text-5xl font-bold text-primary">{i + 1}</span>
                <h3 className="mt-3 font-heading text-lg font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-white/70">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <ReviewSection reviews={reviews} rating={rating} lang={lang} />

      <ArticleSection articles={guides} title="Cẩm nang trước chuyến đi" />

      <section id="hoi-dap" className="mx-auto max-w-3xl scroll-mt-16 px-4 py-12 sm:py-16">
        <h2 className={H2}>{h.faqTitle}</h2>
        <FaqList items={faq} />
      </section>

      <section className="relative isolate overflow-hidden bg-brand-black text-white">
        <Image src={HERO_PHOTO} alt="" fill sizes="100vw" className="-z-10 object-cover object-[50%_60%] opacity-45" />
        <div className={`${SECTION} flex flex-wrap items-center justify-between gap-6 py-14 sm:py-20`}>
          <div>
            <h2 className={H2}>{h.ctaTitle}</h2>
            <p className="mt-2 text-white/80">{h.ctaText}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" className="h-12 px-6 text-base" nativeButton={false} render={<a href="#dat-xe" />}>
              {h.ctaBook}
            </Button>
            {company.hotline && (
              <Button size="lg" variant="outline" className="h-12 border-white/40 bg-transparent px-6 text-base text-white hover:bg-white/10 hover:text-white" nativeButton={false} render={<a href={telHref(company.hotline)} />}>
                <Phone /> {company.hotline}
              </Button>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
