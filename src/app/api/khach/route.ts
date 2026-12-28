import { createHash, timingSafeEqual } from "node:crypto";
import { and, count, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { LEAD_TIER_LABELS } from "@/lib/leads/labels";
import { ingestPosts } from "@/lib/leads/store";
import { getSetting } from "@/lib/settings";

export const maxDuration = 60;

/** Chặn dùng mã bị lộ để đổ bài vào hàng loạt. */
const MAX_PER_HOUR = 120;
const Body = z.object({
  content: z.string().trim().min(5).max(20_000),
  url: z.string().max(2000).default(""),
  title: z.string().max(300).default(""),
});

async function authorized(request: Request) {
  const { extTokenHash } = await getSetting("leads");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!extTokenHash || !token) return false;
  const a = Buffer.from(createHash("sha256").update(token).digest("base64url"));
  const b = Buffer.from(extTokenHash);
  return a.length === b.length && timingSafeEqual(a, b);
}

const fail = (error: string, status: number) => Response.json({ ok: false, error }, { status });

/** Tiện ích Chrome kiểm tra mã kết nối. */
export async function GET(request: Request) {
  return (await authorized(request)) ? Response.json({ ok: true }) : fail("Mã kết nối không đúng hoặc đã bị ngắt", 401);
}

/** Nhận một bài người dùng tự bôi đen và bấm "Gửi cho bot". */
export async function POST(request: Request) {
  if (!(await authorized(request))) return fail("Mã kết nối không đúng hoặc đã bị ngắt", 401);
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Đoạn bôi đen quá ngắn hoặc quá dài", 400);
  const l = schema.leads;
  const [recent] = await db.select({ n: count() }).from(l).where(and(eq(l.source, "FACEBOOK"), gte(l.createdAt, new Date(Date.now() - 3600_000))));
  if (recent.n >= MAX_PER_HOUR) return fail("Đã gửi quá nhiều bài trong một giờ, chờ một lát", 429);
  const { content, url, title } = parsed.data;
  const { results, warning } = await ingestPosts("FACEBOOK", [{ content, sourceUrl: url, sourceName: title.replace(/^\(\d+\+?\)\s*/, "").replace(/\s*\|\s*Facebook$/, "") }]);
  const [r] = results;
  const message =
    r.result === "duplicate" ? "Bài này đã có trong hộp thư" : r.result === "blocked" ? "Người này đã từ chối được liên hệ, bỏ qua" : warning ? `Đã lưu ở mục Ấm. ${warning}` : r.tier === "DROP" ? `Không phải khách cần tìm. ${r.reason}` : `Khách ${LEAD_TIER_LABELS[r.tier!]}. ${r.reason}`;
  return Response.json({ ok: true, result: r.result, tier: r.tier ?? null, message });
}
