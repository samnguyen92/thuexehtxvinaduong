import type { Metadata } from "next";
import { and, desc, eq, gte, not, sql } from "drizzle-orm";
import { Bot, CircleAlert } from "lucide-react";
import { Field } from "@/components/form-field";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { NativeSelect } from "@/components/ui/native-select";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { nowMs, timeAgo } from "@/lib/time";
import { getZalo, zaloReady } from "@/lib/zalo/client";
import { SettingsForm } from "../cai-dat/settings-form";
import { saveAi } from "./actions";
import { FaqDialog } from "./faq-dialog";
import { TestChat } from "./test-chat";

export const metadata: Metadata = { title: "AI đặt xe" };

export default async function AiPage() {
  await requireAdmin();
  const now = nowMs();
  const since = new Date(now - 30 * 86400_000);
  const [ai, zalo, [usage], [orders], faqs, [webOrders]] = await Promise.all([
    getSetting("ai"),
    getZalo(),
    db
      .select({
        chats: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${schema.aiSessions.updatedAt} >= ${since.toISOString()}::timestamptz)::int`,
        cost: sql<number>`coalesce(sum(${schema.aiSessions.costUsd}::numeric), 0)::float`,
      })
      .from(schema.aiSessions)
      .where(not(sql`${schema.aiSessions.zaloUserId} like 'TEST:%'`)),
    db
      .select({ n: sql<number>`count(*)::int`, done: sql<number>`count(*) filter (where ${schema.orders.status} in ('CONFIRMED','IN_PROGRESS','COMPLETED'))::int` })
      .from(schema.orders)
      .where(and(eq(schema.orders.source, "ZALO"), gte(schema.orders.createdAt, since))),
    db.query.faqs.findMany({ orderBy: [desc(schema.faqs.updatedAt)], limit: 200 }),
    db
      .select({ n: sql<number>`coalesce(sum(jsonb_array_length(${schema.chatConversations.orderIds})), 0)::int` })
      .from(schema.chatConversations)
      .where(gte(schema.chatConversations.lastMessageAt, since)),
  ]);
  const webOn = ai.webEnabled && ai.apiKey;
  const zaloOn = ai.enabled && ai.apiKey;

  return (
    <>
      <PageHeader
        title="AI đặt xe"
        description="Khách chat trên website hoặc nhắn Zalo OA: AI báo giá, gợi ý chuyến tài xế đã đăng, hỏi đủ thông tin rồi tạo đơn và gửi link thanh toán."
      />
      <div className="grid min-w-0 grid-cols-1 gap-6">
        <section className="grid gap-3 rounded-xl border bg-background p-4 sm:grid-cols-5">
          <div className="flex items-center gap-2 sm:col-span-5">
            {webOn || zaloOn ? <Bot className="size-5 text-emerald-600" /> : <CircleAlert className="size-5 text-amber-600" />}
            <p className="font-medium">
              Website: {webOn ? "đang bật" : "đang tắt"} · Zalo OA: {zaloOn ? "đang bật" : "đang tắt"}
            </p>
          </div>
          {!zaloReady(zalo) && <p className="text-sm text-amber-700 sm:col-span-5">Chưa kết nối Zalo OA: AI không trả lời được trên Zalo, và admin không nhận được tin báo khi khách chat web cần nhân viên.</p>}
          {ai.lastError && (
            <p className="rounded-lg bg-destructive/10 p-2 text-sm text-destructive sm:col-span-5">
              Lỗi gần nhất: {ai.lastError}
              {ai.lastErrorAt ? ` (${timeAgo(new Date(ai.lastErrorAt), now)})` : ""}
            </p>
          )}
          <Stat label="Khách đã chat" value={String(usage?.chats ?? 0)} />
          <Stat label="Chat trong 30 ngày" value={String(usage?.active ?? 0)} />
          <Stat label="Đơn qua Zalo (30 ngày)" value={`${orders?.n ?? 0} · ${orders?.done ?? 0} đã cọc`} />
          <Stat label="Đơn qua chat web (30 ngày)" value={String(webOrders?.n ?? 0)} />
          <Stat label="Chi phí AI (tổng)" value={`$${(usage?.cost ?? 0).toFixed(2)}`} />
        </section>

        <SettingsForm
          title="Cấu hình"
          description="Dùng chung API key OpenRouter với chatbot. Trên OpenRouter, chi phí app này hiện với tên “Vinaduong Dat Xe”."
          action={saveAi}
        >
          <Field label="Khung chat trên website">
            <NativeSelect name="webEnabled" defaultValue={ai.webEnabled ? "1" : "0"}>
              <option value="0">Tắt: hiện nút Zalo</option>
              <option value="1">Bật: AI trả lời khách</option>
            </NativeSelect>
          </Field>
          <Field label="Trả lời trên Zalo OA">
            <NativeSelect name="enabled" defaultValue={ai.enabled ? "1" : "0"}>
              <option value="0">Tắt: nhân viên trả lời</option>
              <option value="1">Bật: AI trả lời khách</option>
            </NativeSelect>
          </Field>
          <Field label="Câu chào website" hint="Để trống: dùng câu mặc định.">
            <Textarea name="welcomeVi" rows={2} maxLength={500} defaultValue={ai.welcomeVi} />
          </Field>
          <Field label="Câu chào website (tiếng Anh)" hint="Để trống: dùng câu mặc định.">
            <Textarea name="welcomeEn" rows={2} maxLength={500} defaultValue={ai.welcomeEn} />
          </Field>
          <Field label="Số tin website tối đa mỗi 24 giờ" hint="Quá số này AI ngừng trả lời và chuyển nhân viên, để không tốn tiền khi bị spam.">
            <Input name="webDailyLimit" inputMode="numeric" defaultValue={ai.webDailyLimit} />
          </Field>
          <Field label="API key OpenRouter" hint={ai.apiKey ? "Đã lưu. Để trống nếu không đổi." : "Lấy ở openrouter.ai → Keys (dán cùng key với chatbot)."}>
            <Input name="apiKey" type="password" autoComplete="off" placeholder={ai.apiKey ? "••••••••" : "sk-or-..."} />
          </Field>
          <Field label="Model" hint="Mặc định anthropic/claude-haiku-5.5: nhanh, rẻ, gọi công cụ tốt.">
            <Input name="model" defaultValue={ai.model} />
          </Field>
          <Field label="Bắt đầu hội thoại mới sau (giờ im lặng)">
            <Input name="resetHours" inputMode="numeric" defaultValue={ai.resetHours} />
          </Field>
        </SettingsForm>

        <section className="rounded-xl border bg-background">
          <div className="flex items-center justify-between gap-3 border-b p-4">
            <div>
              <h2 className="font-medium">Câu trả lời mẫu</h2>
              <p className="text-sm text-muted-foreground">
                Dạy AI những điều ngoài bảng giá: hành lý, trẻ em, hoá đơn, đi về trong ngày... Dùng cho cả website và Zalo.
              </p>
            </div>
            <FaqDialog trigger="Thêm" />
          </div>
          <ul className="divide-y">
            {faqs.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">Chưa có câu nào.</li>}
            {faqs.map((f) => (
              <li key={f.id} className="flex items-start justify-between gap-3 p-4 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {f.question} {!f.active && <Badge variant="secondary">Tắt</Badge>}
                  </p>
                  <p className="whitespace-pre-wrap text-muted-foreground">{f.answer}</p>
                </div>
                <FaqDialog key={f.updatedAt.toISOString()} faq={{ id: f.id, question: f.question, answer: f.answer, active: f.active }} trigger="Sửa" />
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border bg-background">
          <div className="border-b p-4">
            <h2 className="font-medium">Chat thử</h2>
            <p className="text-sm text-muted-foreground">Dùng cấu hình đã lưu. Không tạo đơn, không giữ chỗ, không báo nhân viên.</p>
          </div>
          <div className="p-4">
            <TestChat disabled={!ai.apiKey} />
          </div>
        </section>
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-heading text-lg font-semibold">{value}</p>
    </div>
  );
}
