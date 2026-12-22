import { z } from "zod";
import { handleVisitorMessage, visitorHash, visitorMessages, webChatOn } from "@/lib/chat";
import { clientIpHash } from "@/lib/request";

// AI có thể gọi model vài lượt (tra giá, tìm chuyến, tạo đơn).
export const maxDuration = 120;

/** Mã khách gửi qua header, không để trong địa chỉ: ai có mã là đọc được đoạn chat. */
const hashOf = (request: Request) => visitorHash(request.headers.get("x-chat-visitor"));
const noStore = { headers: { "Cache-Control": "no-store" } };

/** Khung chat tải lịch sử và tin mới của nhân viên. */
export async function GET(request: Request) {
  const hash = hashOf(request);
  if (!hash) return Response.json({ error: "invalid" }, { status: 400 });
  if (!(await webChatOn())) return Response.json({ error: "disabled" }, { status: 404 });
  return Response.json(await visitorMessages(hash), noStore);
}

const Body = z.object({ text: z.string().trim().min(1).max(1000), lang: z.enum(["vi", "en"]) });

export async function POST(request: Request) {
  const hash = hashOf(request);
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!hash || !body.success) return Response.json({ error: "invalid" }, { status: 400 });
  const res = await handleVisitorMessage({ hash, ...body.data, ipHash: await clientIpHash() });
  if (!res.ok) return Response.json({ error: res.reason }, { status: { disabled: 404, rate: 429, busy: 409 }[res.reason] });
  return Response.json(await visitorMessages(hash), noStore);
}
