import type { Metadata } from "next";
import { and, eq, gte, not, sql } from "drizzle-orm";
import { Bot, CircleAlert } from "lucide-react";
import { Field } from "@/components/form-field";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { nowMs, timeAgo } from "@/lib/time";
import { getZalo, zaloReady } from "@/lib/zalo/client";
import { SettingsForm } from "../cai-dat/settings-form";
import { saveAi } from "./actions";
import { TestChat } from "./test-chat";

export const metadata: Metadata = { title: "AI đặt xe" };

export default async function AiPage() {
  await requireAdmin();
  const now = nowMs();
  const since = new Date(now - 30 * 86400_000);
  const [ai, zalo, [usage], [orders]] = await Promise.all([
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
  ]);

  return (
    <>
      <PageHeader
        title="AI đặt xe qua Zalo"
        description="Khách nhắn Zalo OA: AI báo giá, gợi ý chuyến tài xế đã đăng, hỏi đủ thông tin rồi tạo đơn và gửi link thanh toán."
      />
      <div className="grid min-w-0 grid-cols-1 gap-6">
        <section className="grid gap-3 rounded-xl border bg-background p-4 sm:grid-cols-4">
          <div className="flex items-center gap-2 sm:col-span-4">
            {ai.enabled && ai.apiKey ? <Bot className="size-5 text-emerald-600" /> : <CircleAlert className="size-5 text-amber-600" />}
            <p className="font-medium">
              {ai.enabled && ai.apiKey ? "AI đang trả lời khách" : "AI đang tắt: khách nhắn OA sẽ chờ nhân viên trả lời"}
            </p>
          </div>
          {!zaloReady(zalo) && <p className="text-sm text-amber-700 sm:col-span-4">Chưa kết nối Zalo OA: AI chỉ chạy thử được ở khung bên dưới.</p>}
          {ai.lastError && (
            <p className="rounded-lg bg-destructive/10 p-2 text-sm text-destructive sm:col-span-4">
              Lỗi gần nhất: {ai.lastError}
              {ai.lastErrorAt ? ` (${timeAgo(new Date(ai.lastErrorAt), now)})` : ""}
            </p>
          )}
          <Stat label="Khách đã chat" value={String(usage?.chats ?? 0)} />
          <Stat label="Chat trong 30 ngày" value={String(usage?.active ?? 0)} />
          <Stat label="Đơn qua Zalo (30 ngày)" value={`${orders?.n ?? 0} · ${orders?.done ?? 0} đã cọc`} />
          <Stat label="Chi phí AI (tổng)" value={`$${(usage?.cost ?? 0).toFixed(2)}`} />
        </section>

        <SettingsForm
          title="Cấu hình"
          description="Dùng chung API key OpenRouter với chatbot. Trên OpenRouter, chi phí app này hiện với tên “Vinaduong Dat Xe”."
          action={saveAi}
        >
          <Field label="Trạng thái">
            <NativeSelect name="enabled" defaultValue={ai.enabled ? "1" : "0"}>
              <option value="0">Tắt</option>
              <option value="1">Bật: AI trả lời khách</option>
            </NativeSelect>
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
