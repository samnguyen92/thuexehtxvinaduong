import "server-only";
import type { schema } from "@/db";
import { formatPhone } from "@/lib/phone";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { leadButtons } from "@/lib/telegram/buttons";
import { escapeHtml } from "@/lib/telegram/client";
import { closeGroupMessages, postToLeadGroups } from "@/lib/telegram/groups";
import { formatTime } from "@/lib/time";
import { LEAD_SOURCE_LABELS } from "./labels";
import { draftReply, formatQuote, leadQuote, tripLine } from "./quote";

type Lead = typeof schema.leads.$inferSelect;

/** Từ bấy nhiêu khách trở xuống thì gửi từng khách; nhiều hơn thì chỉ gửi riêng khách Nóng. */
const SMALL = 3;
/** Telegram chỉ cho khoảng 20 tin mỗi phút trong một nhóm. */
const MAX_SINGLE = 10;

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);
const leadPath = (id: string) => `/admin/khach/${id}`;

/** Báo khách mới vào nhóm liên hệ khách. Không ném lỗi. */
export async function announceLeads(added: Lead[]) {
  try {
    const good = added.filter((x) => x.tier !== "DROP" && x.status === "NEW").sort((a, b) => Number(b.tier === "HOT") - Number(a.tier === "HOT"));
    if (!good.length) return;
    const single = (good.length <= SMALL ? good : good.filter((x) => x.tier === "HOT")).slice(0, MAX_SINGLE);
    const [booking, company] = await Promise.all([getBookingData(), getSetting("company")]);
    for (const lead of single) {
      const quote = formatQuote(leadQuote(lead, booking).prices);
      const lines = [
        `<b>${lead.tier === "HOT" ? "🔥 Khách Nóng" : "🌤 Khách Ấm"}${lead.name ? `: ${escapeHtml(lead.name)}` : ""}</b>`,
        lead.kind === "TRIP" && tripLine(lead, booking.zones) && `🚗 ${escapeHtml(tripLine(lead, booking.zones))}`,
        quote && `💰 ${escapeHtml(quote)}`,
        lead.phone && `📞 ${escapeHtml(lead.phone.startsWith("0") ? formatPhone(lead.phone) : lead.phone)}`,
        lead.email && `✉️ ${escapeHtml(lead.email)}`,
        lead.content && `\n<i>${escapeHtml(cut(lead.content, 500))}</i>`,
        lead.reason && `\nLý do: ${escapeHtml(lead.reason)}`,
        `Nguồn: ${escapeHtml([LEAD_SOURCE_LABELS[lead.source], lead.sourceName].filter(Boolean).join(" · "))}`,
        lead.sourceUrl && escapeHtml(cut(lead.sourceUrl, 300)),
        `\nCâu trả lời soạn sẵn, chạm để chép:\n<code>${escapeHtml(draftReply(lead, booking, company))}</code>`,
      ];
      await postToLeadGroups(lines.filter(Boolean).join("\n"), leadPath(lead.id), { id: lead.id, rows: leadButtons(lead.id, "NEW") });
    }
    const rest = good.length - single.length;
    if (rest > 0) await postToLeadGroups(`📥 Có thêm <b>${rest}</b> khách mới trong hộp thư khách.`, "/admin/khach");
  } catch (e) {
    console.error("[tìm khách] Lỗi báo Telegram:", e);
  }
}

/** Sửa các tin đã gửi theo trạng thái mới của khách. Không ném lỗi. */
export async function refreshLeadMessages(lead: Lead) {
  const who = lead.assigneeName ?? "Nhân viên";
  const line = {
    NEW: "↩️ Chưa có người liên hệ",
    CONTACTING: `✋ ${who} đang liên hệ`,
    WON: `✅ ${who} đã chốt khách này`,
    LOST: `☑️ Đã bỏ qua (${who})`,
    REFUSED: "🚫 Khách không muốn được liên hệ, đừng nhắn lại",
  }[lead.status];
  await closeGroupMessages("lead", [lead.id], `${lead.status}:${lead.assigneeName ?? ""}`, `${line} · ${formatTime(new Date())}`, leadButtons(lead.id, lead.status));
}
