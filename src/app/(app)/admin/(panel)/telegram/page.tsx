import type { Metadata } from "next";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { CheckCircle2, CircleAlert, ExternalLink, Plus, Send, Trash2, Unplug } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { CopyButton } from "@/components/copy-button";
import { Field } from "@/components/form-field";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getTelegram } from "@/lib/telegram/client";
import { TELEGRAM_EVENTS, TELEGRAM_EVENT_LABELS } from "@/lib/telegram/groups";
import { ADMIN_START, activeTelegramCode, driverBotUrl } from "@/lib/telegram/link";
import { formatTime, nowMs, timeAgo } from "@/lib/time";
import { SettingsForm } from "../cai-dat/settings-form";
import { ActionButton } from "./action-button";
import { disconnectTelegram, newDriverGroupCode, newGroupCode, newLeadGroupCode, newMyLink, removeGroup, saveGroup, saveTelegramBot, testGroup, unlinkMyTelegram } from "./actions";

export const metadata: Metadata = { title: "Telegram" };

export default async function TelegramPage() {
  const admin = await requireAdmin();
  const [tg, allGroups, groupCode, driverCode, leadCode, myCode, me, linkedDrivers] = await Promise.all([
    getTelegram(),
    db.query.telegramGroups.findMany({ orderBy: [asc(schema.telegramGroups.createdAt)] }),
    activeTelegramCode("GROUP"),
    activeTelegramCode("DRIVER_GROUP"),
    activeTelegramCode("LEAD_GROUP"),
    activeTelegramCode("ADMIN", admin.id),
    db.query.users.findFirst({ where: eq(schema.users.id, admin.id), columns: { telegramUserId: true, telegramName: true } }),
    db.$count(schema.drivers, and(eq(schema.drivers.status, "ACTIVE"), isNotNull(schema.drivers.telegramUserId))),
  ]);
  const groups = allGroups.filter((g) => g.kind === "STAFF");
  const driverGroups = allGroups.filter((g) => g.kind === "DRIVER");
  const leadGroups = allGroups.filter((g) => g.kind === "LEAD");
  const now = nowMs();
  const connected = Boolean(tg.botToken);
  const waitingMe = !me?.telegramUserId && myCode;

  return (
    <>
      <PageHeader title="Telegram" description="Bot báo việc vào nhóm điều hành, duyệt tài xế, tiếp nhận khách, và đăng đơn mới vào nhóm tài xế." />
      {connected && (groupCode || driverCode || leadCode || waitingMe) && <AutoRefresh seconds={5} />}

      <div className="grid min-w-0 grid-cols-1 gap-6">
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background p-4">
          <div className="flex items-center gap-2">
            {connected ? <CheckCircle2 className="size-5 text-emerald-600" /> : <CircleAlert className="size-5 text-amber-600" />}
            <div>
              <p className="font-medium">{connected ? `Đã kết nối ${tg.botName} (@${tg.botUsername})` : "Chưa kết nối bot"}</p>
              <p className="text-xs text-muted-foreground">
                {tg.lastWebhookAt ? `Nhận tin từ Telegram lần cuối ${timeAgo(new Date(tg.lastWebhookAt), now)}` : "Chưa nhận tin nào từ Telegram"}
              </p>
            </div>
          </div>
          {connected && (
            <ActionButton action={disconnectTelegram} variant="outline" confirmText="Ngắt bot? Các nhóm sẽ không nhận báo cho tới khi kết nối lại.">
              <Unplug /> Ngắt
            </ActionButton>
          )}
        </section>

        <SettingsForm
          title="Bot Telegram"
          description="Trong Telegram, mở @BotFather, gửi /newbot và làm theo hướng dẫn, rồi dán token vào đây. Dùng bot riêng cho trang đặt xe, không dùng chung bot của trang khác."
          action={saveTelegramBot}
          submitLabel={connected ? "Lưu và kết nối lại" : "Kết nối bot"}
        >
          <Field label="Token của bot" wide hint={connected ? "Đã lưu. Để trống nếu không đổi bot." : "Token là khoá bí mật, không gửi cho người khác."}>
            <Input key={tg.botUsername} name="botToken" type="password" autoComplete="off" placeholder={connected ? "••••••••" : "123456789:AA..."} />
          </Field>
        </SettingsForm>

        {connected && (
          <section className="rounded-xl border bg-background">
            <div className="border-b p-4">
              <h2 className="font-medium">Telegram của bạn</h2>
              <p className="text-sm text-muted-foreground">Liên kết một lần để bấm được nút Duyệt, Từ chối, Tiếp nhận trong nhóm.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 p-4 text-sm">
              {me?.telegramUserId ? (
                <>
                  <Badge className="bg-emerald-600">Đã liên kết{me.telegramName ? `: ${me.telegramName}` : ""}</Badge>
                  <ActionButton action={unlinkMyTelegram} size="sm" variant="ghost" confirmText="Huỷ liên kết Telegram của bạn?">
                    Huỷ liên kết
                  </ActionButton>
                </>
              ) : myCode ? (
                <>
                  <a href={`https://t.me/${tg.botUsername}?start=${ADMIN_START}${myCode.code}`} target="_blank" rel="noreferrer" className={buttonVariants()}>
                    <ExternalLink /> Mở Telegram và bấm Start
                  </a>
                  <span className="text-muted-foreground">Dùng được đến {formatTime(myCode.expiresAt)}. Trang tự cập nhật khi xong.</span>
                </>
              ) : (
                <ActionButton action={newMyLink}>Liên kết Telegram</ActionButton>
              )}
            </div>
          </section>
        )}

        {connected && (
          <section className="rounded-xl border bg-background">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
              <div>
                <h2 className="font-medium">Nhóm điều hành ({groups.length})</h2>
                <p className="text-sm text-muted-foreground">Chỉ thêm nhân viên HTX: tin báo có tên, số điện thoại tài xế và nội dung khách chat.</p>
              </div>
              <ActionButton action={newGroupCode} variant="outline">
                <Plus /> Liên kết nhóm mới
              </ActionButton>
            </div>
            {groupCode ? (
              <LinkSteps botUsername={tg.botUsername} code={groupCode} />
            ) : (
              groups.length === 0 && <p className="p-4 text-sm text-muted-foreground">Chưa có nhóm nào. Bấm Liên kết nhóm mới để lấy mã.</p>
            )}
          </section>
        )}

        {connected && groups.map((g) => <GroupForm key={g.id} group={g} now={now} />)}

        {connected && (
          <section className="rounded-xl border bg-background">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
              <div>
                <h2 className="font-medium">Nhóm tài xế ({driverGroups.length})</h2>
                <p className="text-sm text-muted-foreground">
                  Đơn mới tự đăng vào nhóm kèm nút Nhận đơn. Chỉ có tuyến, giờ, hạng xe và tiền; không có địa chỉ hay thông tin khách.
                </p>
              </div>
              <ActionButton action={newDriverGroupCode} variant="outline">
                <Plus /> Liên kết nhóm tài xế
              </ActionButton>
            </div>
            {driverCode && <LinkSteps botUsername={tg.botUsername} code={driverCode} />}
            <div className="grid gap-2 p-4 text-sm">
              <p>
                <b>{linkedDrivers}</b> tài xế đã liên kết Telegram. Gửi đường dẫn này cho tài xế, họ bấm Start rồi chia sẻ số điện thoại là xong:
              </p>
              <span className="flex w-fit max-w-full items-center gap-2 rounded-lg bg-muted p-2">
                <code className="min-w-0 break-all">{driverBotUrl(tg.botUsername)}</code>
                <CopyButton text={driverBotUrl(tg.botUsername)} size="icon-sm" label="Sao chép đường dẫn cho tài xế" />
              </span>
            </div>
          </section>
        )}
        {connected && driverGroups.map((g) => <GroupForm key={g.id} group={g} now={now} />)}

        {connected && (
          <section className="rounded-xl border bg-background">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
              <div>
                <h2 className="font-medium">Nhóm liên hệ khách ({leadGroups.length})</h2>
                <p className="text-sm text-muted-foreground">
                  Nhận khách ở mục Tìm khách kèm nút Tôi liên hệ. Tin có số điện thoại khách nên chỉ thêm người được giao liên hệ.
                </p>
              </div>
              <ActionButton action={newLeadGroupCode} variant="outline">
                <Plus /> Liên kết nhóm liên hệ khách
              </ActionButton>
            </div>
            {leadCode ? (
              <LinkSteps botUsername={tg.botUsername} code={leadCode} />
            ) : (
              leadGroups.length === 0 && <p className="p-4 text-sm text-muted-foreground">Chưa có nhóm nào. Khách tìm được chỉ hiện trong trang quản trị.</p>
            )}
          </section>
        )}
        {connected && leadGroups.map((g) => <GroupForm key={g.id} group={g} now={now} />)}
      </div>
    </>
  );
}

function LinkSteps({ botUsername, code }: { botUsername: string; code: { code: string; expiresAt: Date } }) {
  const command = `/lienket@${botUsername} ${code.code}`;
  return (
    <ol className="list-decimal space-y-2 p-4 pl-9 text-sm">
      <li>
        Trong Telegram, thêm <b>@{botUsername}</b> vào nhóm.
      </li>
      <li>
        Gửi dòng này vào nhóm (dùng được đến {formatTime(code.expiresAt)}, một lần):
        <span className="mt-1.5 flex w-fit max-w-full items-center gap-2 rounded-lg bg-muted p-2">
          <code className="min-w-0 break-all">{command}</code>
          <CopyButton text={command} size="icon-sm" label="Sao chép lệnh" />
        </span>
      </li>
      <li>Bot trả lời &quot;Đã liên kết nhóm&quot; là xong. Trang tự cập nhật.</li>
    </ol>
  );
}

const KIND = {
  STAFF: { name: "Nhóm điều hành", toggle: "Bật báo vào nhóm này" },
  DRIVER: { name: "Nhóm tài xế", toggle: "Đăng đơn mới vào nhóm này" },
  LEAD: { name: "Nhóm liên hệ khách", toggle: "Báo khách mới vào nhóm này" },
};

function GroupForm({ group: g, now }: { group: typeof schema.telegramGroups.$inferSelect; now: number }) {
  return (
    <div className="grid gap-2">
      <SettingsForm
        title={g.title}
        description={`${KIND[g.kind].name} · ${g.lastSentAt ? `Báo lần cuối ${timeAgo(g.lastSentAt, now)}` : "Chưa báo tin nào"}`}
        action={saveGroup.bind(null, g.id)}
      >
        {g.lastError && <p className="rounded-lg bg-destructive/10 p-2 text-sm text-destructive sm:col-span-2">{g.lastError}</p>}
        <Check name="enabled" defaultChecked={g.enabled} label={KIND[g.kind].toggle} strong />
        {g.kind === "STAFF" &&
          TELEGRAM_EVENTS.map((e) => <Check key={e} name={e} defaultChecked={g.events.includes(e)} label={TELEGRAM_EVENT_LABELS[e]} />)}
      </SettingsForm>
      <div className="flex justify-end gap-2">
        <ActionButton action={testGroup.bind(null, g.id)} size="sm" variant="outline">
          <Send /> Gửi tin thử
        </ActionButton>
        <ActionButton action={removeGroup.bind(null, g.id)} size="sm" variant="ghost" confirmText={`Gỡ nhóm "${g.title}"?`}>
          <Trash2 /> Gỡ nhóm
        </ActionButton>
      </div>
    </div>
  );
}

function Check({ name, label, defaultChecked, strong }: { name: string; label: string; defaultChecked: boolean; strong?: boolean }) {
  return (
    <label className={strong ? "flex items-center gap-2 text-sm font-medium sm:col-span-2" : "flex items-center gap-2 text-sm"}>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-primary" />
      {label}
    </label>
  );
}
