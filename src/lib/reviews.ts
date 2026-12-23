import "server-only";
import { and, desc, eq, isNotNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ReviewStatus } from "@/db/schema";
import type { FullOrder, Result } from "./orders";
import { notifyReview } from "./zalo/notify";

const r = schema.reviews;

/** Khách gửi hoặc sửa đánh giá trong bấy nhiêu ngày sau khi xong chuyến. */
export const REVIEW_DAYS = 30;
/** Ít hơn mức này thì chưa hiện điểm trung bình (vài đánh giá chưa nói lên điều gì). */
const MIN_FOR_AVERAGE = 5;

export const canReview = (o: { status: string; completedAt: Date | null }, now: number) =>
  o.status === "COMPLETED" && Boolean(o.completedAt) && now < o.completedAt!.getTime() + REVIEW_DAYS * 86400_000;

/** Tên hiện công khai: tên gọi + chữ cái đầu của họ. "Nguyễn Văn An" → "An N.", tiếng Anh "John Smith" → "John S.". */
export function publicName(fullName: string, locale: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? "";
  const [given, family] = locale === "en" ? [parts[0], parts[parts.length - 1]] : [parts[parts.length - 1], parts[0]];
  return `${given} ${family[0].toUpperCase()}.`;
}

/** Lưu đánh giá của khách. Sửa lại thì nhận xét phải chờ duyệt lại. */
export async function saveReview(order: FullOrder, input: { rating: number; comment: string | null; allowPublic: boolean }): Promise<Result> {
  if (order.status !== "COMPLETED") return { ok: false, error: "Chỉ đánh giá được khi chuyến đã hoàn thành" };
  if (!canReview(order, Date.now())) return { ok: false, error: "Đã quá hạn đánh giá chuyến này" };
  const values = {
    rating: input.rating,
    comment: input.comment,
    allowPublic: input.allowPublic,
    displayName: publicName(order.customer.fullName, order.locale),
    driverId: order.driverId,
    status: "PENDING" as const,
  };
  await db
    .insert(r)
    .values({ orderId: order.id, ...values })
    .onConflictDoUpdate({ target: r.orderId, set: { ...values, updatedAt: new Date() } });
  notifyReview(order.id);
  return { ok: true };
}

/**
 * Nhận xét hiện trên web: khách đồng ý đăng và admin đã duyệt. Có `route` thì ưu tiên tuyến đó (cả hai chiều) lên trước.
 */
export async function listPublicReviews({ limit, route }: { limit: number; route?: { a: string; b: string } }) {
  const o = schema.orders;
  const same = route
    ? or(
        and(eq(o.originZoneId, route.a), eq(o.destinationZoneId, route.b)),
        and(eq(o.originZoneId, route.b), eq(o.destinationZoneId, route.a)),
      )
    : undefined;
  const rows = await db
    .select({ id: r.id, rating: r.rating, comment: r.comment, displayName: r.displayName, completedAt: o.completedAt, originZoneId: o.originZoneId, destinationZoneId: o.destinationZoneId })
    .from(r)
    .innerJoin(o, eq(o.id, r.orderId))
    .where(and(eq(r.status, "PUBLISHED"), eq(r.allowPublic, true), isNotNull(r.comment)))
    .orderBy(...(same ? [desc(sql`(${same})`)] : []), desc(r.createdAt))
    .limit(limit);
  if (!rows.length) return [];
  const zones = new Map((await db.query.zones.findMany({ columns: { id: true, name: true, nameEn: true } })).map((z) => [z.id, z]));
  return rows.map((x) => ({ ...x, origin: zones.get(x.originZoneId)!, destination: zones.get(x.destinationZoneId)! }));
}
export type PublicReview = Awaited<ReturnType<typeof listPublicReviews>>[number];

/**
 * Điểm trung bình tính trên MỌI đánh giá, kể cả nhận xét không đăng hoặc đã ẩn: ẩn nhận xét không làm đẹp điểm.
 */
export async function reviewStats(driverId?: string) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int`, average: sql<number>`coalesce(avg(${r.rating}), 0)::float` })
    .from(r)
    .where(driverId ? eq(r.driverId, driverId) : undefined);
  return row;
}

/** Điểm hiện trên web, null khi chưa đủ đánh giá. */
export async function publicRating() {
  const stats = await reviewStats();
  return stats.count >= MIN_FOR_AVERAGE ? stats : null;
}

export async function setReviewStatus(id: string, status: Exclude<ReviewStatus, "PENDING">, seenAt: string): Promise<Result> {
  const review = await db.query.reviews.findFirst({ where: eq(r.id, id) });
  if (!review) return { ok: false, error: "Không tìm thấy đánh giá" };
  if (status === "PUBLISHED" && !review.allowPublic) return { ok: false, error: "Khách không đồng ý đăng nhận xét này" };
  if (status === "PUBLISHED" && !review.comment) return { ok: false, error: "Đánh giá này không có nhận xét để đăng" };
  // Khách vừa sửa nhận xét thì không duyệt nhầm bản admin chưa đọc.
  const changed = { ok: false, error: "Khách vừa sửa đánh giá, vui lòng tải lại trang" } as const;
  if (review.updatedAt.toISOString() !== seenAt) return changed;
  const [row] = await db
    .update(r)
    .set({ status, updatedAt: review.updatedAt })
    .where(and(eq(r.id, id), eq(r.rating, review.rating), sql`${r.comment} is not distinct from ${review.comment}`))
    .returning({ id: r.id });
  return row ? { ok: true } : changed;
}

/** Số nhận xét khách cho đăng đang chờ duyệt (số trên menu quản trị). */
export const reviewsToModerate = () =>
  db.$count(r, and(eq(r.status, "PENDING"), eq(r.allowPublic, true), isNotNull(r.comment)));
