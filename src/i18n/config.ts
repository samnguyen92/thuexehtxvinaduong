/** Ngôn ngữ trang khách. Tiếng Việt mặc định, không có tiền tố URL; tiếng Anh dưới /en. */
export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "vi";

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

/** Đường dẫn theo ngôn ngữ: lp("en", "/chuyen-xe") → "/en/chuyen-xe"; lp("vi", "/") → "/". */
export function lp(lang: Locale, path: string) {
  if (lang === DEFAULT_LOCALE) return path;
  return path === "/" ? `/${lang}` : path.startsWith("/#") ? `/${lang}${path.slice(1)}` : `/${lang}${path}`;
}

/** Bỏ tiền tố ngôn ngữ: "/en/chuyen-xe" → "/chuyen-xe". */
export function stripLocale(path: string) {
  for (const l of LOCALES) {
    if (path === `/${l}`) return "/";
    if (path.startsWith(`/${l}/`)) return path.slice(l.length + 1);
  }
  return path;
}

/** Tên vùng theo ngôn ngữ (tên tiếng Anh admin nhập, không có thì dùng tên tiếng Việt). */
export function zoneName(z: { name: string; nameEn?: string | null }, lang: Locale) {
  return lang === "en" && z.nameEn ? z.nameEn : z.name;
}
