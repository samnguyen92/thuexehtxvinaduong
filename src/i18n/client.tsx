"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { dict } from "./index";

const LangContext = createContext<Locale>(DEFAULT_LOCALE);

/** Đặt ở layout trang khách. Ngoài provider (admin, tài xế) mặc định tiếng Việt. */
export function LangProvider({ lang, children }: { lang: Locale; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

export function useT() {
  return dict(useContext(LangContext));
}
