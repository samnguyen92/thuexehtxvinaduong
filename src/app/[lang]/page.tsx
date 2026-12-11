import Link from "next/link";
import { ArrowRight, BadgeCheck, FileText, HandCoins, MousePointerClick, ShieldCheck, Wallet } from "lucide-react";
import { TripCard } from "@/components/site/trip-card";
import { listOpenEmptyTrips } from "@/lib/empty-trips";
import { dict, isLocale, lp, zoneName } from "@/i18n";
import { VEHICLE_TYPES, formatVnd } from "@/lib/labels";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { BookingForm } from "./booking-form";

// Bảng giá đổi trong trang quản trị gọi revalidateSite(); chuyến tài xế đăng đổi thường nên làm mới mỗi phút.
export const revalidate = 60;

const STEP_ICONS = [MousePointerClick, BadgeCheck, Wallet, FileText];

export async function generateMetadata({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  return { alternates: { canonical: lang === "en" ? "/en" : "/", languages: { vi: "/", en: "/en" } } };
}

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

  // Bảng giá tham khảo: các tuyến đi từ vùng đầu tiên (TP.HCM).
  const hub = zones[0];
  const table = zones
    .filter((z) => z.id !== hub?.id)
    .map((z) => ({
      zone: z,
      prices: VEHICLE_TYPES.map(
        (t) => routes.find((r) => r.originZoneId === hub?.id && r.destinationZoneId === z.id && r.vehicleType === t)?.basePrice,
      ),
    }))
    .filter((row) => row.prices.some(Boolean));

  return (
    <>
      <section className="relative overflow-hidden bg-brand-black text-white">
        <div className="absolute inset-y-0 right-0 hidden w-1/3 bg-primary [clip-path:polygon(35%_0,100%_0,100%_100%,0_100%)] lg:block" />
        <div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-[1fr_28rem] lg:py-14">
          <div className="lg:pt-8">
            <p className="text-sm font-medium tracking-wider text-primary">{h.kicker}</p>
            <h1 className="mt-2 font-heading text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">
              {h.title} <span className="text-primary">{h.titleAccent}</span>
            </h1>
            <p className="mt-3 text-sm text-white/70 sm:hidden">{h.mobileTagline}</p>
            <p className="mt-4 hidden max-w-lg text-white/70 sm:block">{h.intro}</p>
            <ul className="mt-6 hidden gap-3 text-sm text-white/80 sm:grid">
              <li className="flex items-center gap-2">
                <HandCoins className="size-4 text-primary" /> {h.perkPrice(rules.maxDiscount)}
              </li>
              <li className="flex items-center gap-2">
                <MousePointerClick className="size-4 text-primary" /> {h.perkSimple}
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" /> {h.perkLegal} {company.name}
                {company.taxCode && `, ${h.taxCode} ${company.taxCode}`}
              </li>
            </ul>
          </div>
          <div id="dat-xe" className="rounded-2xl bg-background p-4 text-foreground shadow-2xl sm:p-6">
            <h2 className="mb-4 font-heading text-xl font-semibold">{h.bookTitle}</h2>
            {routes.length ? (
              <BookingForm
                zones={zones}
                routes={routes}
                maxDiscount={rules.maxDiscount}
                minLeadHours={rules.minLeadHours}
                feePercent={rules.feePercent}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{h.noRoutes}</p>
            )}
          </div>
        </div>
      </section>

      {trips.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-10">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-heading text-2xl font-bold">{h.tripsTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{h.tripsIntro}</p>
            </div>
            <Link href={lp(lang, "/chuyen-xe")} className="flex items-center gap-1 text-sm font-medium text-primary">
              {h.seeAll} <ArrowRight className="size-4" />
            </Link>
          </div>
          <ul className="mt-4 grid gap-3 lg:grid-cols-2">
            {trips.map((trip) => (
              <li key={trip.id}>
                <TripCard trip={trip} lang={lang} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="font-heading text-2xl font-bold">{h.stepsTitle}</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {h.steps.map((s, i) => {
            const Icon = STEP_ICONS[i];
            return (
            <li key={s.title} className="rounded-xl border bg-background p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-full bg-primary text-sm font-bold text-white">{i + 1}</span>
                <Icon className="size-5 text-muted-foreground" />
              </div>
              <h3 className="mt-3 font-medium">{s.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </li>
            );
          })}
        </ol>
      </section>

      {table.length > 0 && hub && (
        <section className="mx-auto max-w-6xl px-4 pb-12">
          <h2 className="font-heading text-2xl font-bold">{h.priceTitle(zoneName(hub, lang))}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{h.priceIntro}</p>
          <div className="mt-4 overflow-x-auto rounded-xl border bg-background">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">{h.destination}</th>
                  {VEHICLE_TYPES.map((v) => (
                    <th key={v} className="px-4 py-3 text-right font-medium">
                      {t.common.vehicle[v]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.map((row) => (
                  <tr key={row.zone.id} className="border-t">
                    <td className="px-4 py-3 font-medium">{zoneName(row.zone, lang)}</td>
                    {row.prices.map((p, i) => (
                      <td key={i} className="px-4 py-3 text-right tabular-nums">
                        {p ? formatVnd(p) : "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
