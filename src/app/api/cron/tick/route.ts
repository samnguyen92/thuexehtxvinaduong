import { cronAuthorized } from "@/lib/cron-auth";
import { expireEmptyTrips } from "@/lib/empty-trips";
import { expireOverdueOrders } from "@/lib/orders";
import { runZaloReminders } from "@/lib/zalo/notify";

// Gửi nhiều tin Zalo có thể mất vài chục giây.
export const maxDuration = 60;

/**
 * Gọi mỗi 5 phút (cron-job.org): huỷ đơn quá hạn thanh toán / quá giờ đón chưa có tài xế,
 * nhắc khách tăng giá, nhắc chuyến sắp đón qua Zalo.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  const expired = await expireOverdueOrders();
  await expireEmptyTrips();
  const zalo = await runZaloReminders();
  return Response.json({ ok: true, expired, zalo });
}
