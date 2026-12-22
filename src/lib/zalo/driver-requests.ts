import "server-only";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { loadOrder } from "@/lib/orders";
import { normalizePhone } from "@/lib/phone";
import { getSetting } from "@/lib/settings";
import { formatDateTime } from "@/lib/time";
import { deliver, notifyDriverRequest } from "./notify";

/** Số đơn một Zalo được xin nhận cùng lúc (chống spam admin). */
const MAX_PENDING = 5;

const appUrl = () => process.env.APP_URL ?? "";
const ASK_INFO = "Vui lòng nhắn trong MỘT tin: họ tên, số điện thoại, biển số, loại xe.\nVí dụ: Nguyễn Văn A, 0901234567, 51H-123.45, xe 7 chỗ";

/** SĐT trong tin nhắn tự do (cho phép dấu cách, chấm, gạch), hoặc null. */
export function phoneInText(text: string) {
  for (const m of text.match(/(?:\+?84|0)(?:[\s.-]?\d){9}(?!\d)/g) ?? []) {
    const p = normalizePhone(m);
    if (p) return p;
  }
  return null;
}

/**
 * Xử lý tin của tài xế xin nhận đơn. Trả true nếu đã xử lý (không chuyển tiếp cho AI đặt xe).
 * Không lộ địa chỉ, ghi chú hay thông tin khách: người nhắn có thể chưa được HTX xác nhận.
 */
export async function handleDriverRequest(m: {
  userId: string;
  driver: { id: string; status: "ACTIVE" | "SUSPENDED" } | null;
  text: string;
  plainText: string;
}): Promise<boolean> {
  const reply = (text: string, orderId: string | null = null) =>
    deliver({ type: "DRIVER", id: m.driver?.id ?? null, zaloUserId: m.userId }, "reply", text, orderId);
  const r = schema.driverRequests;

  const code = m.plainText.match(/^NHAN\s+(?:DON\s+|CHUYEN\s+)?(TX\d{9,})\b/)?.[1];
  if (code) {
    if (m.driver?.status === "SUSPENDED") {
      await reply("Tài khoản tài xế của bạn đang tạm khoá. Vui lòng liên hệ admin HTX.");
      return true;
    }
    const order = await loadOrder({ code });
    if (!order || order.status !== "PENDING_DRIVER" || order.pickupTime <= new Date()) {
      await reply(`Đơn ${code} không còn chờ tài xế. Xem đơn khác: ${appUrl()}/tai-xe`);
      return true;
    }
    const mine = await db.query.driverRequests.findMany({
      where: eq(r.zaloUserId, m.userId),
      orderBy: [desc(r.createdAt)],
      with: { order: { columns: { status: true } } },
    });
    const existing = mine.find((q) => q.orderId === order.id);
    if (existing?.status === "REJECTED") {
      await reply(`HTX chưa xác nhận bạn cho đơn ${code}. Cần trao đổi thêm, bạn nhắn tại đây.`, order.id);
      return true;
    }
    const open = mine.filter((q) => q.status === "PENDING" && q.order.status === "PENDING_DRIVER" && q.orderId !== order.id);
    if (open.length >= MAX_PENDING) {
      await reply(`Bạn đang xin nhận ${open.length} đơn. Vui lòng chờ HTX trả lời trước khi đăng ký thêm.`);
      return true;
    }
    // Đã gửi thông tin ở đơn trước thì không hỏi lại.
    const info = m.driver ? null : (mine.find((q) => q.info)?.info ?? null);
    const [row] = await db
      .insert(r)
      .values({ orderId: order.id, zaloUserId: m.userId, driverId: m.driver?.id ?? null, info })
      .onConflictDoUpdate({
        target: [r.orderId, r.zaloUserId],
        set: { status: "PENDING", driverId: m.driver?.id ?? null, info, updatedAt: sql`now()` },
      })
      .returning({ id: r.id });
    const summary = `Đã ghi nhận bạn xin nhận đơn ${code}: ${order.originZone.name} → ${order.destinationZone.name}, ${formatDateTime(order.pickupTime)}.`;
    if (!m.driver && !info) {
      await reply(`${summary}\n${ASK_INFO}`, order.id);
      return true;
    }
    // Đã báo admin về yêu cầu này rồi thì không báo lại.
    const alreadyNotified = existing?.status === "PENDING" && Boolean(existing.info || existing.driverId);
    if (!alreadyNotified) notifyDriverRequest(row.id);
    await reply(
      [
        summary,
        "HTX sẽ xác nhận với bạn tại đây. Đơn chưa giữ cho bạn đến khi HTX xác nhận.",
        m.driver ? `Muốn nhận ngay, bạn đăng nhập tại ${appUrl()}/tai-xe` : (await hotlineLine()),
      ]
        .filter(Boolean)
        .join("\n"),
      order.id,
    );
    return true;
  }

  if (m.driver) return false;
  // Người chưa có tài khoản vừa xin nhận đơn: tin tiếp theo là thông tin liên hệ, hoặc trao đổi với nhân viên.
  const pending = (
    await db.query.driverRequests.findMany({
      where: and(eq(r.zaloUserId, m.userId), eq(r.status, "PENDING"), gt(r.updatedAt, new Date(Date.now() - 24 * 3600_000))),
      with: { order: { columns: { status: true, code: true } } },
    })
  ).filter((q) => q.order.status === "PENDING_DRIVER");
  if (!pending.length) return false;
  const missing = pending.filter((q) => !q.info);
  if (!missing.length) {
    // Khách cũng có thể là tài xế: hỏi về đơn của chính mình thì để bước sau trả lời.
    return !/TX\d{9}/.test(m.plainText);
  }
  if (!phoneInText(m.text)) {
    await reply(`Để HTX xác nhận đơn ${missing.map((q) => q.order.code).join(", ")}, còn thiếu số điện thoại của bạn.\n${ASK_INFO}`);
    return true;
  }
  const info = m.text.trim().slice(0, 300);
  for (const q of missing) {
    await db.update(r).set({ info }).where(eq(r.id, q.id));
    notifyDriverRequest(q.id);
  }
  await reply(
    [`HTX đã nhận thông tin của bạn cho đơn ${missing.map((q) => q.order.code).join(", ")} và sẽ xác nhận với bạn tại đây.`, await hotlineLine()]
      .filter(Boolean)
      .join("\n"),
  );
  return true;
}

async function hotlineLine() {
  const { hotline } = await getSetting("company");
  return hotline ? `Cần gấp, gọi hotline ${hotline}.` : "";
}
