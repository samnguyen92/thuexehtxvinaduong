import { after } from "next/server";
import { getZalo, updateZalo, verifySignature, type ZaloEvent } from "@/lib/zalo/client";
import { handleZaloEvent } from "@/lib/zalo/inbound";

// AI đặt xe có thể gọi model vài lượt (mỗi lượt vài giây).
export const maxDuration = 120;

/** Webhook Zalo OA: khai báo URL này trong ứng dụng Zalo (developers.zalo.me → Webhook). */
export async function POST(request: Request) {
  const raw = await request.text();
  let body: ZaloEvent;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const z = await getZalo();
  if (!verifySignature(z, raw, body, request.headers.get("x-zevent-signature"))) {
    after(() =>
      updateZalo({
        lastError: "Webhook Zalo sai chữ ký: kiểm tra App ID và OA Secret Key",
        lastErrorAt: Date.now(),
      }),
    );
    return new Response("Forbidden", { status: 403 });
  }
  after(async () => {
    try {
      // Webhook hợp lệ: bỏ thông báo lỗi chữ ký cũ (nếu có).
      await updateZalo({ lastWebhookAt: Date.now(), ...(z.lastError.startsWith("Webhook") ? { lastError: "" } : {}) });
      await handleZaloEvent(body);
    } catch (e) {
      console.error("[zalo] Lỗi xử lý webhook:", e);
    }
  });
  return Response.json({ ok: true });
}
