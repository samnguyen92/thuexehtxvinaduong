import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { inArray } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Badge } from "@/components/ui/badge";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { loadChat } from "@/lib/chat";
import { CHAT_STATUS_LABELS, ORDER_STATUS_LABELS } from "@/lib/labels";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { FaqDialog } from "../../ai/faq-dialog";
import { ChatControls, ReplyBox } from "./chat-controls";

export const metadata: Metadata = { title: "Hội thoại" };

export default async function ChatPage({ params }: PageProps<"/admin/chat/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const chat = await loadChat(id);
  if (!chat) notFound();
  const orders = chat.orderIds.length
    ? await db.query.orders.findMany({ where: inArray(schema.orders.id, chat.orderIds), columns: { id: true, code: true, status: true } })
    : [];
  return (
    <div className="mx-auto max-w-3xl">
      <AutoRefresh seconds={5} />
      <Link href="/admin/chat" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Chat khách hàng
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="font-heading text-xl font-semibold">Khách {id.slice(0, 6).toUpperCase()}</h1>
        <Badge variant={chat.status === "waiting" ? "default" : "secondary"}>{CHAT_STATUS_LABELS[chat.status]}</Badge>
        {chat.status === "human" && chat.assignee && <span className="text-sm text-muted-foreground">{chat.assignee.name}</span>}
        {orders.map((o) => (
          <Link key={o.id} href={`/admin/don-hang/${o.id}`} className="text-sm text-primary underline">
            {o.code} · {ORDER_STATUS_LABELS[o.status]}
          </Link>
        ))}
        <div className="ml-auto">
          <ChatControls id={id} status={chat.status} />
        </div>
      </div>
      <div className="grid gap-3 rounded-xl border bg-background p-4">
        {chat.messages.map((m, i) =>
          m.role === "system" ? (
            <p key={m.id} className="text-center text-xs text-muted-foreground">
              {m.content} · {formatDateTime(m.createdAt)}
            </p>
          ) : (
            <div key={m.id} className={cn("grid max-w-[85%] gap-1", m.role === "user" ? "justify-self-start" : "justify-self-end")}>
              <p
                className={cn(
                  "rounded-2xl px-3.5 py-2 text-sm break-words whitespace-pre-wrap",
                  m.role === "user" ? "bg-muted" : m.role === "staff" ? "bg-emerald-600 text-white" : "bg-sky-50 text-sky-950",
                )}
              >
                {m.content}
              </p>
              <p className={cn("flex items-center gap-2 text-xs text-muted-foreground", m.role !== "user" && "justify-end")}>
                {m.role === "user" ? "Khách" : m.role === "staff" ? (m.user?.name ?? "Nhân viên") : "AI"} · {formatDateTime(m.createdAt)}
                {m.role !== "user" && (
                  <FaqDialog
                    faq={{ question: chat.messages.slice(0, i).findLast((x) => x.role === "user")?.content ?? "", answer: m.content }}
                    trigger="Dạy AI"
                  />
                )}
              </p>
            </div>
          ),
        )}
      </div>
      <ReplyBox id={id} status={chat.status} unread={chat.unreadCount} count={chat.messages.length} />
    </div>
  );
}
