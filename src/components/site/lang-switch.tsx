"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Languages } from "lucide-react";
import { lp, stripLocale, type Locale } from "@/i18n/config";
import { useT } from "@/i18n/client";

/** Nút chuyển Việt ⇄ Anh, giữ nguyên trang và tham số đang xem. */
export function LangSwitch({ lang }: { lang: Locale }) {
  const t = useT();
  const pathname = usePathname();
  const search = useSearchParams();
  const other: Locale = lang === "vi" ? "en" : "vi";
  const qs = search.toString();
  const href = `${lp(other, stripLocale(pathname))}${qs ? `?${qs}` : ""}`;
  return (
    <Link
      href={href}
      hrefLang={other}
      aria-label={t.header.switchLabel}
      className="flex items-center gap-1.5 rounded-md px-2.5 py-2 text-white/80 hover:bg-white/10 hover:text-white"
    >
      <Languages className="size-4" />
      <span className="text-xs font-semibold uppercase">{other === "en" ? "EN" : "VI"}</span>
    </Link>
  );
}
