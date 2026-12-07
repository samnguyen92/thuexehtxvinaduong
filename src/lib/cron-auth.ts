import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Kiểm tra CRON_SECRET cho các endpoint chạy định kỳ. */
export function cronAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const url = new URL(request.url);
  // Vercel Cron gửi "Authorization: Bearer <CRON_SECRET>"; cron của Hostinger / cron-job.org gọi kèm ?key=<CRON_SECRET>.
  const got = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? url.searchParams.get("key") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
