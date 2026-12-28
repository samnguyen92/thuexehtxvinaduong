import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ArrowLeft, ExternalLink, Phone, Trash2 } from "lucide-react";
import { Field } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { db, schema } from "@/db";
import type { LeadStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { VEHICLE_LABELS, VEHICLE_TYPES } from "@/lib/labels";
import { LEAD_SOURCE_LABELS, LEAD_STATUS_LABELS, LEAD_TIER_LABELS } from "@/lib/leads/labels";
import { draftReply, formatQuote, leadQuote, tripLine } from "@/lib/leads/quote";
import { formatPhone, telHref } from "@/lib/phone";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { formatDateTime } from "@/lib/time";
import { SettingsForm } from "../../cai-dat/settings-form";
import { ActionButton } from "../../telegram/action-button";
import { changeStatus, removeLead, saveLead } from "../actions";
import { TIER_STYLE } from "../tier";
import { AssignSelect, ReplyDraft } from "./lead-controls";

export const metadata: Metadata = { title: "Khách tiềm năng" };

/** Việc làm được ở mỗi trạng thái. */
const NEXT: Record<LeadStatus, { to: LeadStatus; label: string; primary?: boolean; confirm?: string }[]> = {
  NEW: [
    { to: "CONTACTING", label: "Tôi liên hệ", primary: true },
    { to: "LOST", label: "Bỏ qua" },
  ],
  CONTACTING: [
    { to: "WON", label: "Đã chốt", primary: true },
    { to: "LOST", label: "Không chốt" },
    { to: "REFUSED", label: "Khách từ chối", confirm: "Khách không muốn được liên hệ? Các lần sau gặp lại số này sẽ tự bỏ qua." },
  ],
  WON: [{ to: "CONTACTING", label: "Mở lại" }],
  LOST: [
    { to: "NEW", label: "Mở lại" },
    { to: "REFUSED", label: "Khách từ chối", confirm: "Khách không muốn được liên hệ? Các lần sau gặp lại số này sẽ tự bỏ qua." },
  ],
  REFUSED: [{ to: "NEW", label: "Bấm nhầm, mở lại", confirm: "Bỏ khách này khỏi danh sách từ chối?" }],
};

export default async function LeadPage({ params }: PageProps<"/admin/khach/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [lead, booking, company, users] = await Promise.all([
    db.query.leads.findFirst({ where: eq(schema.leads.id, id), with: { campaign: { columns: { name: true } } } }),
    getBookingData(),
    getSetting("company"),
    db.query.users.findMany({ where: eq(schema.users.active, true), columns: { id: true, name: true }, orderBy: [asc(schema.users.name)] }),
  ]);
  if (!lead) notFound();
  const trip = lead.kind === "TRIP";
  const quote = formatQuote(leadQuote(lead, booking).prices);
  const refused = lead.status === "REFUSED";
  const zones = booking.zones.map((z) => (
    <option key={z.code} value={z.code}>
      {z.name}
    </option>
  ));
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/khach" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Hộp thư khách
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 font-heading text-xl font-semibold break-words">{lead.name || "Khách chưa rõ tên"}</h1>
        <Badge className={TIER_STYLE[lead.tier]}>{LEAD_TIER_LABELS[lead.tier]}</Badge>
        <Badge variant="secondary">{LEAD_STATUS_LABELS[lead.status]}</Badge>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {NEXT[lead.status].map((n) => (
            <ActionButton key={n.to} action={changeStatus.bind(null, id, n.to)} variant={n.primary ? "default" : "outline"} confirmText={n.confirm}>
              {n.label}
            </ActionButton>
          ))}
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4">
        <section className="grid gap-3 rounded-xl border bg-background p-4 text-sm">
          <div className="flex flex-wrap gap-2">
            {lead.phone && !refused && (
              <a href={telHref(lead.phone)} className={buttonVariants({ size: "sm" })}>
                <Phone /> {formatPhone(lead.phone)}
              </a>
            )}
            {lead.sourceUrl && (
              <a href={lead.sourceUrl} target="_blank" rel="noreferrer nofollow" className={buttonVariants({ size: "sm", variant: "outline" })}>
                <ExternalLink /> Mở trang nguồn
              </a>
            )}
          </div>
          {!lead.phone && !lead.email && <p className="text-amber-700">Chưa có số điện thoại. Mở trang nguồn để liên hệ.</p>}
          {trip && tripLine(lead, booking.zones) && <p className="font-medium">{tripLine(lead, booking.zones)}</p>}
          {trip && <p className={quote ? "text-emerald-700" : "text-muted-foreground"}>{quote ? `Giá HTX một chiều: ${quote}` : "Chưa tính được giá: thiếu nơi đi, nơi đến hoặc tuyến chưa có trong bảng giá."}</p>}
          <p className="rounded-lg bg-muted p-3 break-words whitespace-pre-wrap">{lead.content || "Không có nội dung"}</p>
          {lead.reason && <p>AI xếp loại: {lead.reason}</p>}
          <p className="text-xs text-muted-foreground">
            {[LEAD_SOURCE_LABELS[lead.source], lead.campaign?.name, lead.sourceName, lead.email, `thêm lúc ${formatDateTime(lead.createdAt)}`].filter(Boolean).join(" · ")}
            {lead.conversationId && (
              <>
                {" · "}
                <Link href={`/admin/chat/${lead.conversationId}`} className="underline">
                  xem hội thoại
                </Link>
              </>
            )}
          </p>
        </section>

        {refused ? (
          <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">Khách không muốn được liên hệ. Đừng gọi hay nhắn lại.</p>
        ) : (
          <ReplyDraft text={draftReply(lead, booking, company)} />
        )}

        <AssignSelect key={`${lead.assigneeId}-${lead.assigneeName}`} id={id} users={users} assigneeId={lead.assigneeId} assigneeName={lead.assigneeName} />

        <SettingsForm key={lead.updatedAt.getTime()} title="Thông tin khách" description="Sửa chỗ AI hiểu sai, giá và câu trả lời sẽ tính lại." action={saveLead.bind(null, id)}>
          <Field label="Tên">
            <Input name="name" defaultValue={lead.name} maxLength={120} />
          </Field>
          <Field label="Số điện thoại">
            <Input name="phone" defaultValue={lead.phone ?? ""} inputMode="tel" />
          </Field>
          {trip && (
            <>
              <Field label="Nơi đi">
                <NativeSelect name="fromZone" defaultValue={lead.fromZone ?? ""}>
                  <option value="">{lead.fromText || "Chưa rõ"}</option>
                  {zones}
                </NativeSelect>
              </Field>
              <Field label="Nơi đến">
                <NativeSelect name="toZone" defaultValue={lead.toZone ?? ""}>
                  <option value="">{lead.toText || "Chưa rõ"}</option>
                  {zones}
                </NativeSelect>
              </Field>
              <Field label="Ngày đi">
                <Input name="travelDate" type="date" defaultValue={lead.travelDate ?? ""} />
              </Field>
              <Field label="Số người">
                <Input name="passengers" type="number" min={1} max={100} defaultValue={lead.passengers ?? ""} />
              </Field>
              <Field label="Hạng xe">
                <NativeSelect name="vehicleType" defaultValue={lead.vehicleType ?? ""}>
                  <option value="">Chưa rõ</option>
                  {VEHICLE_TYPES.map((v) => (
                    <option key={v} value={v}>
                      {VEHICLE_LABELS[v]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </>
          )}
          <Field label="Xếp loại">
            <NativeSelect name="tier" defaultValue={lead.tier}>
              {Object.entries(LEAD_TIER_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Ghi chú" wide>
            <Textarea name="note" rows={3} maxLength={2000} defaultValue={lead.note} />
          </Field>
        </SettingsForm>

        <div className="flex justify-end">
          <ActionButton action={removeLead.bind(null, id)} variant="ghost" size="sm" confirmText="Xoá hẳn khách này? Không lấy lại được.">
            <Trash2 /> Xoá khách
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
