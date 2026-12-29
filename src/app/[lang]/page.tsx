import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarClock, CarFront, CircleX, Luggage, Phone, Repeat, Tag, Users, Wallet } from "lucide-react";
import { ArticleSection } from "@/components/site/article-list";
import { listArticles } from "@/lib/articles";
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
import { listRoutePages } from "@/lib/routes";
import { listPublicReviews, publicRating } from "@/lib/reviews";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { CAR_PHOTOS, HERO_PHOTO, artOf } from "@/lib/site-photos";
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

/** Câu hỏi hiện ở trang chủ. Các câu khác đã có hình và icon nói thay, hoặc nằm ở trang tuyến. */
const FAQ_ICONS = { deposit: Wallet, cancel: CircleX, roundtrip: Repeat, lead: CalendarClock };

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
  const perks = [
    { icon: CarFront, text: h.perks.whole },
    { icon: Tag, text: h.perks.allIn },
    { icon: BadgeCheck, text: h.perks.badge },
    ...(returnOffer?.discountPercent ? [{ icon: Repeat, text: h.perkReturn(returnOffer.discountPercent) }] : []),
  ];

  // Bảng giá: các tuyến đi từ vùng đầu tiên (TP.HCM).
  const hub = zones[0];
  const places = listRoutePages({ zones, routes }).filter((r) => r.origin.id === hub?.id);
  const lowest = (v: string) => Math.min(...places.flatMap((r) => r.prices.filter((x) => x.vehicleType === v).map((x) => x.price)));

  const faq = h.faq({ deposit, feePercent: rules.feePercent, freeCancelHours: rules.freeCancelHours, minLeadHours: rules.minLeadHours, returnOffer }).filter((f) => f.id in FAQ_ICONS);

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
            <ul className={`mt-5 grid gap-2 sm:mt-8 sm:max-w-xl sm:gap-4 ${perks.length > 3 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
              {perks.map(({ icon: Icon, text }) => (
                <li key={text} className="flex flex-col items-center gap-2 text-center text-xs leading-snug font-medium sm:items-start sm:text-left sm:text-base">
                  <span className="grid size-11 place-items-center rounded-xl bg-primary sm:size-14">
                    <Icon className="size-6 sm:size-7" />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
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
      </section>

      {places.length > 0 && (
        <section id="bang-gia" className={`${SECTION} scroll-mt-16 pt-12 sm:pt-20`}>
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
            <div>
              <h2 className={H2}>{h.priceTitle(zoneName(hub, lang))}</h2>
              <p className="mt-2 text-muted-foreground">{h.priceIntro}</p>
            </div>
            <Link href={lp(lang, "/thue-xe")} className="flex items-center gap-1 py-1 font-medium text-primary">
              {t.routes.seeAll} <ArrowRight className="size-4" />
            </Link>
          </div>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:gap-5 lg:grid-cols-3">
            {places.map((route) => (
              <li key={route.slug}>
                <PlaceCard route={route} lang={lang} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <TrustGrid company={company} lang={lang} />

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
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-5">
          {VEHICLE_TYPES.map((v) => {
            const [people, bags] = h.fleetFacts[v as keyof typeof h.fleetFacts];
            const vehiclePage = VEHICLE_PAGES.find((x) => x.vehicleType === v);
            const price = lowest(v);
            return (
              <li key={v} className="overflow-hidden rounded-2xl border bg-background shadow-sm">
                <div className="relative aspect-[4/3] sm:aspect-[16/10]">
                  <Image src={CAR_PHOTOS[v]} alt="" fill sizes="(min-width: 1152px) 552px, 50vw" className="object-cover" />
                  <span className="absolute right-2 bottom-2 rounded-full bg-black/60 px-2 py-0.5 text-[0.7rem] text-white sm:right-3 sm:bottom-3 sm:text-xs">{h.illustration}</span>
                </div>
                <div className="p-3 sm:p-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="font-heading leading-snug font-semibold sm:text-xl">
                      {vehiclePage ? (
                        <Link href={lp(lang, vehiclePage.path)} className="hover:text-primary">
                          {t.vehiclePage.title(vehiclePage.seats)}
                        </Link>
                      ) : (
                        h.fleet[v as keyof typeof h.fleet].title
                      )}
                    </h3>
                    {Number.isFinite(price) && (
                      <p className="text-sm">
                        {h.from} <b className="font-heading text-base text-primary tabular-nums sm:text-lg">{formatVnd(price)}</b>
                      </p>
                    )}
                  </div>
                  <ul className="mt-3 grid gap-2 text-sm font-medium sm:flex sm:gap-6 sm:text-base">
                    <li className="flex items-center gap-2">
                      <Users className="size-5 shrink-0 text-primary" /> {people}
                    </li>
                    <li className="flex items-center gap-2">
                      <Luggage className="size-5 shrink-0 text-primary" /> {bags}
                    </li>
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-14 bg-brand-black py-12 text-white sm:mt-20 sm:py-20">
        <div className={SECTION}>
          <h2 className={H2}>{h.stepsTitle}</h2>
          <ol className="mt-6 grid grid-cols-2 gap-x-3 gap-y-6 sm:mt-8 sm:gap-x-8 lg:grid-cols-4">
            {h.steps(deposit).map((s, i, all) => (
              <li key={s.art} className="relative">
                <Image src={artOf(s.art)} alt="" width={240} height={180} className="aspect-[4/3] w-full rounded-2xl" />
                <h3 className="mt-3 flex gap-2.5 font-heading text-sm leading-snug font-semibold sm:text-lg">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-sm sm:size-7">{i + 1}</span>
                  {s.title}
                </h3>
                {/* Mũi tên nối sang bước sau, chỉ khi bốn bước nằm một hàng. */}
                {i < all.length - 1 && <ArrowRight className="absolute top-[4.5rem] -right-[1.65rem] hidden size-5 text-primary lg:block" />}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <ReviewSection reviews={reviews} rating={rating} lang={lang} />

      <ArticleSection articles={guides} title="Cẩm nang trước chuyến đi" />

      <section id="hoi-dap" className="mx-auto max-w-3xl scroll-mt-16 px-4 py-12 sm:py-16">
        <h2 className={H2}>{h.faqTitle}</h2>
        <FaqList items={faq} icons={FAQ_ICONS} />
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
