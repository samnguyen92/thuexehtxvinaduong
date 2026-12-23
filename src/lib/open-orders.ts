import "server-only";
import { and, asc, eq, gt } from "drizzle-orm";
import { db, schema } from "@/db";
import { VEHICLE_LABELS } from "@/lib/labels";
import { getSetting } from "@/lib/settings";
import { formatDateTime, timeAgo } from "@/lib/time";
import { getTelegram } from "@/lib/telegram/client";
import { driverClaimUrl } from "@/lib/telegram/link";
import { getZalo, oaChatUrl } from "@/lib/zalo/client";

/**
 * Đơn đang chờ tài xế cho người CHƯA đăng nhập. Chỉ lấy đúng các cột được công khai:
 * không địa chỉ, ghi chú (khách tự gõ, có thể chứa số nhà/SĐT), tên hay SĐT khách.
 */
async function queryPublic(code?: string) {
  const rows = await db.query.orders.findMany({
    where: and(
      eq(schema.orders.status, "PENDING_DRIVER"),
      gt(schema.orders.pickupTime, new Date()),
      code ? eq(schema.orders.code, code) : undefined,
    ),
    orderBy: [asc(schema.orders.pickupTime)],
    limit: 100,
    columns: {
      code: true,
      pickupTime: true,
      vehicleType: true,
      passengerCount: true,
      totalPrice: true,
      driverNetIncome: true,
      feePercent: true,
      createdAt: true,
    },
    with: { originZone: { columns: { name: true } }, destinationZone: { columns: { name: true } } },
  });
  return rows.map((o) => ({
    code: o.code,
    origin: o.originZone.name,
    destination: o.destinationZone.name,
    pickup: formatDateTime(o.pickupTime),
    posted: timeAgo(o.createdAt),
    vehicleType: o.vehicleType,
    vehicle: VEHICLE_LABELS[o.vehicleType],
    passengerCount: o.passengerCount,
    totalPrice: o.totalPrice,
    driverNetIncome: o.driverNetIncome,
    feePercent: o.feePercent,
  }));
}

export type PublicOrder = Awaited<ReturnType<typeof queryPublic>>[number];

export const listPublicOrders = () => queryPublic();

export async function getPublicOrder(code: string) {
  return /^TX\d{9,}$/.test(code) ? ((await queryPublic(code))[0] ?? null) : null;
}

/** Kênh liên hệ HTX để xác nhận nhận đơn. telegramUrl: nối thêm mã đơn vào cuối. */
export async function claimContact() {
  const [zalo, company, telegram] = await Promise.all([getZalo(), getSetting("company"), getTelegram()]);
  return { telegramUrl: telegram.botToken ? driverClaimUrl(telegram.botUsername) : "", oaUrl: oaChatUrl(zalo, company.zaloOaUrl), hotline: company.hotline };
}
