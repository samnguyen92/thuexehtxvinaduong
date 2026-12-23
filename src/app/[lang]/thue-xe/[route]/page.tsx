import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftRight, Check, ChevronRight, Clock, MapPin, Milestone } from "lucide-react";
import { ArticleSection } from "@/components/site/article-list";
import { listArticles } from "@/lib/articles";
import { FaqList, faqJsonLd } from "@/components/site/faq-list";
import { HeroBackdrop } from "@/components/site/hero-backdrop";
import { JsonLd } from "@/components/site/json-ld";
import { ReviewSection } from "@/components/site/review-section";
import { RouteCard } from "@/components/site/route-card";
import { TripCard } from "@/components/site/trip-card";
import { TrustGrid } from "@/components/site/trust-grid";
import { dict, isLocale, lp, zoneName, type Locale } from "@/i18n";
import { zoneGuide } from "@/i18n/zone-guides";
import { listOpenEmptyTrips } from "@/lib/empty-trips";
import { formatVnd } from "@/lib/labels";
import { maxDiscountOf, returnLegPrice, returnOfferOf } from "@/lib/pricing";
import { listPublicReviews, publicRating } from "@/lib/reviews";
import { HUB_CODE, listRoutePages, routePath, shortZone } from "@/lib/routes";
import { getSetting } from "@/lib/settings";
import { CAR_PHOTOS, heroPhoto } from "@/lib/site-photos";
import { getBookingData } from "@/lib/site";
import { formatDuration } from "@/lib/time";
import { BookingForm } from "../../booking-form";

// Đổi giá trong quản trị gọi revalidateSite(); chuyến tài xế đăng hết giờ thì tự gỡ sau tối đa một phút.
export const revalidate = 60;
export async function generateStaticParams() {
  return listRoutePages(await getBookingData()).map((r) => ({ route: r.slug }));
}

async function load(slug: string) {
  const data = await getBookingData();
  const pages = listRoutePages(data);
  const page = pages.find((r) => r.slug === slug);
  return page ? { data, pages, page } : null;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/thue-xe/[route]">): Promise<Metadata> {
  const { lang: raw, route: slug } = await params;
  const lang: Locale = isLocale(raw) ? raw : "vi";
  const found = await load(slug);
  if (!found) return {};
  const { page } = found;
  const t = dict(lang).routes;
  const a = shortZone(page.origin, lang);
  const b = shortZone(page.destination, lang);
  const title = t.metaTitle(a, b, formatVnd(page.from));
  const description = t.metaDescription(a, b);
  const path = routePath(page);
  return {
    title,
    description,
    alternates: { canonical: lp(lang, path), languages: { vi: path, en: lp("en", path) } },
    openGraph: { type: "website", siteName: "HTX Vinaduong", title, description, images: ["/brand/og.png"] },
  };
}

const SECTION = "mx-auto max-w-6xl px-4";
const H2 = "font-heading text-2xl font-bold text-balance sm:text-3xl";

export default async function RouteDetailPage({ params }: PageProps<"/[lang]/thue-xe/[route]">) {
  const { lang: raw, route: slug } = await params;
  const lang: Locale = isLocale(raw) ? raw : "vi";
  const found = await load(slug);
  if (!found) notFound();
  const { data, pages, page } = found;
  const { origin, destination } = page;
  const [rules, company, trips, reviews, rating, articles] = await Promise.all([
    getSetting("booking_rules"),
    getSetting("company"),
    listOpenEmptyTrips({ originZoneId: origin.id, destinationZoneId: destination.id, limit: 4 }),
    listPublicReviews({ limit: 3, route: { a: origin.id, b: destination.id } }),
    publicRating(),
    // Cẩm nang chỉ có tiếng Việt.
    lang === "vi" ? listArticles() : [],
  ]);
  const guides = articles.filter((x) => x.zoneId === origin.id || x.zoneId === destination.id).slice(0, 3);
  const d = dict(lang);
  const t = d.routes;
  const deposit = rules.depositRequired;
  const returnOffer = returnOfferOf(rules);
  const a = shortZone(origin, lang);
  const b = shortZone(destination, lang);

  const reverse = pages.find((r) => r.origin.id === destination.id && r.destination.id === origin.id);
  // Gợi ý tuyến khác cùng điểm đi; đi từ tỉnh chỉ có một tuyến thì gợi ý các tuyến từ TP.HCM.
  const sameOrigin = pages.filter((r) => r.origin.id === origin.id && r.slug !== page.slug);
  const others = (sameOrigin.length ? sameOrigin : pages.filter((r) => r.origin.code === HUB_CODE && r.slug !== reverse?.slug)).slice(0, 6);

  const from = zoneGuide(origin.code, lang);
  const to = zoneGuide(destination.code, lang);
  const road = origin.code === HUB_CODE ? to?.road : destination.code === HUB_CODE ? from?.road : undefined;
  const fare = to?.fare ?? from?.fare;
  const withFare = (s: string) => (fare ? `${s} ${fare}` : s);
  const places = [
    { title: t.pickupAt(a), items: from?.places ?? [] },
    { title: t.dropoffAt(b), items: to?.places ?? [] },
  ].filter((p) => p.items.length);

  const priceText = page.prices.map((p) => `${d.common.vehicle[p.vehicleType]} ${formatVnd(p.price)}`).join(", ");
  const duration = page.durationMinutes ? formatDuration(page.durationMinutes, lang) : "";
  const common = d.home
    .faq({ deposit, feePercent: rules.feePercent, freeCancelHours: rules.freeCancelHours, minLeadHours: rules.minLeadHours, returnOffer })
    .filter((f) => ["shared", "deposit", "cancel", "lead"].includes(f.id));
  const faq = [
    { q: t.faqPriceQ(a, b), a: withFare(t.faqPriceA(priceText)) },
    ...(duration ? [{ q: t.faqTimeQ(a, b), a: t.faqTimeA(page.distanceKm, duration) }] : []),
    { q: t.faqPickupQ, a: t.faqPickupA(a, b) },
    ...(reverse ? [{ q: t.faqReturnQ(b, a), a: returnOffer ? t.faqRoundTripA(returnOffer.discountPercent, b, a, formatVnd(reverse.from)) : t.faqReturnA(b, a, formatVnd(reverse.from)) }] : []),
    ...common,
  ];

  const site = process.env.APP_URL ?? "";
  const url = (path: string) => `${site}${lp(lang, path)}`;
  const heading = `${t.title(a, b)}`;

  return (
    <main>
      <JsonLd
        graph={[
          {
            "@type": "Service",
            name: heading,
            serviceType: t.serviceType,
            url: url(routePath(page)),
            provider: { "@type": "LocalBusiness", "@id": `${site}/#htx`, name: company.name, url: site, ...(company.hotline ? { telephone: company.hotline } : {}) },
            areaServed: [zoneName(origin, lang), zoneName(destination, lang)],
            offers: page.prices.map((p) => ({ "@type": "Offer", name: d.common.vehicle[p.vehicleType], price: p.price, priceCurrency: "VND" })),
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: t.home, item: url("/") },
              { "@type": "ListItem", position: 2, name: t.listTitle, item: url("/thue-xe") },
              { "@type": "ListItem", position: 3, name: `${a} – ${b}` },
            ],
          },
          faqJsonLd(faq),
        ]}
      />

      <section className="relative isolate overflow-hidden bg-brand-black text-white">
        <HeroBackdrop src={heroPhoto(destination.code === HUB_CODE ? origin.code : destination.code)} />
        <div className={`${SECTION} grid gap-5 py-5 lg:grid-cols-[1fr_28rem] lg:items-start lg:gap-12 lg:py-12`}>
          <div>
            <nav aria-label={t.breadcrumb} className="flex flex-wrap items-center gap-1 text-sm text-white/70">
              <Link href={lp(lang, "/")} className="hover:text-white">
                {t.home}
              </Link>
              <ChevronRight className="size-4" />
              <Link href={lp(lang, "/thue-xe")} className="hover:text-white">
                {t.listTitle}
              </Link>
            </nav>
            <h1 className="mt-3 font-heading text-[1.75rem] leading-tight font-bold text-balance sm:text-4xl lg:mt-6 lg:text-5xl">
              {t.titleLead} <span className="block text-primary brightness-125">{t.pair(a, b)}</span>
            </h1>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-white/85 sm:mt-5 sm:text-base">
              {page.distanceKm && (
                <li className="flex items-center gap-1.5">
                  <Milestone className="size-4 text-primary" /> {t.distance(page.distanceKm)}
                </li>
              )}
              {duration && (
                <li className="flex items-center gap-1.5">
                  <Clock className="size-4 text-primary" /> {t.duration(duration)}
                </li>
              )}
            </ul>
            <p className="mt-5 hidden max-w-xl text-lg text-white/85 sm:block">{t.intro(a, b)}</p>
            <ul className="mt-6 hidden gap-3 text-white/85 sm:grid">
              {d.home.promises(deposit, returnOffer?.discountPercent).map((p) => (
                <li key={p} className="flex gap-2.5">
                  <Check className="mt-0.5 size-5 shrink-0 text-primary" /> {p}
                </li>
              ))}
            </ul>
          </div>
          <div id="dat-xe" className="scroll-mt-20 rounded-2xl bg-background p-4 text-foreground shadow-2xl sm:p-6">
            <h2 className="mb-4 font-heading text-xl font-semibold">{d.home.bookTitle}</h2>
            <BookingForm
              key={page.slug}
              zones={data.zones}
              routes={data.routes}
              initial={{ origin: origin.id, destination: destination.id }}
              maxDiscount={maxDiscountOf(rules)}
              minLeadHours={rules.minLeadHours}
              feePercent={rules.feePercent}
              deposit={deposit}
              returnOffer={returnOffer}
              hotline={company.hotline}
            />
          </div>
        </div>
      </section>

      <section className={`${SECTION} pt-12 sm:pt-16`}>
        <h2 className={H2}>{t.priceTitle(a, b)}</h2>
        <p className="mt-2 text-muted-foreground">{withFare(t.priceIntro)}</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {page.prices.map((p) => {
            const car = d.home.fleet[p.vehicleType as keyof typeof d.home.fleet];
            const back = returnOffer && reverse?.prices.find((x) => x.vehicleType === p.vehicleType)?.price;
            const backPrice = back ? returnLegPrice(back, returnOffer.discountPercent) : 0;
            return (
              <li key={p.vehicleType} className="overflow-hidden rounded-2xl border bg-background shadow-sm">
                {CAR_PHOTOS[p.vehicleType] && (
                  <div className="relative aspect-[16/9]">
                    <Image src={CAR_PHOTOS[p.vehicleType]} alt="" fill sizes="(min-width: 1152px) 552px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
                    <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white">{d.home.illustration}</span>
                  </div>
                )}
                <div className="p-5">
                  <h3 className="font-heading text-lg font-semibold">{d.common.vehicle[p.vehicleType]}</h3>
                  <p className="mt-1 font-heading text-3xl font-bold text-primary tabular-nums">{formatVnd(p.price)}</p>
                  {back ? (
                    <p className="mt-1 text-sm font-medium">
                      {t.roundTripPrice(formatVnd(p.price + backPrice), back > backPrice ? formatVnd(back - backPrice) : "")}
                    </p>
                  ) : null}
                  {car && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {car.fit}. {car.text}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {reverse && (
          <Link href={lp(lang, routePath(reverse))} className="mt-4 inline-flex items-center gap-2 py-2 font-medium text-primary hover:underline">
            <ArrowLeftRight className="size-4" /> {t.reverse(b, a, formatVnd(reverse.from))}
          </Link>
        )}
      </section>

      {trips.length > 0 && (
        <section className={`${SECTION} pt-12 sm:pt-16`}>
          <h2 className={H2}>{d.home.tripsTitle}</h2>
          <p className="mt-2 text-muted-foreground">{d.home.tripsIntro}</p>
          <ul className="mt-6 grid gap-3 lg:grid-cols-2">
            {trips.map((trip) => (
              <li key={trip.id}>
                <TripCard trip={trip} lang={lang} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {(road || places.length > 0) && (
        <section className={`${SECTION} pt-12 sm:pt-16`}>
          <h2 className={H2}>{t.guideTitle(a, b)}</h2>
          {road && <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">{road}</p>}
          {places.length > 0 && (
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              {places.map((p) => (
                <div key={p.title}>
                  <h3 className="font-heading font-semibold">{p.title}</h3>
                  <ul className="mt-2 grid gap-1.5 text-muted-foreground">
                    {p.items.map((x) => (
                      <li key={x} className="flex gap-2">
                        <MapPin className="mt-1 size-4 shrink-0 text-primary" /> {x}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          <p className="mt-4 text-sm text-muted-foreground">{t.anyAddress}</p>
        </section>
      )}

      <TrustGrid company={company} lang={lang} />

      <ReviewSection reviews={reviews} rating={rating} lang={lang} />

      <ArticleSection articles={guides} title={`Cẩm nang đi ${origin.code === HUB_CODE ? b : a}`} />

      <section className="mx-auto max-w-3xl px-4 pt-12 sm:pt-16">
        <h2 className={H2}>{t.faqTitle(a, b)}</h2>
        <FaqList items={faq} />
      </section>

      <section className={`${SECTION} py-12 sm:py-16`}>
        {others.length > 0 && (
          <>
            <h2 className={H2}>{t.moreTitle}</h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {others.map((r) => (
                <li key={r.slug}>
                  <RouteCard route={r} lang={lang} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}
