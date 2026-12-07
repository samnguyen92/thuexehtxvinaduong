import { cronAuthorized } from "@/lib/cron-auth";
import { expireOverdueOrders } from "@/lib/orders";

/** Gọi mỗi 5 phút (cron-job.org): huỷ đơn quá hạn thanh toán / quá giờ đón chưa có tài xế. */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  const expired = await expireOverdueOrders();
  return Response.json({ ok: true, expired });
}
