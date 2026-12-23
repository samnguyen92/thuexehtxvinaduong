import { BadgeCheck, FileCheck2, Route, ShieldCheck } from "lucide-react";
import { dict, type Locale } from "@/i18n";
import type { Company } from "@/lib/settings";

/** Khu "xe có phù hiệu, giấy tờ rõ ràng, nhiều năm kinh nghiệm". */
export function TrustGrid({ company, lang }: { company: Company; lang: Locale }) {
  const h = dict(lang).home;
  const years = company.foundedYear ? new Date().getFullYear() - Number(company.foundedYear) : 0;
  const papers = [company.taxCode && `${h.taxCode}: ${company.taxCode}`, company.transportLicense && `${h.license}: ${company.transportLicense}`].filter(Boolean);
  const items = [
    { icon: BadgeCheck, title: h.trust.badge.title, text: h.trust.badge.text, lines: [] },
    { icon: FileCheck2, title: h.trust.papers.title, text: h.trust.papers.text, lines: papers },
    { icon: Route, title: h.trust.experience.title(years), text: h.trust.experience.text, lines: [] },
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 pt-12 sm:pt-16">
      <p className="flex items-center gap-2 text-sm font-semibold tracking-wider text-primary">
        <ShieldCheck className="size-4" /> {h.trustKicker}
      </p>
      <h2 className="mt-2 font-heading text-2xl font-bold text-balance sm:text-3xl">{h.trustTitle}</h2>
      <ul className="mt-6 grid gap-4 md:grid-cols-3">
        {items.map(({ icon: Icon, title, text, lines }) => (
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
    </section>
  );
}
