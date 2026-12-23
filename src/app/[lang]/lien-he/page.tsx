import type { Metadata } from "next";
import Link from "next/link";
import { Check, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { PageHero } from "@/components/site/page-hero";
import { Button } from "@/components/ui/button";
import { dict, isLocale, lp } from "@/i18n";
import { telHref } from "@/lib/phone";
import { getSetting } from "@/lib/settings";
import { heroPhoto } from "@/lib/site-photos";
import { getZalo, oaChatUrl } from "@/lib/zalo/client";

// Đổi thông tin HTX trong quản trị gọi revalidateSite(); mốc này chỉ để phòng hờ.
export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/lien-he">): Promise<Metadata> {
  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : "vi";
  const t = dict(lang).contactPage;
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: lp(lang, "/lien-he"), languages: { vi: "/lien-he", en: "/en/lien-he" } },
    openGraph: { title: t.metaTitle, description: t.metaDescription, images: ["/brand/og.png"] },
  };
}

export default async function ContactPage({ params }: PageProps<"/[lang]/lien-he">) {
  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : "vi";
  const d = dict(lang);
  const t = d.contactPage;
  const [company, zalo] = await Promise.all([getSetting("company"), getZalo()]);
  const oaUrl = oaChatUrl(zalo, company.zaloOaUrl);
  const channels = [
    company.hotline && { icon: Phone, label: t.call, value: company.hotline, href: telHref(company.hotline) },
    oaUrl && { icon: MessageCircle, label: t.zalo, value: company.shortName, href: oaUrl },
    company.email && { icon: Mail, label: t.email, value: company.email, href: `mailto:${company.email}` },
    company.address && { icon: MapPin, label: t.address, value: company.address, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(company.address)}` },
  ].filter((c) => !!c);
  const lists = [
    { title: t.whenTitle, items: t.when },
    { title: t.tellTitle, items: t.tell },
  ];
  return (
    <main>
      <PageHero title={t.title} intro={t.intro} lang={lang} src={heroPhoto("VUNG_TAU")} />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        {channels.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
            {channels.map(({ icon: Icon, label, value, href }) => (
              <li key={label}>
                <a
                  href={href}
                  {...(href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}
                  className="flex h-full items-start gap-4 rounded-2xl border bg-background p-5 transition-colors hover:border-primary"
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                    <Icon className="size-6" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm text-muted-foreground">{label}</span>
                    <span className="mt-0.5 block font-heading text-lg font-semibold break-words">{value}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border bg-background p-5">{t.none}</p>
        )}
        <div className="mt-10 grid gap-8 sm:grid-cols-2 sm:gap-12">
          {lists.map((l) => (
            <section key={l.title}>
              <h2 className="font-heading text-xl font-bold sm:text-2xl">{l.title}</h2>
              <ul className="mt-4 grid gap-3">
                {l.items.map((x) => (
                  <li key={x} className="flex gap-2.5">
                    <Check className="mt-0.5 size-5 shrink-0 text-primary" /> {x}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <section className="mt-12 flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-brand-black p-6 text-white sm:p-8">
          <div>
            <h2 className="font-heading text-xl font-bold sm:text-2xl">{t.onlineTitle}</h2>
            <p className="mt-1.5 text-white/80">{t.onlineText}</p>
          </div>
          <Button size="lg" className="h-12 px-6 text-base" nativeButton={false} render={<Link href={lp(lang, "/#dat-xe")} />}>
            {d.home.ctaBook}
          </Button>
        </section>
      </div>
    </main>
  );
}
