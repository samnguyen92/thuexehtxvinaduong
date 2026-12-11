import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, inArray, isNotNull } from "drizzle-orm";
import { CheckCircle2, CircleAlert, Unplug } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { Field } from "@/components/form-field";
import { PageHeader } from "@/components/page-header";
import { ZaloLinkCard } from "@/components/zalo-link-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { formatDateTime, nowMs, timeAgo } from "@/lib/time";
import { DRY_RUN, getZalo, oaChatUrl, zaloReady } from "@/lib/zalo/client";
import { ensureLinkCode } from "@/lib/zalo/link";
import { ZALO_KIND_LABELS, ZALO_WINDOW_MS } from "@/lib/zalo/notify";
import { SettingsForm } from "../cai-dat/settings-form";
import { connectZalo, disconnectZalo, saveZaloApp, unlinkMyZalo } from "./actions";
import { SendTestButton } from "./zalo-controls";

export const metadata: Metadata = { title: "Zalo OA" };

const RECIPIENT_LABELS = { ORDER: "Khách", DRIVER: "Tài xế", ADMIN: "Admin" } as const;

export default async function ZaloPage({ searchParams }: PageProps<"/admin/zalo">) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const [z, company, me, linkCode, messages, drivers] = await Promise.all([
    getZalo(),
    getSetting("company"),
    db.query.users.findFirst({ where: eq(schema.users.id, admin.id), columns: { zaloUserId: true } }),
    ensureLinkCode("ADMIN", admin.id),
    db.query.zaloMessages.findMany({ orderBy: [desc(schema.zaloMessages.createdAt)], limit: 50 }),
    db.query.drivers.findMany({
      where: isNotNull(schema.drivers.zaloUserId),
      columns: { id: true, fullName: true, zaloUserId: true, status: true },
    }),
  ]);
  const contacts = drivers.length
    ? await db.query.zaloContacts.findMany({
        where: inArray(schema.zaloContacts.zaloUserId, drivers.map((d) => d.zaloUserId!)),
      })
    : [];
  const lastSeen = new Map(contacts.map((c) => [c.zaloUserId, c.lastInteractionAt]));
  const now = nowMs();
  const appUrl = process.env.APP_URL ?? "";
  const connected = Boolean(z.refreshToken);
  const oaUrl = oaChatUrl(z, company.zaloOaUrl);
  const orderIds = [...new Set(messages.map((m) => m.orderId).filter(Boolean))] as string[];
  const orderCodes = new Map(
    orderIds.length
      ? (
          await db.query.orders.findMany({
            where: inArray(schema.orders.id, orderIds),
            columns: { id: true, code: true },
          })
        ).map((o) => [o.id, o.code])
      : [],
  );

  return (
    <>
      <PageHeader
        title="Zalo OA"
        description="Tự nhắn cho khách và tài xế: đơn mới, có tài xế nhận, đã nhận tiền, nhắc tăng giá, nhắc chuyến."
      />
      {sp.ok && <p className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">{String(sp.ok)}</p>}
      {sp.error && <p className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{String(sp.error)}</p>}

      <div className="grid min-w-0 grid-cols-1 gap-6">
        <section className="rounded-xl border bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {zaloReady(z) ? <CheckCircle2 className="size-5 text-emerald-600" /> : <CircleAlert className="size-5 text-amber-600" />}
              <div>
                <p className="font-medium">
                  {connected ? `Đã kết nối ${z.oaName || "Zalo OA"}` : "Chưa kết nối Zalo OA"}
                  {DRY_RUN && <Badge variant="secondary" className="ml-2">Chạy thử: không gửi thật</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {z.lastWebhookAt ? `Nhận tin từ Zalo lần cuối ${timeAgo(new Date(z.lastWebhookAt), now)}` : "Chưa nhận tin nào từ Zalo"}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <form action={connectZalo}>
                <Button type="submit" disabled={!z.appId}>
                  {connected ? "Kết nối lại" : "Kết nối với Zalo"}
                </Button>
              </form>
              {connected && (
                <form action={disconnectZalo}>
                  <Button type="submit" variant="outline">
                    <Unplug /> Ngắt
                  </Button>
                </form>
              )}
            </div>
          </div>
          {z.lastError && (
            <p className="mt-3 rounded-lg bg-destructive/10 p-2 text-sm text-destructive">
              {z.lastError}
              {z.lastErrorAt ? ` (${timeAgo(new Date(z.lastErrorAt), now)})` : ""}
            </p>
          )}
        </section>

        <SettingsForm
          title="Ứng dụng Zalo"
          description="Tạo ứng dụng tại developers.zalo.me, liên kết với OA của app đặt xe rồi điền thông tin dưới đây."
          action={saveZaloApp}
        >
          <Field label="App ID">
            <Input name="appId" inputMode="numeric" defaultValue={z.appId} required />
          </Field>
          <Field label="Secret Key của ứng dụng" hint={z.appSecret ? "Đã lưu. Để trống nếu không đổi." : undefined}>
            <Input name="appSecret" type="password" autoComplete="off" placeholder={z.appSecret ? "••••••••" : ""} />
          </Field>
          <Field label="OA Secret Key (mục Webhook)" hint={z.oaSecretKey ? "Đã lưu. Để trống nếu không đổi." : "Dùng kiểm tra chữ ký webhook."}>
            <Input name="oaSecretKey" type="password" autoComplete="off" placeholder={z.oaSecretKey ? "••••••••" : ""} />
          </Field>
          <Field label="Mã xác thực tên miền" hint="Dán thẻ meta hoặc mã Zalo đưa khi xác thực tên miền.">
            <Input name="siteVerification" defaultValue={z.siteVerification} />
          </Field>
          <div className="grid gap-2 text-sm sm:col-span-2">
            <UrlRow label="Webhook URL" value={`${appUrl}/api/zalo/webhook`} />
            <UrlRow label="Callback URL (Đăng nhập / Official Account)" value={`${appUrl}/api/zalo/callback`} />
          </div>
        </SettingsForm>

        <section className="rounded-xl border bg-background">
          <div className="border-b p-4">
            <h2 className="font-medium">Zalo của bạn</h2>
            <p className="text-sm text-muted-foreground">Admin nhận báo đơn mới, đơn chờ lâu chưa có tài xế, đơn bị huỷ.</p>
          </div>
          <div className="p-4">
            {me?.zaloUserId ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-emerald-600">Đã liên kết</Badge>
                <SendTestButton />
                <form action={unlinkMyZalo}>
                  <Button type="submit" size="sm" variant="ghost">
                    Huỷ liên kết
                  </Button>
                </form>
              </div>
            ) : (
              <ZaloLinkCard code={linkCode} oaUrl={oaUrl} title="Liên kết Zalo để nhận báo đơn" />
            )}
          </div>
        </section>

        <section className="rounded-xl border bg-background">
          <div className="border-b p-4">
            <h2 className="font-medium">Tài xế đã liên kết ({drivers.length})</h2>
            <p className="text-sm text-muted-foreground">
              Zalo chỉ cho OA nhắn trong 7 ngày kể từ tin nhắn cuối của người nhận. Tài xế quá hạn cần nhắn DON vào OA.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 p-4">
            {drivers.length === 0 && <p className="text-sm text-muted-foreground">Tài xế liên kết ở trang /tai-xe sau khi đăng nhập.</p>}
            {drivers.map((d) => {
              const seen = lastSeen.get(d.zaloUserId!);
              const expired = !seen || now - seen.getTime() > ZALO_WINDOW_MS;
              return (
                <Badge key={d.id} variant={expired ? "destructive" : "secondary"} title={seen ? `Nhắn OA lần cuối ${formatDateTime(seen)}` : ""}>
                  {d.fullName}
                  {expired ? " · quá 7 ngày" : seen ? ` · ${timeAgo(seen, now)}` : ""}
                </Badge>
              );
            })}
          </div>
        </section>

        <section className="min-w-0 rounded-xl border bg-background">
          <div className="border-b p-4">
            <h2 className="font-medium">Tin đã gửi gần đây</h2>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lúc</TableHead>
                  <TableHead>Loại</TableHead>
                  <TableHead>Người nhận</TableHead>
                  <TableHead>Đơn</TableHead>
                  <TableHead>Kết quả</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {messages.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      Chưa gửi tin nào.
                    </TableCell>
                  </TableRow>
                )}
                {messages.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="whitespace-nowrap text-xs">{formatDateTime(m.createdAt)}</TableCell>
                    <TableCell title={m.text}>{ZALO_KIND_LABELS[m.kind] ?? m.kind}</TableCell>
                    <TableCell>{RECIPIENT_LABELS[m.recipientType]}</TableCell>
                    <TableCell>
                      {m.orderId && (
                        <Link href={`/admin/don-hang/${m.orderId}`} className="text-primary hover:underline">
                          {orderCodes.get(m.orderId) ?? "Xem"}
                        </Link>
                      )}
                    </TableCell>
                    <TableCell className="max-w-72 whitespace-normal">
                      {m.status === "sent" ? (
                        <Badge className="bg-emerald-600">Đã gửi</Badge>
                      ) : (
                        <span className="text-xs text-destructive">
                          {m.status === "skipped" ? "Bỏ qua" : "Lỗi"}: {m.error}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      </div>
    </>
  );
}

function UrlRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg bg-muted p-2">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate font-mono text-xs">{value}</p>
      </div>
      <CopyButton text={value} size="icon-sm" label={`Sao chép ${label}`} />
    </div>
  );
}
