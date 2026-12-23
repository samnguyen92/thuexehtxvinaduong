import type { MetadataRoute } from "next";
import { LOCALES, lp } from "@/i18n/config";

const PATHS = ["/", "/chuyen-xe", "/chinh-sach"];

/** Trang khách cho Google, kèm bản tiếng Anh của từng trang. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const url = (lang: (typeof LOCALES)[number], path: string) => `${base}${lp(lang, path)}`;
  return PATHS.flatMap((path) =>
    LOCALES.map((lang) => ({
      url: url(lang, path),
      changeFrequency: path === "/chinh-sach" ? ("monthly" as const) : ("daily" as const),
      priority: path === "/" ? 1 : 0.6,
      alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, url(l, path)])) },
    })),
  );
}
