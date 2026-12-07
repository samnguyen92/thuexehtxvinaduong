import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import type { Metadata } from "next";
import { getSetting } from "@/lib/settings";

/** Thẻ meta để Zalo xác thực tên miền (bắt buộc trước khi khai báo Webhook URL). */
export async function generateMetadata(): Promise<Metadata> {
  const { siteVerification } = await getSetting("zalo");
  return siteVerification ? { other: { "zalo-platform-site-verification": siteVerification } } : {};
}

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const company = await getSetting("company");
  return (
    <div className="flex min-h-svh flex-col bg-muted/40">
      <SiteHeader hotline={company.hotline} />
      <div className="flex-1">{children}</div>
      <SiteFooter company={company} />
    </div>
  );
}
