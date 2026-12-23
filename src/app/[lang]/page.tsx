import Link from "next/link";
import { ArrowRight, BadgeCheck, CarFront, Check, ChevronDown, FileCheck2, Phone, Route, ShieldCheck } from "lucide-react";
import { BookRouteLink } from "@/components/site/book-route-link";
import { TripCard } from "@/components/site/trip-card";
import { Button } from "@/components/ui/button";
import { listOpenEmptyTrips } from "@/lib/empty-trips";
import { dict, isLocale, lp, zoneName } from "@/i18n";
import { VEHICLE_TYPES, formatVnd } from "@/lib/labels";
import { telHref } from "@/lib/phone";
import { maxDiscountOf } from "@/lib/pricing";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { BookingForm } from "./booking-form";

// Bảng giá đổi trong trang quản trị gọi revalidateSite(); chuyến tài xế đăng đổi thường nên làm mới mỗi phút.
export const revalidate = 60;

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
  const [{ zones, routes }, rules, company, trips] = await Promise.all([
    getBookingData(),
    getSetting("booking_rules"),
    getSetting("company"),
    listOpenEmptyTrips({ limit: 4 }),
  ]);
  const deposit = rules.depositRequired;
  const maxDiscount = maxDiscountOf(rules);

  // Bảng giá: các tuyến đi từ vùng đầu tiên (TP.HCM).
  const hub = zones[0];
  const table = zones
    .filter((z) => z.id !== hub?.id)
    .map((z) => ({
      zone: z,
      prices: VEHICLE_TYPES.map(
        (v) => routes.find((r) => r.originZoneId === hub?.id && r.destinationZoneId === z.id && r.vehicleType === v)?.basePrice,
      ),
    }))
    .filter((row) => row.prices.some(Boolean));
  const lowest = (i: number) => Math.min(...table.flatMap((row) => row.prices[i] ?? []));

  const years = company.foundedYear ? new Date().getFullYear() - Number(company.foundedYear) : 0;
  const papers = [
    company.taxCode && `${h.taxCode}: ${company.taxCode}`,
    company.transportLicense && `${h.license}: ${company.transportLicense}`,
  ].filter(Boolean);
  const trust = [
    { icon: BadgeCheck, title: h.trust.badge.title, text: h.trust.badge.text, lines: [] },
    { icon: FileCheck2, title: h.trust.papers.title, text: h.trust.papers.text, lines: papers },
    { icon: Route, title: h.trust.experience.title(years), text: h.trust.experience.text, lines: [] },
  ];
  const faq = h.faq({ deposit, feePercent: rules.feePercent, freeCancelHours: rules.freeCancelHours, minLeadHours: rules.minLeadHours });

  const site = process.env.APP_URL ?? "";
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LocalBusiness",
        "@id": `${site}/#htx`,
        name: company.name,
        url: site,
        logo: `${site}/brand/logo.png`,
        image: `${site}/brand/og.png`,
        ...(company.hotline ? { telephone: company.hotline } : {}),
        ...(company.email ? { email: company.email } : {}),
        ...(company.address ? { address: company.address } : {}),
        ...(company.taxCode ? { taxID: company.taxCode } : {}),
        ...(company.foundedYear ? { foundingDate: company.foundedYear } : {}),
      },
      { "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  };

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <section className="relative overflow-hidden bg-brand-black text-white">
        <div className="absolute inset-y-0 right-0 hidden w-1/3 bg-primary [clip-path:polygon(35%_0,100%_0,100%_100%,0_100%)] lg:block" />
        <div className={`${SECTION} relative grid gap-5 py-6 lg:grid-cols-[1fr_28rem] lg:items-start lg:gap-12 lg:py-14`}>
          <div className="lg:pt-6">
            <p className="hidden text-sm font-semibold tracking-wider text-primary sm:block">{h.kicker}</p>
            <h1 className="font-heading text-[1.75rem] leading-tight font-bold text-balance sm:mt-2 sm:text-4xl lg:text-5xl">
              {h.title} <span className="block text-primary">{h.titleAccent}</span>
            </h1>
            <p className="mt-2 text-sm text-white/70 sm:hidden">{h.mobileTagline}</p>
            <p className="mt-4 hidden max-w-xl text-lg text-white/70 sm:block">{h.intro}</p>
            <ul className="mt-6 hidden gap-3 text-white/85 sm:grid">
              {h.promises(deposit).map((p) => (
                <li key={p} className="flex gap-2.5">
                  <Check className="mt-0.5 size-5 shrink-0 text-primary" /> {p}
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
              />
            ) : (
              <p className="text-sm text-muted-foreground">{h.noRoutes}</p>
            )}
          </div>
          <ul className="grid gap-2.5 text-sm text-white/85 sm:hidden">
            {h.promises(deposit).map((p) => (
              <li key={p} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" /> {p}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <div className={`${SECTION} pt-12 sm:pt-16`}>
          <p className="flex items-center gap-2 text-sm font-semibold tracking-wider text-primary">
            <ShieldCheck className="size-4" /> {h.trustKicker}
          </p>
          <h2 className={`${H2} mt-2`}>{h.trustTitle}</h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {trust.map(({ icon: Icon, title, text, lines }) => (
              <li key={title} className="rounded-xl border bg-background p-5">
                <span className="grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground">
                  <Icon className="size-6" />
                </span>
                <h3 className="mt-4 font-heading text-lg font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
                {lines.map((l) => (
                  <p key={l} className="mt-2 text-sm font-medium">
                    {l}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </div>
      </section>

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
                      {zoneName(row.zone, lang)}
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
            return (
              <li key={v} className="flex gap-4 rounded-xl border bg-background p-5">
                <CarFront className={i ? "size-12 shrink-0 text-primary" : "mt-1 size-9 shrink-0 text-primary"} strokeWidth={1.5} />
                <div>
                  <h3 className="font-heading text-lg font-semibold">{car.title}</h3>
                  <p className="text-sm font-medium">{car.fit}</p>
                  <p className="mt-1.5 text-sm text-muted-foreground">{car.text}</p>
                  {Number.isFinite(lowest(i)) && (
                    <p className="mt-3 text-sm">
                      {h.from} <b className="font-heading text-lg text-primary tabular-nums">{formatVnd(lowest(i))}</b>
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={`${SECTION} pt-12 sm:pt-16`}>
        <h2 className={H2}>{h.stepsTitle}</h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {h.steps(deposit, maxDiscount > 0).map((s, i) => (
            <li key={s.title} className="border-t-2 border-primary pt-4">
              <h3 className="font-heading font-semibold">
                {i + 1}. {s.title}
              </h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="hoi-dap" className="mx-auto max-w-3xl scroll-mt-16 px-4 py-12 sm:py-16">
        <h2 className={H2}>{h.faqTitle}</h2>
        <div className="mt-6 divide-y rounded-xl border bg-background">
          {faq.map((f) => (
            <details key={f.q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 font-medium [&::-webkit-details-marker]:hidden">
                {f.q}
                <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="px-4 pb-4 text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="border-t bg-background">
        <div className={`${SECTION} flex flex-wrap items-center justify-between gap-4 py-10`}>
          <div>
            <h2 className={H2}>{h.ctaTitle}</h2>
            <p className="mt-1 text-muted-foreground">{h.ctaText}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" className="h-12 px-6 text-base" nativeButton={false} render={<a href="#dat-xe" />}>
              {h.ctaBook}
            </Button>
            {company.hotline && (
              <Button size="lg" variant="outline" className="h-12 px-6 text-base" nativeButton={false} render={<a href={telHref(company.hotline)} />}>
                <Phone /> {company.hotline}
              </Button>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
