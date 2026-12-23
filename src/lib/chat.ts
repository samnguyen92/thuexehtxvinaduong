import "server-only";
import { createHash } from "node:crypto";
import { after } from "next/server";
import { and, count, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { recordAiError, runWebAgent } from "@/lib/ai/booking-agent";
import { getSetting } from "@/lib/settings";
import { closeGroupMessages } from "@/lib/telegram/groups";
import { formatTime } from "@/lib/time";
import { notifyChat } from "@/lib/zalo/notify";

type Lang = "vi" | "en";

/** Giới hạn tin khách gửi: mỗi hội thoại trong 5 phút, và mỗi IP trong 1 giờ. */
const MAX_PER_CONVERSATION = 20;
const MAX_PER_IP = 80;
/** Dài hơn maxDuration của /api/chat, để hội thoại không bị khoá mãi nếu máy chủ dừng giữa chừng. */
const BUSY_MS = 130_000;

const TEXT = {
  vi: {
    handoff: "Mình đã báo nhân viên HTX, bạn chờ trong giây lát nhé. Trong lúc chờ, bạn cần hỏi giá hay đặt xe mình vẫn hỗ trợ được.",
    waiting: "Nhân viên HTX đã nhận được yêu cầu và sẽ trả lời bạn tại đây. Trong lúc chờ, bạn cần hỏi giá hay đặt xe mình vẫn hỗ trợ được.",
    busy: "Xin lỗi, hệ thống trả lời tự động đang bận. Mình đã báo nhân viên HTX, bạn chờ trong giây lát hoặc đặt xe bằng biểu mẫu trên trang chủ.",
    hotline: (h: string) => `Cần gấp, bạn gọi hotline ${h}.`,
  },
  en: {
    handoff: "I've let our staff know and someone will reply here shortly. Meanwhile I can still help with prices or booking.",
    waiting: "Our staff have your request and will reply here. Meanwhile I can still help with prices or booking.",
    busy: "Sorry, automatic replies are busy right now. I've let our staff know; please wait a moment or book with the form on the home page.",
    hotline: (h: string) => `For anything urgent, call ${h}.`,
  },
};

/** Khách chủ động đòi gặp người thật: chuyển ngay, không cần hỏi model. */
const ASK_HUMAN =
  /(gặp|nói chuyện|kết nối|chuyển|cho (em|tôi|mình|anh|chị) xin)\s.{0,20}(nhân viên|người thật|tư vấn viên|admin|quản lý|người phụ trách)|nhân viên ơi|có ai (ở )?đó không|không muốn (nói chuyện|chat) với (bot|máy)/i;
const ASK_HUMAN_EN =
  /\b(talk|speak|chat|connect|transfer)\b.{0,20}\b(human|real person|agent|staff|representative|operator|manager)\b|\b(real|actual|live) (person|human|agent)\b/i;
export const asksForHuman = (text: string) => ASK_HUMAN.test(text.normalize("NFC")) || ASK_HUMAN_EN.test(text);

const VISITOR = /^[A-Za-z0-9_-]{20,64}$/;

/** Mã khách trong trình duyệt → băm để tra CSDL; null nếu sai dạng. */
export function visitorHash(visitor: string | null) {
  return visitor && VISITOR.test(visitor) ? createHash("sha256").update(`chat:${visitor}`).digest("base64url") : null;
}

export async function webChatOn() {
  const ai = await getSetting("ai");
  return Boolean(ai.webEnabled && ai.apiKey);
}

const c = schema.chatConversations;
const m = schema.chatMessages;

/** Tin nhắn khách được xem (không có ghi chú nội bộ). */
export async function visitorMessages(hash: string) {
  const conv = await db.query.chatConversations.findFirst({ where: eq(c.visitorHash, hash), columns: { id: true, status: true } });
  if (!conv) return { status: "bot" as const, messages: [] };
  const rows = await db.query.chatMessages.findMany({
    where: and(eq(m.conversationId, conv.id), ne(m.role, "system")),
    orderBy: [desc(m.createdAt)],
    limit: 100,
    columns: { id: true, role: true, content: true },
  });
  return { status: conv.status, messages: rows.reverse() };
}

const addMessage = (conversationId: string, role: "bot" | "system", content: string) =>
  db.insert(m).values({ conversationId, role, content });

/** Báo nhân viên. Đang chờ hoặc đã có người nhận thì không báo lại. */
async function handOff(conversationId: string, reason: string) {
  const [row] = await db
    .update(c)
    .set({ status: "waiting", handoffReason: reason })
    .where(and(eq(c.id, conversationId), eq(c.status, "bot")))
    .returning({ id: c.id });
  if (!row) return;
  await addMessage(conversationId, "system", `Chuyển nhân viên: ${reason}`);
  const last = await db.query.chatMessages.findFirst({
    where: and(eq(m.conversationId, conversationId), eq(m.role, "user")),
    orderBy: [desc(m.createdAt)],
    columns: { content: true },
  });
  notifyChat(conversationId, `Khách chat trên website cần nhân viên: ${reason}${last ? `\nKhách nhắn: ${last.content.slice(0, 200)}` : ""}`, true);
}

export type SendResult = { ok: true } | { ok: false; reason: "disabled" | "rate" | "busy" };

/** Nhận một tin của khách ở khung chat website, lưu lại và để AI trả lời (trừ khi nhân viên đã tiếp nhận). */
export async function handleVisitorMessage(input: { hash: string; text: string; lang: Lang; ipHash: string | null }): Promise<SendResult> {
  const { hash, text, lang, ipHash } = input;
  const ai = await getSetting("ai");
  if (!ai.webEnabled || !ai.apiKey) return { ok: false, reason: "disabled" };

  const hourAgo = new Date(Date.now() - 3600_000);
  const [[byIp], [byVisitor], [today]] = await Promise.all([
    ipHash
      ? db.select({ n: count() }).from(m).innerJoin(c, eq(c.id, m.conversationId)).where(and(eq(c.ipHash, ipHash), eq(m.role, "user"), gte(m.createdAt, hourAgo)))
      : [{ n: 0 }],
    db
      .select({ n: count() })
      .from(m)
      .innerJoin(c, eq(c.id, m.conversationId))
      .where(and(eq(c.visitorHash, hash), eq(m.role, "user"), gte(m.createdAt, new Date(Date.now() - 5 * 60_000)))),
    db.select({ n: count() }).from(m).where(and(eq(m.role, "user"), gte(m.createdAt, new Date(Date.now() - 86400_000)))),
  ]);
  if (byIp.n >= MAX_PER_IP || byVisitor.n >= MAX_PER_CONVERSATION) return { ok: false, reason: "rate" };

  await db.insert(c).values({ visitorHash: hash, locale: lang, ipHash }).onConflictDoNothing();
  // Giữ lượt: cùng hội thoại chỉ một tin được xử lý một lúc.
  const now = new Date();
  const [conv] = await db
    .update(c)
    .set({
      busyUntil: new Date(now.getTime() + BUSY_MS),
      locale: lang,
      ipHash,
      lastMessageAt: now,
      unreadCount: sql`${c.unreadCount} + 1`,
      // Hội thoại đã đóng mà khách nhắn lại: AI tiếp tục trả lời.
      status: sql`case when ${c.status} = 'closed' then 'bot' else ${c.status} end`,
    })
    .where(and(eq(c.visitorHash, hash), or(isNull(c.busyUntil), lt(c.busyUntil, now))))
    .returning();
  if (!conv) return { ok: false, reason: "busy" };

  try {
    await db.insert(m).values({ conversationId: conv.id, role: "user", content: text });
    if (conv.status === "human") {
      // Chỉ báo ở tin chưa đọc đầu tiên, không báo từng tin.
      if (conv.unreadCount === 1) notifyChat(conv.id, `Khách chat website nhắn: ${text.slice(0, 200)}`, false);
      return { ok: true };
    }
    await answer(conv, text, lang, ipHash, today.n >= ai.webDailyLimit);
    return { ok: true };
  } finally {
    await db.update(c).set({ busyUntil: null }).where(eq(c.id, conv.id));
  }
}

async function answer(conv: typeof c.$inferSelect, text: string, lang: Lang, ipHash: string | null, overLimit: boolean) {
  const t = TEXT[lang];
  const { hotline } = await getSetting("company");
  const withHotline = (s: string) => (hotline ? `${s}\n${t.hotline(hotline)}` : s);

  if (asksForHuman(text)) {
    await addMessage(conv.id, "bot", withHotline(conv.status === "waiting" ? t.waiting : t.handoff));
    await handOff(conv.id, "Khách muốn gặp nhân viên");
    return;
  }
  if (overLimit) {
    await addMessage(conv.id, "bot", withHotline(t.busy));
    await handOff(conv.id, "Đã hết hạn mức tin AI trong 24 giờ (sửa ở trang AI đặt xe)");
    return;
  }

  // Tin AI chưa thấy: tin vừa gửi, cùng những gì khách và nhân viên đã nói lúc nhân viên tiếp nhận.
  const unseen = (
    await db.query.chatMessages.findMany({
      where: and(eq(m.conversationId, conv.id), inArray(m.role, ["user", "staff"]), eq(m.inAi, false)),
      orderBy: [desc(m.createdAt)],
      limit: 20,
      columns: { id: true, role: true, content: true },
    })
  ).reverse();
  let res: Awaited<ReturnType<typeof runWebAgent>>;
  try {
    res = await runWebAgent(
      conv.id,
      unseen.map((x) => ({ role: x.role as "user" | "staff", content: x.content })),
      { lang, ipHash, orderIds: conv.orderIds },
    );
  } catch (e) {
    console.error("[chat] Lỗi trả lời khách web:", e);
    await recordAiError(e);
    await addMessage(conv.id, "bot", withHotline(t.busy));
    await handOff(conv.id, "AI gặp lỗi khi trả lời");
    return;
  }
  await db.update(m).set({ inAi: true }).where(and(eq(m.conversationId, conv.id), inArray(m.role, ["user", "staff"]), inArray(m.id, unseen.map((x) => x.id))));

  if (res.orderId) {
    await db.update(c).set({ orderIds: [...conv.orderIds, res.orderId] }).where(eq(c.id, conv.id));
  }
  // Nhân viên vừa tiếp nhận trong lúc AI soạn: bỏ câu của AI, trừ khi có link đơn vừa tạo.
  const cur = await db.query.chatConversations.findFirst({ where: eq(c.id, conv.id), columns: { status: true } });
  if (cur?.status === "human" && !res.orderId) return;
  await addMessage(conv.id, "bot", res.reply);
  if (res.handoff) await handOff(conv.id, res.handoff);
}

// ---------- Nhân viên (trang quản trị, nơi gọi đã kiểm tra đăng nhập) ----------

/** Số hội thoại cần nhân viên: đang chờ, hoặc đã nhận và khách vừa nhắn thêm. */
export async function chatsNeedingStaff() {
  const [row] = await db
    .select({ n: count() })
    .from(c)
    .where(or(eq(c.status, "waiting"), and(eq(c.status, "human"), sql`${c.unreadCount} > 0`)));
  return row?.n ?? 0;
}

/** Trả false nếu đã có người tiếp nhận trước. */
export async function staffTakeOver(id: string, userId: string, userName: string) {
  const [row] = await db
    .update(c)
    .set({ status: "human", assignedTo: userId })
    .where(and(eq(c.id, id), ne(c.status, "human")))
    .returning({ id: c.id });
  if (!row) return false;
  await addMessage(id, "system", `${userName} đã tiếp nhận`);
  after(() => closeGroupMessages("chat", [id], "human", `✅ ${userName} đã tiếp nhận lúc ${formatTime(new Date())}`));
  return true;
}

export async function staffReply(id: string, userId: string, userName: string, text: string) {
  await staffTakeOver(id, userId, userName);
  await db.insert(m).values({ conversationId: id, role: "staff", content: text, userId });
  await db.update(c).set({ lastMessageAt: new Date(), unreadCount: 0, assignedTo: userId }).where(eq(c.id, id));
}

export async function staffSetStatus(id: string, status: "bot" | "closed", userName: string) {
  const [row] = await db
    .update(c)
    .set({ status, unreadCount: 0, handoffReason: null })
    .where(and(eq(c.id, id), ne(c.status, status)))
    .returning({ id: c.id });
  if (!row) return;
  const line = status === "bot" ? `${userName} trả hội thoại cho AI` : `${userName} đóng hội thoại`;
  await addMessage(id, "system", line);
  after(() => closeGroupMessages("chat", [id], status, `☑️ ${line}`));
}

export async function markChatRead(id: string) {
  await db.update(c).set({ unreadCount: 0 }).where(and(eq(c.id, id), sql`${c.unreadCount} > 0`));
}

export async function loadChat(id: string) {
  const chat = await db.query.chatConversations.findFirst({
    where: eq(c.id, id),
    with: { assignee: { columns: { name: true } }, messages: { orderBy: [desc(m.createdAt)], limit: 500, with: { user: { columns: { name: true } } } } },
  });
  return chat && { ...chat, messages: chat.messages.reverse() };
}
