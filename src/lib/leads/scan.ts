import "server-only";
import { and, asc, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fetchPublic } from "@/lib/ai/text";
import { getSetting } from "@/lib/settings";
import { LeadAiError, SKIP_DOMAINS, searchPlaces, todayVn, type Place } from "./ai";
import { cleanUrl, findEmails, findPhones } from "./parse";
import { addPlaces, ingestPosts, purgeLeads, type PlaceInput } from "./store";

const c = schema.leadCampaigns;
type Campaign = typeof c.$inferSelect;

/** Hai lần chạy cùng một chiến dịch phải cách nhau ít nhất chừng này. */
const MIN_GAP_MS = 3 * 60_000;

/** Lần chạy theo lịch gần nhất đã tới giờ (có thể là hôm qua nếu hôm nay chưa tới giờ). */
function lastSlot(runHour: number, now = Date.now()) {
  const today = Date.parse(`${todayVn()}T00:00:00+07:00`) + runHour * 3600_000;
  return new Date(today <= now ? today : today - 86400_000);
}

/** Giữ lượt chạy để hai nơi không quét cùng lúc. */
async function claim(id: string, before: Date) {
  const [row] = await db
    .update(c)
    .set({ lastRunAt: new Date() })
    .where(and(eq(c.id, id), or(isNull(c.lastRunAt), lt(c.lastRunAt, before))))
    .returning();
  return row ?? null;
}

const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Mở trang nguồn để kiểm tra: AI chỉ được dùng số điện thoại, email có thật trên trang. null: không có bằng chứng là trang này tồn tại. */
async function verify(p: Place, sources: { url: string; content: string }[]): Promise<PlaceInput | null> {
  const url = cleanUrl(p.url);
  if (!url || SKIP_DOMAINS.some((d) => host(url) === d || host(url).endsWith(`.${d}`))) return null;
  const seen = sources.filter((s) => cleanUrl(s.url) === url);
  const page = await fetchPublic(url, 8_000).then(
    (r) => (/text\/|html/.test(r.type) ? r.buf.toString("utf8") : ""),
    () => null,
  );
  if (page === null && !seen.length) return null;
  const text = [page?.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/href="(?:tel|mailto):([^"?]*)[^"]*"/gi, "> $1 <").replace(/<[^>]*>/g, " "), ...seen.map((s) => s.content)].join("\n");
  const phones = findPhones(text, true);
  const emails = findEmails(text);
  const phone = findPhones(p.phone, true)[0];
  const email = p.email.toLowerCase();
  return {
    name: p.name,
    phone: phone && phones.includes(phone) ? phone : phones.length === 1 ? phones[0] : null,
    email: email && emails.includes(email) ? email : emails.length === 1 ? emails[0] : null,
    sourceUrl: url,
    content: p.about,
    tier: p.tier,
    reason: p.reason,
  };
}

async function runCampaign(campaign: Campaign) {
  try {
    const known = await db.query.leads.findMany({ where: eq(schema.leads.kind, "BUSINESS"), orderBy: [desc(schema.leads.createdAt)], limit: 60, columns: { name: true } });
    const { places, sources, runId } = await searchPlaces(campaign, known.map((k) => k.name));
    const checked = (await Promise.all(places.filter((p) => p.tier !== "DROP").map((p) => verify(p, sources)))).filter((x) => x !== null);
    const added = await addPlaces(campaign, checked);
    await db.update(schema.leadRuns).set({ found: places.length, added }).where(eq(schema.leadRuns.id, runId));
    await db.update(c).set({ lastError: null }).where(eq(c.id, campaign.id));
    return { ok: true as const, found: places.length, added };
  } catch (e) {
    if (!(e instanceof LeadAiError)) console.error("[tìm khách] Quét web lỗi:", e);
    const error = e instanceof LeadAiError ? e.message : "Quét web gặp lỗi, hãy thử lại";
    await db.update(c).set({ lastError: error }).where(eq(c.id, campaign.id));
    return { ok: false as const, error };
  }
}

/** Nút "Quét ngay". */
export async function runCampaignNow(id: string) {
  const campaign = await claim(id, new Date(Date.now() - MIN_GAP_MS));
  return campaign ? runCampaign(campaign) : { ok: false as const, error: "Chiến dịch vừa chạy, chờ vài phút rồi quét lại" };
}

/** Khách chat ở website để lại số nhưng chưa đặt xe, đã ngừng nhắn 30 phút. */
async function collectChats() {
  const conv = schema.chatConversations;
  const rows = await db.query.chatConversations.findMany({
    where: and(
      lt(conv.lastMessageAt, new Date(Date.now() - 30 * 60_000)),
      gt(conv.lastMessageAt, new Date(Date.now() - 2 * 86400_000)),
      sql`${conv.orderIds} = '[]'::jsonb`,
      sql`not exists (select 1 from leads where leads.dedupe_key = 'c:' || ${conv.id})`,
      sql`exists (select 1 from chat_messages cm where cm.conversation_id = ${conv.id} and cm.role = 'user' and cm.content ~ '(0|84)([ .-]?[0-9]){9}')`,
    ),
    orderBy: [asc(conv.lastMessageAt)],
    limit: 10,
    with: { messages: { where: eq(schema.chatMessages.role, "user"), orderBy: [asc(schema.chatMessages.createdAt)], limit: 40, columns: { content: true } } },
  });
  if (!rows.length) return 0;
  const { results } = await ingestPosts(
    "CHAT",
    rows.map((r) => ({ content: r.messages.map((m) => m.content).join("\n"), conversationId: r.id })),
  );
  return results.filter((r) => r.result === "added").length;
}

/** Việc định kỳ: dọn khách quá hạn, chạy một chiến dịch tới giờ, đưa khách chat vào hộp thư. */
export async function runLeadJobs() {
  await purgeLeads();
  const [cfg, ai] = await Promise.all([getSetting("leads"), getSetting("ai")]);
  if (!cfg.autoScan || !ai.apiKey) return;
  await collectChats();
  // Mỗi lượt chỉ quét một chiến dịch để không vượt thời gian chạy của máy chủ.
  const campaigns = await db.query.leadCampaigns.findMany({ where: eq(c.enabled, true), orderBy: [sql`${c.lastRunAt} asc nulls first`] });
  for (const x of campaigns) {
    const claimed = await claim(x.id, lastSlot(x.runHour));
    if (claimed) return void (await runCampaign(claimed));
  }
}
