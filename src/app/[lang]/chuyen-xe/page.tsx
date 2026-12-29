import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { listOpenEmptyTrips } from "@/lib/empty-trips";
import { TripCard } from "@/components/site/trip-card";
import { maxDiscountOf } from "@/lib/pricing";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { artOf } from "@/lib/site-photos";
import { dict, isLocale, lp, zoneName } from "@/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/chuyen-xe">): Promise<Metadata> {
  const { lang } = await params;
  const t = dict(isLocale(lang) ? lang : "vi").trips;
  return { title: t.metaTitle, description: t.metaDescription };
}

export default async function TripsPage({ params, searchParams }: PageProps<"/[lang]/chuyen-xe">) {
  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : "vi";
  const t = dict(lang).trips;
  const sp = await searchParams;
  const from = typeof sp.di === "string" ? sp.di : "";
  const to = typeof sp.den === "string" ? sp.den : "";
  const [{ zones }, trips, rules] = await Promise.all([
    getBookingData(),
    listOpenEmptyTrips({ originZoneId: from || undefined, destinationZoneId: to || undefined }),
    getSetting("booking_rules"),
  ]);
  const bargain = maxDiscountOf(rules) > 0;

  return (
    <main className="mx-auto grid max-w-3xl gap-5 px-4 py-8">
      <div>
        <p className="text-sm font-medium tracking-wider text-primary">{t.kicker}</p>
        <h1 className="font-heading text-2xl font-bold sm:text-3xl">{t.title}</h1>
        <p className="mt-2 text-muted-foreground">{t.intro}</p>
      </div>

      <form className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 rounded-xl border bg-background p-3">
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{t.from}</span>
          <NativeSelect name="di" defaultValue={from}>
            <option value="">{t.all}</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {zoneName(z, lang)}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{t.to}</span>
          <NativeSelect name="den" defaultValue={to}>
            <option value="">{t.all}</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {zoneName(z, lang)}
              </option>
            ))}
          </NativeSelect>
        </label>
        <Button type="submit">{t.filter}</Button>
      </form>

      {trips.length === 0 ? (
        <div className="grid items-center overflow-hidden rounded-2xl border bg-background sm:grid-cols-2">
          <Image src={artOf("lich-trong")} alt="" width={240} height={180} className="aspect-[4/3] w-full object-cover" />
          <div className="grid justify-items-center gap-3 p-6 text-center sm:justify-items-start sm:p-8 sm:text-left">
            <h2 className="font-heading text-xl font-bold text-balance sm:text-2xl">{t.emptyTitle(Boolean(from || to))}</h2>
            <p className="text-muted-foreground">{t.emptyText}</p>
            <Button size="lg" className="mt-1 h-12 px-6 text-base" render={<Link href={lp(lang, "/#dat-xe")} />} nativeButton={false}>
              {t.bookOwn(bargain)}
            </Button>
          </div>
        </div>
      ) : (
        <ul className="grid gap-3">
          {trips.map((trip) => (
            <li key={trip.id}>
              <TripCard trip={trip} lang={lang} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
