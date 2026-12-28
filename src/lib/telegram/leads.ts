import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { LeadStatus } from "@/db/schema";
import { setLeadStatus, takeLead } from "@/lib/leads/store";
import { displayName, type TelegramUpdate } from "./client";

const RESULTS = {
  leadWon: { status: "WON", text: "Đã ghi: chốt được khách. Tạo đơn trên trang đặt xe nếu khách chưa tự đặt." },
  leadLost: { status: "LOST", text: "Đã ghi: không chốt" },
  leadRefused: { status: "REFUSED", text: "Đã ghi. Khách này sẽ không được báo lại nữa." },
  leadRelease: { status: "NEW", text: "Đã nhường, người khác có thể nhận" },
} as const satisfies Record<string, { status: LeadStatus; text: string }>;

type LeadAction = "leadTake" | "leadSkip" | keyof typeof RESULTS;
export const isLeadAction = (a: string): a is LeadAction => a === "leadTake" || a === "leadSkip" || a in RESULTS;

/** Nút dưới tin khách tiềm năng. Ai trong nhóm cũng nhận được; ghi kết quả thì phải là người đang liên hệ hoặc quản trị viên. */
export async function handleLeadButton(
  q: NonNullable<TelegramUpdate["callback_query"]>,
  action: LeadAction,
  id: string,
  admin: { id: string; name: string } | null,
  answer: (text: string, alert?: boolean) => Promise<unknown>,
) {
  // Chỉ nhận lượt bấm từ đúng tin bot đã gửi vào nhóm đang liên kết.
  const m = schema.telegramMessages;
  const sent = await db.query.telegramMessages.findFirst({
    where: and(eq(m.refType, "lead"), eq(m.refId, id), eq(m.chatId, String(q.message!.chat.id)), eq(m.messageId, q.message!.message_id)),
    columns: { id: true },
  });
  if (!sent) return answer("Khách này không còn trong hộp thư.", true);
  const telegramId = String(q.from.id);
  const by = { id: admin?.id ?? null, name: admin?.name ?? (displayName(q.from) || "Thành viên nhóm"), telegramId };

  if (action === "leadTake") {
    if (await takeLead(id, by)) return answer("Khách này là của bạn. Liên hệ xong nhớ bấm kết quả.");
    const lead = await db.query.leads.findFirst({ where: eq(schema.leads.id, id), columns: { assigneeName: true } });
    return answer(lead?.assigneeName ? `${lead.assigneeName} đã nhận khách này trước.` : "Khách này đã được xử lý.", true);
  }
  if (action === "leadSkip") return answer((await setLeadStatus(id, "LOST", by, ["NEW"])) ? "Đã bỏ qua khách này" : "Khách này đã có người nhận.");

  const lead = await db.query.leads.findFirst({ where: eq(schema.leads.id, id), columns: { assigneeTelegramId: true, assigneeName: true } });
  if (!admin && lead?.assigneeTelegramId !== telegramId) return answer(`Chỉ ${lead?.assigneeName ?? "người đang liên hệ"} hoặc quản trị viên ghi được kết quả.`, true);
  const { status, text } = RESULTS[action];
  return answer((await setLeadStatus(id, status, by, ["CONTACTING"])) ? text : "Khách này đã được xử lý.", true);
}
