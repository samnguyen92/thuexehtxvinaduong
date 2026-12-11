import type { Locale } from "./config";
import { en } from "./en";
import { vi, type Dict } from "./vi";

export * from "./config";
export type { Dict };

const DICTS: Record<Locale, Dict> = { vi, en };

/** Bộ chữ theo ngôn ngữ (dùng được cả ở Server và Client Component). */
export function dict(lang: Locale): Dict {
  return DICTS[lang];
}
