import Image from "next/image";
import { dict, type Locale } from "@/i18n";
import type { Company } from "@/lib/settings";
import { artOf } from "@/lib/site-photos";

/** Khu "xe có phù hiệu, giấy tờ rõ ràng, nhiều năm kinh nghiệm". */
export function TrustGrid({ company, lang }: { company: Company; lang: Locale }) {
  const h = dict(lang).home;
  const years = company.foundedYear ? new Date().getFullYear() - Number(company.foundedYear) : 0;
  const papers = [company.taxCode && `${h.taxCode}: ${company.taxCode}`, company.transportLicense && `${h.license}: ${company.transportLicense}`].filter(Boolean);
  const items = [
    { art: "phu-hieu", title: h.trust.badge.title, text: h.trust.badge.text, lines: [] },
    { art: "hop-dong", title: h.trust.papers.title, text: h.trust.papers.text, lines: papers },
    { art: "duong-dai", title: h.trust.experience.title(years), text: h.trust.experience.text, lines: [] },
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 pt-12 sm:pt-16">
      <h2 className="font-heading text-2xl font-bold text-balance sm:text-3xl">{h.trustTitle}</h2>
      <ul className="mt-6 grid gap-3 md:grid-cols-3 md:gap-5">
        {items.map(({ art, title, text, lines }) => (
          <li key={title} className="flex items-center overflow-hidden rounded-2xl border bg-background md:block">
            <Image src={artOf(art)} alt="" width={240} height={180} className="w-32 shrink-0 self-stretch object-cover md:aspect-[16/10] md:w-full" />
            <div className="p-4 md:p-5">
              <h3 className="font-heading text-lg leading-snug font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
              {lines.map((l) => (
                <p key={l} className="mt-2 text-sm font-medium">
                  {l}
                </p>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
