import type { Metadata } from "next";
import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { spentToday } from "@/lib/leads/ai";
import { getSetting } from "@/lib/settings";
import { formatDateTime, nowMs, timeAgo } from "@/lib/time";
import { ActionButton } from "../../telegram/action-button";
import { deleteCampaign, scanNow } from "../actions";
import { KhachNav } from "../khach-nav";
import { CampaignDialog, type CampaignValues } from "./campaign-dialog";

export const metadata: Metadata = { title: "Chiến dịch quét web" };
// "Quét ngay" chờ AI tìm và mở từng trang để kiểm tra.
export const maxDuration = 180;

const NEW: CampaignValues = {
  name: "",
  description: "Khách sạn, công ty tổ chức sự kiện và văn phòng ở TP.HCM hay cần thuê xe 4 hoặc 7 chỗ có tài xế để đưa đón khách đi tỉnh. Không lấy nhà xe, hãng taxi hay nơi cho thuê xe.",
  keywords: "khách sạn, công ty sự kiện, đưa đón khách",
  area: "TP.HCM",
  runHour: 8,
  maxPerRun: 10,
  enabled: true,
};
const usd = (n: number) => `${n.toFixed(3).replace(".", ",")} USD`;

export default async function CampaignsPage() {
  await requireAdmin();
  const [campaigns, runs, cfg, ai, spent] = await Promise.all([
    db.query.leadCampaigns.findMany({ orderBy: [asc(schema.leadCampaigns.createdAt)] }),
    db.query.leadRuns.findMany({ where: eq(schema.leadRuns.kind, "SCAN"), orderBy: [desc(schema.leadRuns.createdAt)], limit: 15 }),
    getSetting("leads"),
    getSetting("ai"),
    spentToday(),
  ]);
  const now = nowMs();
  return (
    <>
      <PageHeader
        title="Chiến dịch quét web"
        description="Tìm công ty, khách sạn, đơn vị có thể thuê xe thường xuyên."
        actions={
          <CampaignDialog
            campaign={NEW}
            trigger={
              <Button>
                <Plus /> Tạo chiến dịch
              </Button>
            }
          />
        }
      />
      <KhachNav current="/admin/khach/chien-dich" />
      <div className="grid min-w-0 grid-cols-1 gap-4">
        {!ai.apiKey && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Chưa có API key OpenRouter nên chưa quét được. Nhập ở <Link href="/admin/ai" className="underline">AI đặt xe</Link>.
          </p>
        )}
        {!cfg.autoScan && campaigns.length > 0 && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Tự động tìm khách đang tắt, chiến dịch chỉ chạy khi bấm Quét ngay. Bật ở <Link href="/admin/khach/cai-dat" className="underline">Cài đặt</Link>.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          Hôm nay đã dùng <b className="text-foreground">{usd(spent)}</b> trên mức tối đa {usd(cfg.dailyUsd)}.
        </p>

        {campaigns.length === 0 && <p className="rounded-xl border bg-background p-10 text-center text-sm text-muted-foreground">Chưa có chiến dịch nào.</p>}
        {campaigns.map((c) => (
          <section key={c.id} className="grid gap-2 rounded-xl border bg-background p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-medium">{c.name}</h2>
              <Badge variant={c.enabled ? "default" : "secondary"}>{c.enabled ? `Mỗi ngày lúc ${String(c.runHour).padStart(2, "0")}:00` : "Đang tạm dừng"}</Badge>
              <span className="text-xs text-muted-foreground">{c.lastRunAt ? `Chạy lần cuối ${timeAgo(c.lastRunAt, now)}` : "Chưa chạy lần nào"}</span>
            </div>
            <p className="break-words">{c.description}</p>
            <p className="text-xs break-words text-muted-foreground">{[c.area && `Khu vực: ${c.area}`, c.keywords && `Từ khoá: ${c.keywords}`, `Tối đa ${c.maxPerRun} nơi mỗi lần`].filter(Boolean).join(" · ")}</p>
            {c.lastError && <p className="rounded-lg bg-destructive/10 p-2 text-destructive">{c.lastError}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              <ActionButton action={scanNow.bind(null, c.id)} size="sm">
                <Search /> Quét ngay
              </ActionButton>
              <CampaignDialog
                key={c.updatedAt.getTime()}
                campaign={{ id: c.id, name: c.name, description: c.description, keywords: c.keywords, area: c.area, runHour: c.runHour, maxPerRun: c.maxPerRun, enabled: c.enabled }}
                trigger={
                  <Button variant="outline" size="sm">
                    <Pencil /> Sửa
                  </Button>
                }
              />
              <ActionButton action={deleteCampaign.bind(null, c.id)} size="sm" variant="ghost" confirmText={`Xoá chiến dịch "${c.name}"? Khách đã tìm được vẫn giữ lại.`}>
                <Trash2 /> Xoá
              </ActionButton>
            </div>
          </section>
        ))}

        {runs.length > 0 && (
          <section className="rounded-xl border bg-background">
            <h2 className="border-b p-4 font-medium">Các lần quét gần đây</h2>
            <ul className="divide-y text-sm">
              {runs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
                  <span className="text-muted-foreground">{formatDateTime(r.createdAt)}</span>
                  <span>{campaigns.find((c) => c.id === r.campaignId)?.name ?? "Chiến dịch đã xoá"}</span>
                  {r.error ? (
                    <span className="text-destructive">{r.error}</span>
                  ) : (
                    <span>
                      Tìm thấy {r.found}, thêm {r.added} khách mới
                    </span>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground">
                    {r.searches} lượt tìm · {usd(Number(r.costUsd))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
