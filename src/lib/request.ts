import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";

/** Băm IP người gửi (không lưu IP thật), dùng giới hạn tần suất. */
export async function clientIpHash() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "";
  if (!ip) return null;
  return createHash("sha256")
    .update(`${process.env.SESSION_PASSWORD ?? ""}:${ip}`)
    .digest("base64url")
    .slice(0, 22);
}
