import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { claimOrder, type Result } from "@/lib/orders";
import { notifyRequestRejected } from "@/lib/zalo/notify";

/** Admin xử lý yêu cầu nhận đơn, từ trang quản trị hoặc từ nút trong nhóm Telegram. Nơi gọi đã kiểm tra quyền. */

const DONE = { ok: false as const, error: "Yêu cầu này đã được xử lý" };

export async function approveDriverRequest(
  requestId: string,
  adminId: string,
  pick: { driverId: string; vehicleId: string; linkZalo?: boolean },
): Promise<Result> {
  const request = await db.query.driverRequests.findFirst({ where: eq(schema.driverRequests.id, requestId) });
  if (request?.status !== "PENDING") return DONE;
  return claimOrder(request.orderId, pick.driverId, pick.vehicleId, { type: "ADMIN", id: adminId }, { id: request.id, linkZalo: pick.linkZalo ?? false });
}

export async function rejectDriverRequest(requestId: string, adminName: string): Promise<Result> {
  const r = schema.driverRequests;
  const [row] = await db
    .update(r)
    .set({ status: "REJECTED" })
    .where(and(eq(r.id, requestId), eq(r.status, "PENDING")))
    .returning({ id: r.id });
  if (!row) return DONE;
  notifyRequestRejected(row.id, adminName);
  return { ok: true };
}
