import "server-only";
import { and, desc, eq, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { claimOrder, loadOrder, type FullOrder, type Result } from "@/lib/orders";
import { notifyRequestRejected } from "@/lib/zalo/notify";

/** Số đơn một người được xin nhận cùng lúc (chống spam admin). */
const MAX_PENDING = 5;

/** Người xin nhận đơn, theo kênh đã nhắn tới. */
export type RequesterId = { zaloUserId: string } | { telegramUserId: string };

const r = schema.driverRequests;
export const requestedBy = (who: RequesterId) =>
  "zaloUserId" in who ? eq(r.zaloUserId, who.zaloUserId) : eq(r.telegramUserId, who.telegramUserId);

export type DriverRequestOutcome =
  | { state: "suspended" }
  | { state: "gone" }
  | { state: "rejected"; order: FullOrder }
  | { state: "limit"; open: number }
  /** ok: đủ thông tin, `isNew` thì nơi gọi báo admin · need_info: người chưa có tài khoản, còn thiếu thông tin liên hệ. */
  | { state: "ok" | "need_info"; order: FullOrder; requestId: string; isNew: boolean };

/** Ghi nhận một người xin nhận đơn (chưa giao đơn, chờ admin duyệt). Dùng chung cho Zalo và Telegram. */
export async function openDriverRequest(
  who: RequesterId,
  driver: { id: string; status: "ACTIVE" | "SUSPENDED" } | null,
  where: { id: string } | { code: string },
): Promise<DriverRequestOutcome> {
  if (driver?.status === "SUSPENDED") return { state: "suspended" };
  const order = await loadOrder(where);
  if (!order || order.status !== "PENDING_DRIVER" || order.pickupTime <= new Date()) return { state: "gone" };
  const mine = await db.query.driverRequests.findMany({
    // Tài xế có thể đã xin cùng đơn này qua kênh kia.
    where: driver ? or(requestedBy(who), eq(r.driverId, driver.id)) : requestedBy(who),
    orderBy: [desc(r.createdAt)],
    with: { order: { columns: { status: true } } },
  });
  const sameChannel = (q: (typeof mine)[number]) =>
    "zaloUserId" in who ? q.zaloUserId === who.zaloUserId : q.telegramUserId === who.telegramUserId;
  const forOrder = mine.filter((q) => q.orderId === order.id);
  if (forOrder.some((q) => q.status === "REJECTED")) return { state: "rejected", order };
  const waiting = forOrder.find((q) => q.status === "PENDING" && (q.info || q.driverId));
  if (waiting) return { state: "ok", order, requestId: waiting.id, isNew: false };
  const open = mine.filter((q) => q.status === "PENDING" && q.order.status === "PENDING_DRIVER" && q.orderId !== order.id);
  if (open.length >= MAX_PENDING) return { state: "limit", open: open.length };

  // Đã gửi thông tin ở đơn trước thì không hỏi lại.
  const info = driver ? null : (mine.find((q) => q.info && sameChannel(q))?.info ?? null);
  const values = { status: "PENDING" as const, driverId: driver?.id ?? null, info };
  const [row] = await db
    .insert(r)
    .values({ orderId: order.id, ...who, ...values })
    .onConflictDoUpdate({
      target: [r.orderId, "zaloUserId" in who ? r.zaloUserId : r.telegramUserId],
      set: { ...values, updatedAt: new Date() },
    })
    .returning({ id: r.id });
  return { state: driver || info ? "ok" : "need_info", order, requestId: row.id, isNew: true };
}

// Admin xử lý yêu cầu nhận đơn, từ trang quản trị hoặc từ nút trong nhóm Telegram. Nơi gọi đã kiểm tra quyền.

const DONE = { ok: false as const, error: "Yêu cầu này đã được xử lý" };

export async function approveDriverRequest(
  requestId: string,
  adminId: string,
  pick: { driverId: string; vehicleId: string; linkAccount?: boolean },
): Promise<Result> {
  const request = await db.query.driverRequests.findFirst({ where: eq(schema.driverRequests.id, requestId) });
  if (request?.status !== "PENDING") return DONE;
  return claimOrder(request.orderId, pick.driverId, pick.vehicleId, { type: "ADMIN", id: adminId }, { id: request.id, linkAccount: pick.linkAccount ?? false });
}

export async function rejectDriverRequest(requestId: string, adminName: string): Promise<Result> {
  const [row] = await db
    .update(r)
    .set({ status: "REJECTED" })
    .where(and(eq(r.id, requestId), eq(r.status, "PENDING")))
    .returning({ id: r.id });
  if (!row) return DONE;
  notifyRequestRejected(row.id, adminName);
  return { ok: true };
}
