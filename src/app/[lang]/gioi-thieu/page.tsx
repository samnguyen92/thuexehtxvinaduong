import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/site/page-hero";
import { TrustGrid } from "@/components/site/trust-grid";
import { Button } from "@/components/ui/button";
import { dict, isLocale, lp } from "@/i18n";
import { getSetting } from "@/lib/settings";
import { heroPhoto } from "@/lib/site-photos";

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
    { label: t.nameLabel, value: company.name },
    { label: t.since, value: company.foundedYear },
    { label: d.footer.taxCode, value: company.taxCode },
    { label: d.footer.license, value: company.transportLicense },
    { label: d.footer.address, value: company.address },
  ].filter((f) => f.value);
  return (
    <main>
      <PageHero title={t.title} intro={t.intro} lang={lang} src={heroPhoto("DA_LAT")} />
      <section className="mx-auto grid max-w-6xl gap-8 px-4 pt-12 sm:pt-16 lg:grid-cols-[1.5fr_1fr] lg:gap-12">
        <div>
          <h2 className="font-heading text-2xl font-bold sm:text-3xl">{t.whoTitle}</h2>
          {t.who.map((p) => (
            <p key={p} className="mt-4 max-w-prose leading-relaxed text-muted-foreground">
              {p}
            </p>
          ))}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button size="lg" className="h-12 px-6 text-base" nativeButton={false} render={<Link href={lp(lang, "/#dat-xe")} />}>
              {d.home.ctaBook}
            </Button>
            <Button size="lg" variant="outline" className="h-12 px-6 text-base" nativeButton={false} render={<Link href={lp(lang, "/lien-he")} />}>
              {d.header.contact}
            </Button>
          </div>
        </div>
        <div className="h-fit rounded-2xl border bg-background p-5 sm:p-6">
          <h2 className="font-heading text-lg font-semibold">{t.infoTitle}</h2>
          <dl className="mt-4 grid gap-4 text-sm">
            {facts.map((f) => (
              <div key={f.label}>
                <dt className="text-muted-foreground">{f.label}</dt>
                <dd className="mt-0.5 text-base font-medium">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <div className="pb-14 sm:pb-20">
        <TrustGrid company={company} lang={lang} />
      </div>
    </main>
  );
}
