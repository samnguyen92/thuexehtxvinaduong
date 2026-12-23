import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, isNotNull, isNull, or } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { Stars } from "@/components/site/stars";
import { Badge } from "@/components/ui/badge";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { reviewStats } from "@/lib/reviews";
import { timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";
import { ReviewButtons } from "./review-buttons";

export const metadata: Metadata = { title: "Đánh giá của khách" };

const r = schema.reviews;
const postable = and(eq(r.allowPublic, true), isNotNull(r.comment));
const TABS = [
  { key: "cho-duyet", label: "Chờ duyệt", where: and(eq(r.status, "PENDING"), postable), empty: "Không có nhận xét nào chờ duyệt." },
  { key: "dang-hien", label: "Đang hiện trên web", where: and(eq(r.status, "PUBLISHED"), postable), empty: "Chưa đăng nhận xét nào." },
  { key: "da-an", label: "Không đăng", where: and(eq(r.status, "HIDDEN"), postable), empty: "Chưa ẩn nhận xét nào." },
  { key: "rieng", label: "Chỉ gửi HTX", where: or(eq(r.allowPublic, false), isNull(r.comment)), empty: "Chưa có đánh giá nào gửi riêng." },
];

export default async function AdminReviews({ searchParams }: PageProps<"/admin/danh-gia">) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  const [stats, counts, reviews] = await Promise.all([
    reviewStats(),
    Promise.all(TABS.map((t) => db.$count(r, t.where))),
    db.query.reviews.findMany({
      where: tab.where,
      orderBy: [desc(r.updatedAt)],
      limit: 100,
      with: { driver: { columns: { id: true, fullName: true } }, order: { with: { customer: true, originZone: true, destinationZone: true } } },
    }),
  ]);
  return (
    <>
      <PageHeader
        title="Đánh giá của khách"
        description={
          stats.count
            ? `Trung bình ${stats.average.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}/5 từ ${stats.count} chuyến. Điểm tính trên mọi đánh giá, kể cả nhận xét không đăng; web hiện điểm khi có từ 5 đánh giá.`
            : "Khách đánh giá trên trang đơn sau khi chuyến hoàn thành. Nhận xét chỉ lên web khi khách đồng ý và bạn duyệt."
        }
      />
      <section className="min-w-0 rounded-xl border bg-background">
        <div className="flex flex-wrap gap-1 border-b p-2">
          {TABS.map((t, i) => (
            <Link
              key={t.key}
              href={`/admin/danh-gia?tab=${t.key}`}
              className={cn("rounded-lg px-3 py-1.5 text-sm", t.key === tab.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
            >
              {t.label}
              {counts[i] ? <span className="ml-1.5 opacity-80">{counts[i]}</span> : null}
            </Link>
          ))}
        </div>
        {reviews.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">{tab.empty}</p>}
        <ul className="divide-y">
          {reviews.map((x) => (
            <li key={x.id} className="grid gap-2 p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <Stars rating={x.rating} label={`${x.rating} trên 5 sao`} />
                <span className="font-medium">
                  {x.order.originZone.name} → {x.order.destinationZone.name}
                </span>
                <Link href={`/admin/don-hang/${x.orderId}`} className="text-primary hover:underline">
                  {x.order.code}
                </Link>
                <span className="text-muted-foreground">{timeAgo(x.updatedAt)}</span>
                {x.rating <= 2 && <Badge variant="destructive">Cần gọi lại khách</Badge>}
              </div>
              {x.comment && <p className="max-w-3xl break-words whitespace-pre-line">{x.comment}</p>}
              <p className="text-xs text-muted-foreground">
                {x.order.customer.fullName} · {formatPhone(x.order.customer.phone)}
                {x.allowPublic && ` · trên web hiện "${x.displayName}"`}
                {x.driver && (
                  <>
                    {" "}· tài xế{" "}
                    <Link href={`/admin/tai-xe/${x.driver.id}`} className="underline">
                      {x.driver.fullName}
                    </Link>
                  </>
                )}
              </p>
              {x.allowPublic && x.comment && <ReviewButtons id={x.id} status={x.status} seenAt={x.updatedAt.toISOString()} />}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
