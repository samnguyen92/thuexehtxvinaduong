import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { and, count, eq, gt, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { LeadSource, LeadStatus, LeadTier } from "@/db/schema";
import { plain } from "@/lib/ai/plain";
import { normalizeText } from "@/lib/ai/text";
import { getSetting } from "@/lib/settings";
import { getBookingData } from "@/lib/site";
import { LeadAiError, MAX_BATCH, classifyPosts, type PostVerdict } from "./ai";
import { cleanUrl, findEmails, findPhones } from "./parse";
import { announceLeads, refreshLeadMessages } from "./notify";

const l = schema.leads;
export type Lead = typeof l.$inferSelect;
type NewLead = typeof l.$inferInsert;

const sha = (s: string) => createHash("sha256").update(s).digest("base64url");

// ---------- Người đã từ chối ----------

async function blockSalt() {
  const { blockSalt } = await getSetting("leads");
  if (blockSalt) return blockSalt;
  const fresh = JSON.stringify({ blockSalt: randomBytes(24).toString("base64url") });
  // Hai lượt chạy cùng lúc: lượt sau giữ khoá của lượt trước.
  await db.execute(sql`
    insert into settings (key, value) values ('leads', ${fresh}::jsonb)
    on conflict (key) do update set value = case when coalesce(settings.value->>'blockSalt', '') = '' then settings.value || ${fresh}::jsonb else settings.value end`);
  return (await getSetting("leads")).blockSalt;
}

/** Trang riêng của một nơi (đường dẫn gốc) thì tên miền là của chính nơi đó; trang danh bạ thì không. */
function ownHost(url: string | null | undefined) {
  if (!url || !URL.canParse(url)) return null;
  const u = new URL(url);
  return u.pathname === "/" ? u.hostname.replace(/^www\./, "") : null;
}

type Contact = { kind?: string; phone?: string | null; email?: string | null; sourceUrl?: string | null };
const contactKeys = (c: Contact) => [c.phone && `p:${c.phone}`, c.email && `e:${c.email}`, c.kind === "BUSINESS" && ownHost(c.sourceUrl) && `h:${ownHost(c.sourceUrl)}`].filter((x) => typeof x === "string" && x !== "") as string[];

async function hashes(contacts: Contact[]) {
  const salt = await blockSalt();
  return contacts.map((c) => contactKeys(c).map((k) => createHmac("sha256", salt).update(k).digest("base64url")));
}

/** Với từng khách: đã từ chối liên hệ trước đây chưa. */
async function areBlocked(contacts: Contact[]): Promise<boolean[]> {
  const hs = await hashes(contacts);
  const all = hs.flat();
  if (!all.length) return contacts.map(() => false);
  const rows = await db.query.leadBlocks.findMany({ where: inArray(schema.leadBlocks.hash, all), columns: { hash: true } });
  const bad = new Set(rows.map((r) => r.hash));
  return hs.map((h) => h.some((x) => bad.has(x)));
}

// ---------- Nhận bài ----------

export type PostInput = { content: string; name?: string; phone?: string | null; sourceUrl?: string | null; sourceName?: string; conversationId?: string };
export type PostResult = { result: "added" | "duplicate" | "blocked"; tier?: LeadTier; reason?: string; id?: string };

/** Cùng một người đăng lại chuyến giống vậy trong khoảng này thì coi là trùng. */
const REPEAT_MS = 14 * 86400_000;

/** Lọc bằng AI rồi lưu các bài thành khách tiềm năng. Không lọc được (hết mức chi, AI lỗi) thì vẫn lưu ở mục Ấm để người xem. */
export async function ingestPosts(source: LeadSource, posts: PostInput[]): Promise<{ results: PostResult[]; warning: string | null }> {
  const items = posts.map((p) => {
    const content = normalizeText(p.content).slice(0, 3000);
    const phone = findPhones(p.phone ?? "")[0] ?? findPhones(content)[0] ?? null;
    return {
      ...p,
      content,
      phone,
      email: findEmails(content)[0] ?? null,
      sourceUrl: cleanUrl(p.sourceUrl),
      key: p.conversationId ? `c:${p.conversationId}` : `t:${sha(plain(content) + (phone && !findPhones(content).includes(phone) ? phone : ""))}`,
    };
  });
  const results: PostResult[] = items.map(() => ({ result: "duplicate" }));
  const [known, blocked] = await Promise.all([
    db.query.leads.findMany({ where: inArray(l.dedupeKey, items.map((x) => x.key)), columns: { dedupeKey: true } }),
    areBlocked(items),
  ]);
  const seen = new Set(known.map((k) => k.dedupeKey));
  const todo = items.flatMap((x, i) => {
    if (blocked[i]) results[i] = { result: "blocked" };
    if (blocked[i] || seen.has(x.key)) return [];
    seen.add(x.key);
    return [{ ...x, i }];
  });

  let warning: string | null = null;
  const { zones } = await getBookingData();
  const added: Lead[] = [];
  for (let at = 0; at < todo.length; at += MAX_BATCH) {
    const batch = todo.slice(at, at + MAX_BATCH);
    let verdicts = new Map<number, PostVerdict>();
    let runId: string | null = null;
    if (!warning) {
      try {
        ({ verdicts, runId } = await classifyPosts(batch.map((b) => b.content), zones));
      } catch (e) {
        if (!(e instanceof LeadAiError)) throw e;
        warning = e.message;
      }
    }
    let n = 0;
    for (const [k, b] of batch.entries()) {
      const v = verdicts.get(k);
      const row: NewLead = {
        source,
        kind: "TRIP",
        tier: v?.tier ?? "WARM",
        reason: v?.reason ?? `Chưa lọc bằng AI${warning ? `: ${warning}` : ""}`,
        name: (b.name?.trim() || v?.name || "").slice(0, 120),
        phone: b.phone,
        email: b.email,
        sourceUrl: b.sourceUrl,
        sourceName: b.sourceName?.trim().slice(0, 200) ?? "",
        content: b.content,
        fromText: v?.fromText ?? "",
        toText: v?.toText ?? "",
        fromZone: v?.fromZone,
        toZone: v?.toZone,
        travelDate: v?.travelDate,
        passengers: v?.passengers,
        vehicleType: v?.vehicleType,
        conversationId: b.conversationId,
        dedupeKey: b.key,
      };
      const lead = (await repeats(row)) ? null : await insertLead(row);
      if (!lead) continue;
      n++;
      added.push(lead);
      results[b.i] = { result: "added", tier: lead.tier, reason: lead.reason, id: lead.id };
    }
    if (runId) await db.update(schema.leadRuns).set({ found: batch.length, added: n }).where(eq(schema.leadRuns.id, runId));
  }
  await announceLeads(added);
  return { results, warning };
}

/** Người này đã hỏi đúng chuyến này (cùng số, cùng tuyến, cùng ngày) bằng câu chữ khác. */
async function repeats(row: NewLead) {
  if (!row.phone) return false;
  const same = <T,>(col: Parameters<typeof eq>[0], v: T | null | undefined) => (v == null ? isNull(col) : eq(col, v));
  return Boolean(
    await db.query.leads.findFirst({
      where: and(
        eq(l.kind, "TRIP"),
        eq(l.phone, row.phone),
        same(l.fromZone, row.fromZone),
        same(l.toZone, row.toZone),
        same(l.travelDate, row.travelDate),
        eq(l.toText, row.toText ?? ""),
        gt(l.createdAt, new Date(Date.now() - REPEAT_MS)),
      ),
      columns: { id: true },
    }),
  );
}

async function insertLead(row: NewLead): Promise<Lead | null> {
  const [lead] = await db.insert(l).values(row).onConflictDoNothing().returning();
  return lead ?? null;
}

// ---------- Nơi cần thuê xe tìm được trên web ----------

export type PlaceInput = { name: string; phone: string | null; email: string | null; sourceUrl: string; content: string; tier: LeadTier; reason: string };

export async function addPlaces(campaign: { id: string; name: string }, places: PlaceInput[]) {
  const rows = places.map((p): NewLead => ({
    ...p,
    campaignId: campaign.id,
    source: "WEB",
    kind: "BUSINESS",
    sourceName: new URL(p.sourceUrl).hostname.replace(/^www\./, ""),
    dedupeKey: `b:${p.phone ?? p.email ?? `${ownHost(p.sourceUrl) ?? p.sourceUrl} ${plain(p.name)}`}`,
  }));
  const blocked = await areBlocked(rows);
  const added: Lead[] = [];
  for (const [i, row] of rows.entries()) {
    if (blocked[i]) continue;
    const contact = [row.phone && eq(l.phone, row.phone), row.email && eq(l.email, row.email)].filter((x) => x !== undefined && x !== null && x !== "");
    const dup = contact.length ? await db.query.leads.findFirst({ where: and(eq(l.kind, "BUSINESS"), or(...contact)), columns: { id: true } }) : null;
    const lead = dup ? null : await insertLead(row);
    if (lead) added.push(lead);
  }
  await announceLeads(added);
  return added.length;
}

// ---------- Phân công và kết quả ----------

export type Actor = { id: string | null; name: string; telegramId?: string | null };

const CLEAR = { assigneeId: null, assigneeName: null, assigneeTelegramId: null };

/** Nhận liên hệ. Trả về null nếu đã có người nhận trước hoặc khách đã đóng. */
export async function takeLead(id: string, by: Actor) {
  const [lead] = await db
    .update(l)
    .set({ status: "CONTACTING", assigneeId: by.id, assigneeName: by.name, assigneeTelegramId: by.telegramId ?? null })
    .where(and(eq(l.id, id), eq(l.status, "NEW")))
    .returning();
  if (!lead) return null;
  await refreshLeadMessages(lead);
  return lead;
}

/** Đổi trạng thái. `from`: chỉ đổi khi đang ở một trong các trạng thái này. */
export async function setLeadStatus(id: string, status: LeadStatus, by: Actor, from?: LeadStatus[]) {
  const before = status === "REFUSED" ? await db.query.leads.findFirst({ where: eq(l.id, id) }) : null;
  const [toBlock] = before ? await hashes([before]) : [[]];
  const lead = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(l)
      .set({
        status,
        ...(status === "NEW" ? CLEAR : {}),
        // Bấm kết quả khi chưa ai nhận: ghi người bấm là người phụ trách.
        ...(status !== "NEW" && by.name ? { assigneeId: sql`case when ${l.assigneeName} is null then ${by.id}::uuid else ${l.assigneeId} end`, assigneeName: sql`coalesce(${l.assigneeName}, ${by.name})` } : {}),
      })
      .where(and(eq(l.id, id), from ? inArray(l.status, from) : ne(l.status, status)))
      .returning();
    if (!row) return null;
    if (status === "REFUSED") {
      if (toBlock.length) await tx.insert(schema.leadBlocks).values(toBlock.map((hash) => ({ hash, leadId: id }))).onConflictDoNothing();
    } else await tx.delete(schema.leadBlocks).where(eq(schema.leadBlocks.leadId, id));
    return row;
  });
  if (lead) await refreshLeadMessages(lead);
  return lead;
}

export async function assignLead(id: string, user: { id: string; name: string } | null) {
  const [lead] = await db
    .update(l)
    .set(
      user
        ? { assigneeId: user.id, assigneeName: user.name, assigneeTelegramId: null, status: sql`case when ${l.status} = 'NEW' then 'CONTACTING' else ${l.status} end` }
        : { ...CLEAR, status: sql`case when ${l.status} = 'CONTACTING' then 'NEW' else ${l.status} end` },
    )
    .where(eq(l.id, id))
    .returning();
  if (lead) await refreshLeadMessages(lead);
  return lead ?? null;
}

/** Khách Nóng chưa ai nhận, hiện cạnh mục menu. */
export async function hotLeadsWaiting() {
  const [row] = await db.select({ n: count() }).from(l).where(and(eq(l.status, "NEW"), eq(l.tier, "HOT")));
  return row?.n ?? 0;
}

// ---------- Dọn dữ liệu ----------

const DROP_DAYS = 7;

/** Xoá hẳn khách và các tin Telegram đã lưu của khách đó. */
export async function deleteLeads(ids: string[]) {
  if (!ids.length) return;
  await db.delete(schema.telegramMessages).where(and(eq(schema.telegramMessages.refType, "lead"), inArray(schema.telegramMessages.refId, ids)));
  await db.delete(l).where(inArray(l.id, ids));
}

/** Khách chưa chốt quá hạn giữ, và bài bị loại quá 7 ngày. Khách đã chốt được giữ lại. */
export async function purgeLeads() {
  const { retentionDays } = await getSetting("leads");
  const ago = (days: number) => new Date(Date.now() - days * 86400_000);
  const old = await db.query.leads.findMany({
    where: and(ne(l.status, "WON"), or(lt(l.updatedAt, ago(retentionDays)), and(eq(l.tier, "DROP"), eq(l.status, "NEW"), lt(l.updatedAt, ago(DROP_DAYS))))),
    columns: { id: true },
    limit: 500,
  });
  await deleteLeads(old.map((x) => x.id));
  await db.delete(schema.leadRuns).where(lt(schema.leadRuns.createdAt, ago(90)));
  return old.length;
}
