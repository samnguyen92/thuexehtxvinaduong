import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { getSetting } from "@/lib/settings";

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
