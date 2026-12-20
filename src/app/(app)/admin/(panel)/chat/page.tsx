import type { Metadata } from "next";
import Link from "next/link";
import { count, desc, inArray } from "drizzle-orm";
import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { db, schema } from "@/db";
import type { ChatStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { webChatOn } from "@/lib/chat";
import { CHAT_STATUS_LABELS } from "@/lib/labels";
import { nowMs, timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Chat khách hàng" };

const TABS: { key: string; label: string; statuses: ChatStatus[] }[] = [
  { key: "can-tra-loi", label: "Cần nhân viên", statuses: ["waiting", "human"] },
  { key: "ai", label: "AI đang trả lời", statuses: ["bot"] },
  { key: "da-dong", label: "Đã đóng", statuses: ["closed"] },
];
const ROLE = { user: "Khách", bot: "AI", staff: "Nhân viên", system: "Ghi chú" } as const;

export default async function ChatListPage({ searchParams }: PageProps<"/admin/chat">) {
  await requireAdmin();
  const { tab: raw } = await searchParams;
  const tab = TABS.find((t) => t.key === raw) ?? TABS[0];
  const [counts, rows, on] = await Promise.all([
    db.select({ status: schema.chatConversations.status, n: count() }).from(schema.chatConversations).groupBy(schema.chatConversations.status),
    db.query.chatConversations.findMany({
      where: inArray(schema.chatConversations.status, tab.statuses),
      orderBy: [desc(schema.chatConversations.lastMessageAt)],
      limit: 100,
      with: { messages: { orderBy: [desc(schema.chatMessages.createdAt)], limit: 1 }, assignee: { columns: { name: true } } },
    }),
    webChatOn(),
  ]);
  const now = nowMs();
  return (
    <>
      <AutoRefresh seconds={10} />
      <PageHeader title="Chat khách hàng" description="Khách nhắn ở khung chat website. AI trả lời trước, nhân viên tiếp nhận khi cần." />
      {!on && (
        <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Khung chat đang tắt nên khách không thấy. Bật ở <Link href="/admin/ai" className="underline">AI đặt xe</Link>.
        </p>
      )}
      <nav className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin/chat?tab=${t.key}`}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm",
              t.key === tab.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label} ({counts.filter((c) => t.statuses.includes(c.status)).reduce((s, c) => s + c.n, 0)})
          </Link>
        ))}
      </nav>
      <ul className="divide-y rounded-xl border bg-background">
        {rows.length === 0 && <li className="p-10 text-center text-sm text-muted-foreground">Không có hội thoại nào.</li>}
        {rows.map((c) => (
          <li key={c.id}>
            <Link href={`/admin/chat/${c.id}`} className="grid gap-1 p-4 text-sm hover:bg-muted/50">
              <span className="flex flex-wrap items-center gap-2">
                <b>Khách {c.id.slice(0, 6).toUpperCase()}</b>
                <Badge variant={c.status === "waiting" ? "default" : "secondary"}>{CHAT_STATUS_LABELS[c.status]}</Badge>
                {c.locale === "en" && <Badge variant="outline">EN</Badge>}
                {c.orderIds.length > 0 && <Badge variant="outline">{c.orderIds.length} đơn</Badge>}
                {c.status !== "bot" && c.unreadCount > 0 && <Badge>{c.unreadCount} tin mới</Badge>}
                <span className="ml-auto text-xs text-muted-foreground">{timeAgo(c.lastMessageAt, now)}</span>
              </span>
              {c.messages[0] && (
                <span className="truncate text-muted-foreground">
                  {ROLE[c.messages[0].role]}: {c.messages[0].content}
                </span>
              )}
              {c.status === "waiting" && c.handoffReason && <span className="truncate text-xs text-primary">{c.handoffReason}</span>}
              {c.status === "human" && c.assignee && <span className="text-xs text-muted-foreground">{c.assignee.name} đang trả lời</span>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
