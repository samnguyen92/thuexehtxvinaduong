import type { Metadata } from "next";
import Link from "next/link";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { Plus, Upload } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db, schema } from "@/db";
import type { LeadSource, LeadStatus, LeadTier } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { LEAD_SOURCE_LABELS, LEAD_STATUS_LABELS, LEAD_TIER_LABELS } from "@/lib/leads/labels";
import { formatQuote, leadQuote, tripLine } from "@/lib/leads/quote";
import { formatPhone } from "@/lib/phone";
import { getBookingData } from "@/lib/site";
import { nowMs, timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";
import { CsvDialog } from "./csv-dialog";
import { KhachNav } from "./khach-nav";
import { LeadDialog } from "./lead-dialog";
import { TIER_STYLE } from "./tier";

export const metadata: Metadata = { title: "Tìm khách" };
// Lọc bài nhập tay hoặc CSV bằng AI.
export const maxDuration = 120;

const TABS: { key: string; label: string; status: LeadStatus[]; tier?: LeadTier }[] = [
  { key: "nong", label: "Nóng", status: ["NEW"], tier: "HOT" },
  { key: "am", label: "Ấm", status: ["NEW"], tier: "WARM" },
  { key: "dang-lien-he", label: "Đang liên hệ", status: ["CONTACTING"] },
  { key: "da-chot", label: "Đã chốt", status: ["WON"] },
  { key: "da-dong", label: "Không chốt", status: ["LOST", "REFUSED"] },
  { key: "loai", label: "AI loại", status: ["NEW"], tier: "DROP" },
];
const PAGE_SIZE = 100;

export default async function LeadsPage({ searchParams }: PageProps<"/admin/khach">) {
  await requireAdmin();
  const { tab: rawTab, nguon } = await searchParams;
  const tab = TABS.find((t) => t.key === rawTab) ?? TABS[0];
  const source = (Object.keys(LEAD_SOURCE_LABELS) as LeadSource[]).find((s) => s === nguon);
  const l = schema.leads;
  const [counts, rows, booking] = await Promise.all([
    db.select({ status: l.status, tier: l.tier, n: count() }).from(l).where(source && eq(l.source, source)).groupBy(l.status, l.tier),
    db.query.leads.findMany({
      where: and(inArray(l.status, tab.status), tab.tier && eq(l.tier, tab.tier), source && eq(l.source, source)),
      orderBy: [desc(l.createdAt)],
      limit: PAGE_SIZE,
    }),
    getBookingData(),
  ]);
  const now = nowMs();
  const href = (t: string, s?: string) => `/admin/khach?tab=${t}${s ? `&nguon=${s}` : ""}`;
  return (
    <>
      <AutoRefresh seconds={30} />
      <PageHeader
        title="Tìm khách"
        description="Khách tiềm năng từ web, Facebook, file CSV và khung chat. AI xếp loại, nhân viên tự liên hệ."
        actions={
          <>
            <CsvDialog
              trigger={
                <Button variant="outline">
                  <Upload /> Nhập CSV
                </Button>
              }
            />
            <LeadDialog
              trigger={
                <Button>
                  <Plus /> Thêm khách
                </Button>
              }
            />
          </>
        }
      />
      <KhachNav current="/admin/khach" />
      <nav className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={href(t.key, source)}
            className={cn("-mb-px shrink-0 border-b-2 px-3 py-2 text-sm", t.key === tab.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {t.label} ({counts.filter((c) => t.status.includes(c.status) && (!t.tier || c.tier === t.tier)).reduce((s, c) => s + c.n, 0)})
          </Link>
        ))}
      </nav>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="text-muted-foreground">Nguồn:</span>
        {[["", "Tất cả"] as const, ...Object.entries(LEAD_SOURCE_LABELS)].map(([key, label]) => (
          <Link key={key} href={href(tab.key, key)} className={cn("hover:text-foreground", (source ?? "") === key ? "font-medium underline underline-offset-4" : "text-muted-foreground")}>
            {label}
          </Link>
        ))}
      </div>
      <ul className="divide-y rounded-xl border bg-background">
        {rows.length === 0 && <li className="p-10 text-center text-sm text-muted-foreground">Chưa có khách nào ở mục này.</li>}
        {rows.map((x) => {
          const trip = x.kind === "TRIP" ? tripLine(x, booking.zones) : "";
          const quote = formatQuote(leadQuote(x, booking).prices);
          return (
            <li key={x.id}>
              <Link href={`/admin/khach/${x.id}`} className="grid gap-1 p-4 text-sm hover:bg-muted/50">
                <span className="flex flex-wrap items-center gap-2">
                  <Badge className={TIER_STYLE[x.tier]}>{LEAD_TIER_LABELS[x.tier]}</Badge>
                  <b className="min-w-0 break-words">{x.name || trip || "Khách chưa rõ tên"}</b>
                  {x.phone && <span className="font-medium text-primary">{formatPhone(x.phone)}</span>}
                  {x.status === "REFUSED" && <Badge variant="outline">{LEAD_STATUS_LABELS.REFUSED}</Badge>}
                  <span className="ml-auto text-xs text-muted-foreground">{timeAgo(x.createdAt, now)}</span>
                </span>
                {(x.name ? trip : "") && <span>{trip}</span>}
                {quote && <span className="text-emerald-700">Giá HTX: {quote}</span>}
                <span className="line-clamp-2 break-words text-muted-foreground">{x.content}</span>
                <span className="text-xs text-muted-foreground">
                  {[LEAD_SOURCE_LABELS[x.source], x.sourceName, x.assigneeName && `Phụ trách: ${x.assigneeName}`, x.reason].filter(Boolean).join(" · ")}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {rows.length === PAGE_SIZE && <p className="mt-3 text-center text-xs text-muted-foreground">Đang hiện {PAGE_SIZE} khách mới nhất.</p>}
    </>
  );
}
