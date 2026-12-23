import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Be_Vietnam_Pro } from "next/font/google";
import { ChatWidget } from "@/components/site/chat-widget";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { MessageCircle } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LOCALES, dict, isLocale } from "@/i18n";
import { LangProvider } from "@/i18n/client";
import { getSetting } from "@/lib/settings";
import { getZalo, oaChatUrl } from "@/lib/zalo/client";
import "../globals.css";

const sans = Be_Vietnam_Pro({
  variable: "--font-sans",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

// Không đặt dynamicParams = false ở đây: Next áp cho cả cây trang, tuyến mới thêm trong quản trị sẽ thành 404.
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
    openGraph: { type: "website", siteName: "HTX Vinaduong", locale: lang === "en" ? "en_US" : "vi_VN", title: t.meta.title, description: t.meta.description, images: ["/brand/og.png"] },
    icons: { icon: "/brand/logo-256.png", apple: "/brand/icon-192.png" },
    // Thẻ meta để Zalo xác thực tên miền (bắt buộc trước khi khai báo Webhook URL).
    ...(siteVerification ? { other: { "zalo-platform-site-verification": siteVerification } } : {}),
  };
}

export default async function SiteLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [company, zalo, ai] = await Promise.all([getSetting("company"), getZalo(), getSetting("ai")]);
  const webChat = ai.webEnabled && Boolean(ai.apiKey);
  const oaUrl = oaChatUrl(zalo, company.zaloOaUrl);
  const { header } = dict(lang);
  return (
    <html lang={lang} className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <LangProvider lang={lang}>
          <TooltipProvider>
            <div className="flex min-h-svh flex-col bg-muted/40">
              <SiteHeader hotline={company.hotline} lang={lang} />
              <div className="flex-1">{children}</div>
              <SiteFooter company={company} lang={lang} />
              {webChat && (
                <ChatWidget
                  welcome={(lang === "en" ? ai.welcomeEn : ai.welcomeVi) || dict(lang).chat.welcome}
                  hotline={company.hotline}
                  oaUrl={oaUrl}
                />
              )}
              {/* Góc phải dành cho khung chat AI khi bật; nút gọi luôn có ở đầu trang. */}
              {oaUrl && (
                <a
                  href={oaUrl}
                  target="_blank"
                  rel="noopener"
                  aria-label={header.zaloChat}
                  className={`fixed bottom-4 z-30 flex h-12 items-center gap-2 rounded-full bg-sky-600 px-4 text-sm font-medium text-white shadow-lg hover:bg-sky-700 ${webChat ? "left-4" : "right-4"}`}
                >
                  <MessageCircle className="size-5" /> Zalo
                </a>
              )}
            </div>
          </TooltipProvider>
        </LangProvider>
        <Toaster theme="light" richColors position="top-center" />
      </body>
    </html>
  );
}
