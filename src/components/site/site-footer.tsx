import Link from "next/link";
import { dict, lp, type Locale } from "@/i18n";
import type { Company } from "@/lib/settings";

export function SiteFooter({ company, lang }: { company: Company; lang: Locale }) {
  const t = dict(lang).footer;
  const lines = [
    company.taxCode && `${t.taxCode}: ${company.taxCode}`,
    company.transportLicense && `${t.license}: ${company.transportLicense}`,
    company.address && `${t.address}: ${company.address}`,
    company.hotline && `Hotline: ${company.hotline}`,
    company.email && `Email: ${company.email}`,
  ].filter(Boolean);
  return (
    <footer className="bg-brand-black text-white/70">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-10 pb-6 text-sm sm:grid-cols-[2fr_1fr]">
        <div>
          <p className="font-heading text-base font-semibold text-white">{company.name}</p>
          <ul className="mt-2 space-y-1">
            {lines.map((l) => (
              <li key={l as string}>{l}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <Link href={lp(lang, "/chinh-sach")} className="hover:text-white">
            {t.policy}
          </Link>
          <Link href={lp(lang, "/tra-cuu")} className="hover:text-white">
            {t.lookup}
          </Link>
          <Link href="/tai-xe" className="hover:text-white">
            {t.drivers}
          </Link>
        </div>
      </div>
      <p className="border-t border-white/10 px-4 pt-4 pb-20 text-center text-xs text-white/60 sm:pb-4">
        © {new Date().getFullYear()} {company.shortName}. {t.tagline}
      </p>
    </footer>
  );
}
