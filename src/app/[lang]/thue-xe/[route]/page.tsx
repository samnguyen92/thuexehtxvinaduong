import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftRight, ArrowRight, CarFront, ChevronRight, Clock, MapPin, Milestone, Tag } from "lucide-react";
import { ArticleSection } from "@/components/site/article-list";
import { listArticles } from "@/lib/articles";
import { CarFacts } from "@/components/site/car-facts";
import { FaqList, faqJsonLd } from "@/components/site/faq-list";
import { HeroBackdrop } from "@/components/site/hero-backdrop";
import { JsonLd } from "@/components/site/json-ld";
import { Perks } from "@/components/site/perks";
import { ReviewSection } from "@/components/site/review-section";
import { RouteCard } from "@/components/site/route-card";
import { RouteMap } from "@/components/site/route-map";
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

const FAQ_ICONS = { price: Tag, time: Clock, pickup: MapPin, return: ArrowLeftRight, shared: CarFront };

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
  // Các chặng ghi theo chiều từ TP.HCM đi, chiều về thì đảo lại.
  const outbound = origin.code === HUB_CODE;
  const guide = outbound ? to : destination.code === HUB_CODE ? from : undefined;
  const via = outbound ? guide?.via : guide?.via?.toReversed();
  const fare = to?.fare ?? from?.fare;
  const withFare = (s: string) => (fare ? `${s} ${fare}` : s);
  const priceText = page.prices.map((p) => `${d.common.vehicle[p.vehicleType]} ${formatVnd(p.price)}`).join(", ");
  const duration = page.durationMinutes ? formatDuration(page.durationMinutes, lang) : "";
  // Cọc, huỷ, đặt trước bao lâu đã có ở trang chủ; ở đây chỉ giữ câu riêng của tuyến.
  const common = d.home
    .faq({ deposit, feePercent: rules.feePercent, freeCancelHours: rules.freeCancelHours, minLeadHours: rules.minLeadHours, returnOffer })
    .filter((f) => f.id === "shared");
  const faq = [
    { id: "price", q: t.faqPriceQ(a, b), a: withFare(t.faqPriceA(priceText)) },
    ...(duration ? [{ id: "time", q: t.faqTimeQ(a, b), a: t.faqTimeA(page.distanceKm, duration) }] : []),
    { id: "pickup", q: t.faqPickupQ, a: t.faqPickupA(a, b) },
    ...(reverse ? [{ id: "return", q: t.faqReturnQ(b, a), a: returnOffer ? t.faqRoundTripA(returnOffer.discountPercent, b, a, formatVnd(reverse.from)) : t.faqReturnA(b, a, formatVnd(reverse.from)) }] : []),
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
            <Perks lang={lang} returnPercent={returnOffer?.discountPercent} className="hidden sm:grid" />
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
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-5">
          {page.prices.map((p) => {
            const back = returnOffer && reverse?.prices.find((x) => x.vehicleType === p.vehicleType)?.price;
            const backPrice = back ? returnLegPrice(back, returnOffer.discountPercent) : 0;
            return (
              <li key={p.vehicleType} className="overflow-hidden rounded-2xl border bg-background shadow-sm">
                {CAR_PHOTOS[p.vehicleType] && (
                  <div className="relative aspect-[4/3] sm:aspect-[16/9]">
                    <Image src={CAR_PHOTOS[p.vehicleType]} alt="" fill sizes="(min-width: 1152px) 552px, 50vw" className="object-cover" />
                    <span className="absolute right-2 bottom-2 rounded-full bg-black/60 px-2 py-0.5 text-[0.7rem] text-white sm:right-3 sm:bottom-3 sm:text-xs">{d.home.illustration}</span>
                  </div>
                )}
                <div className="p-3 sm:p-5">
                  <h3 className="font-heading text-lg font-semibold">{d.common.vehicle[p.vehicleType]}</h3>
                  <p className="mt-1 font-heading text-xl font-bold text-primary sm:text-3xl tabular-nums">{formatVnd(p.price)}</p>
                  {back ? (
                    <p className="mt-1 text-sm font-medium">
                      {t.roundTripPrice(formatVnd(p.price + backPrice), back > backPrice ? formatVnd(back - backPrice) : "")}
                    </p>
                  ) : null}
                  <CarFacts vehicle={p.vehicleType} lang={lang} />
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

      {(via || from?.places.length || to?.places.length) && (
        <section className={`${SECTION} pt-12 sm:pt-16`}>
          <h2 className={H2}>{t.guideTitle(a, b)}</h2>
          <RouteMap
            from={{ name: a, title: t.pickupAt(a), places: from?.places ?? [] }}
            to={{ name: b, title: t.dropoffAt(b), places: to?.places ?? [] }}
            via={via ?? []}
            tip={guide?.tip}
            note={t.anyAddress}
          />
        </section>
      )}

      <TrustGrid company={company} lang={lang} />

      <ReviewSection reviews={reviews} rating={rating} lang={lang} />

      <ArticleSection articles={guides} title={`Cẩm nang đi ${origin.code === HUB_CODE ? b : a}`} />

      <section className="mx-auto max-w-3xl px-4 pt-12 sm:pt-16">
        <h2 className={H2}>{t.faqTitle(a, b)}</h2>
        <FaqList items={faq} icons={FAQ_ICONS} />
      </section>

      <section className={`${SECTION} py-12 sm:py-16`}>
        {others.length > 0 && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2 className={H2}>{t.moreTitle}</h2>
              <Link href={lp(lang, "/thue-xe")} className="flex items-center gap-1 py-1 font-medium text-primary">
                {t.seeAll} <ArrowRight className="size-4" />
              </Link>
            </div>
            {/* Điện thoại: vuốt ngang, thẻ kế tiếp ló ra để biết còn nữa. */}
            <ul className="-mx-4 mt-6 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3">
              {others.map((r) => (
                <li key={r.slug} className="w-64 shrink-0 snap-start sm:w-auto">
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
