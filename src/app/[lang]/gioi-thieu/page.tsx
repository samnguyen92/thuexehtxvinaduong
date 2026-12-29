import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Building2, CalendarDays, FileBadge, Hash, MapPin } from "lucide-react";
import { PageHero } from "@/components/site/page-hero";
import { TrustGrid } from "@/components/site/trust-grid";
import { Button } from "@/components/ui/button";
import { dict, isLocale, lp } from "@/i18n";
import { getSetting } from "@/lib/settings";
import { artOf, heroPhoto } from "@/lib/site-photos";

// Đổi thông tin HTX trong quản trị gọi revalidateSite(); mốc này chỉ để phòng hờ.
export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/gioi-thieu">): Promise<Metadata> {
  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : "vi";
  const t = dict(lang).aboutPage;
  return {
    title: { absolute: t.metaTitle },
    description: t.metaDescription,
    alternates: { canonical: lp(lang, "/gioi-thieu"), languages: { vi: "/gioi-thieu", en: "/en/gioi-thieu" } },
    openGraph: { title: t.metaTitle, description: t.metaDescription, images: ["/brand/og.png"] },
  };
}

export default async function AboutPage({ params }: PageProps<"/[lang]/gioi-thieu">) {
  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : "vi";
  const d = dict(lang);
  const t = d.aboutPage;
  const company = await getSetting("company");
  const facts = [
    { icon: Building2, label: t.nameLabel, value: company.name },
    { icon: CalendarDays, label: t.since, value: company.foundedYear },
    { icon: Hash, label: d.footer.taxCode, value: company.taxCode },
    { icon: FileBadge, label: d.footer.license, value: company.transportLicense },
    { icon: MapPin, label: d.footer.address, value: company.address },
  ].filter((f) => f.value);
  return (
    <main>
      <PageHero title={t.title} intro={t.intro} lang={lang} src={heroPhoto("DA_LAT")} />
      <section className="mx-auto max-w-6xl px-4 pt-12 sm:pt-16">
        <h2 className="font-heading text-2xl font-bold sm:text-3xl">{t.whoTitle}</h2>
        <ol className="mt-6 grid grid-cols-3 gap-3 sm:gap-8">
          {t.who.map((x, i) => (
            <li key={x.art} className="relative">
              <Image src={artOf(x.art)} alt="" width={240} height={180} className="aspect-[4/3] w-full rounded-2xl" />
              <p className="mt-3 text-sm leading-snug font-medium text-balance sm:text-lg">{x.text}</p>
              {i < t.who.length - 1 && <ArrowRight className="absolute top-[22%] -right-[1.65rem] hidden size-5 text-primary sm:block" />}
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button size="lg" className="h-12 px-6 text-base" nativeButton={false} render={<Link href={lp(lang, "/#dat-xe")} />}>
            {d.home.ctaBook}
          </Button>
          <Button size="lg" variant="outline" className="h-12 px-6 text-base" nativeButton={false} render={<Link href={lp(lang, "/lien-he")} />}>
            {d.header.contact}
          </Button>
        </div>
      </section>
      <TrustGrid company={company} lang={lang} />
      <section className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <h2 className="font-heading text-2xl font-bold sm:text-3xl">{t.infoTitle}</h2>
        <dl className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
          {facts.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center gap-4 rounded-2xl border bg-background p-4 sm:p-5">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-6" />
              </span>
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-medium break-words">{value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
