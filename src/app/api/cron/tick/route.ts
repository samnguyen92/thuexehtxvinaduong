import { after } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { expireEmptyTrips } from "@/lib/empty-trips";
import { runLeadJobs } from "@/lib/leads/scan";
import { expireOverdueOrders } from "@/lib/orders";
import { runZaloReminders } from "@/lib/zalo/notify";

// Gửi nhiều tin Zalo mất vài chục giây, quét web tìm khách mất một đến hai phút.
export const maxDuration = 180;

/**
 * Gọi mỗi 5 phút (cron-job.org): huỷ đơn quá hạn thanh toán / quá giờ đón chưa có tài xế,
 * nhắc khách tăng giá, nhắc chuyến sắp đón qua Zalo, quét web tìm khách khi tới giờ.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  const expired = await expireOverdueOrders();
  await expireEmptyTrips();
  const zalo = await runZaloReminders();
  // Chạy sau khi đã trả lời: cron-job.org chỉ chờ 30 giây.
  after(() => runLeadJobs().catch((e) => console.error("[tìm khách] Lỗi việc định kỳ:", e)));
  return Response.json({ ok: true, expired, zalo });
}
