import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";
import { renderContractPdf } from "@/lib/contract-pdf";
import { getCurrentDriver } from "@/lib/driver-auth";
import { loadOrder, loadOrderForCustomer } from "@/lib/orders";
import { getSetting } from "@/lib/settings";

/**
 * Hợp đồng vận chuyển PDF, dựng lại từ dữ liệu đơn mỗi lần tải.
 * Ai được xem: khách (link có khoá ?t=), tài xế của chuyến, admin.
 */
export async function GET(request: Request, ctx: RouteContext<"/[lang]/don/[code]/hop-dong">) {
  const { code } = await ctx.params;
  const token = new URL(request.url).searchParams.get("t") ?? "";

  let order = token ? await loadOrderForCustomer(code, token) : null;
  if (!order) {
    const [admin, driver] = await Promise.all([getCurrentAdmin(), getCurrentDriver()]);
    const candidate = admin || driver ? await loadOrder({ code: code.toUpperCase() }) : null;
    if (candidate && (admin || candidate.driverId === driver?.id)) order = candidate;
  }
  if (!order) return new Response("Không tìm thấy hợp đồng", { status: 404 });
  if (!["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(order.status)) {
    return new Response("Hợp đồng có sau khi khách thanh toán", { status: 409 });
  }

  const [company, rules, route] = await Promise.all([
    getSetting("company"),
    getSetting("booking_rules"),
    db.query.routePrices.findFirst({
      where: and(
        eq(schema.routePrices.originZoneId, order.originZoneId),
        eq(schema.routePrices.destinationZoneId, order.destinationZoneId),
        eq(schema.routePrices.vehicleType, order.vehicleType),
      ),
      columns: { durationMinutes: true },
    }),
  ]);
  const pdf = await renderContractPdf({ order, company, rules, durationMinutes: route?.durationMinutes ?? null });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="hop-dong-${order.code}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
