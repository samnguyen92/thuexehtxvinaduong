import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Công nợ tài xế ↔ HTX. Quy ước: số dương = tài xế nợ HTX, số âm = HTX nợ tài xế.
 * - PENALTY (+): phí huỷ chuyến khi tài xế bỏ chuyến khách đã trả tiền.
 * - FEE (+): phí HTX của chuyến không cọc, khách trả hết cho tài xế; ghi khi chuyến hoàn thành.
 * - PAYOUT (−): khách trả toàn bộ cho HTX, HTX giữ hộ phần của tài xế.
 * - SETTLEMENT: tài xế nộp tiền cho HTX (−) / HTX chuyển tiền cho tài xế (+).
 * - ADJUST: điều chỉnh tay hoặc bút toán ngược khi tài xế không chạy chuyến.
 */
export async function driverLedger(driverId: string, limit = 100) {
  const [[total], entries] = await Promise.all([
    db
      .select({ balance: sql<number>`coalesce(sum(${schema.driverLedger.amount}), 0)::int` })
      .from(schema.driverLedger)
      .where(eq(schema.driverLedger.driverId, driverId)),
    db.query.driverLedger.findMany({
      where: eq(schema.driverLedger.driverId, driverId),
      orderBy: [desc(schema.driverLedger.createdAt)],
      limit,
      with: { order: { columns: { id: true, code: true } } },
    }),
  ]);
  return { balance: total?.balance ?? 0, entries };
}
