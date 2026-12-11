import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Be_Vietnam_Pro } from "next/font/google";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LOCALES, dict, isLocale } from "@/i18n";
import { LangProvider } from "@/i18n/client";
import { getSetting } from "@/lib/settings";
import "../globals.css";

const sans = Be_Vietnam_Pro({
  variable: "--font-sans",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

/** Root layout trang khách. Tiếng Việt ở "/", tiếng Anh ở "/en" (proxy viết lại "/..." thành "/vi/..."). */
export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const t = dict(isLocale(lang) ? lang : "vi");
  const { siteVerification } = await getSetting("zalo");
  return {
    metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
    title: { default: t.meta.title, template: t.meta.template },
    description: t.meta.description,
    icons: { icon: "/brand/logo-256.png", apple: "/brand/icon-192.png" },
    // Thẻ meta để Zalo xác thực tên miền (bắt buộc trước khi khai báo Webhook URL).
    ...(siteVerification ? { other: { "zalo-platform-site-verification": siteVerification } } : {}),
  };
}

export default async function SiteLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const company = await getSetting("company");
  return (
    <html lang={lang} className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <LangProvider lang={lang}>
          <TooltipProvider>
            <div className="flex min-h-svh flex-col bg-muted/40">
              <SiteHeader hotline={company.hotline} lang={lang} />
              <div className="flex-1">{children}</div>
              <SiteFooter company={company} lang={lang} />
            </div>
          </TooltipProvider>
        </LangProvider>
        <Toaster theme="light" richColors position="top-center" />
      </body>
    </html>
  );
}
