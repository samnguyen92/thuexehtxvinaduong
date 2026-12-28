import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { and, eq, gt, inArray, lt } from "drizzle-orm";
import { db, schema } from "@/db";

const c = schema.telegramLinkCodes;
// Bỏ các ký tự dễ nhầm: 0/O, 1/I/L.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const TTL_MS = { GROUP: 30 * 60_000, DRIVER_GROUP: 30 * 60_000, LEAD_GROUP: 30 * 60_000, ADMIN: 15 * 60_000 };
type CodeKind = keyof typeof TTL_MS;

/** Tiền tố trong đường dẫn t.me/<bot>?start=ad_<mã>. */
export const ADMIN_START = "ad_";

const ofTarget = (kind: CodeKind, targetId: string | null) =>
  and(eq(c.kind, kind), targetId ? eq(c.targetId, targetId) : undefined);

/** Tạo mã mới, thay mã cũ cùng mục đích. */
export async function createTelegramCode(kind: CodeKind, targetId: string | null = null) {
  const code =
    kind !== "ADMIN"
      ? Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")
      : randomBytes(18).toString("base64url");
  await db.delete(c).where(lt(c.expiresAt, new Date()));
  await db.delete(c).where(ofTarget(kind, targetId));
  await db.insert(c).values({ code, kind, targetId, expiresAt: new Date(Date.now() + TTL_MS[kind]) });
}

export const activeTelegramCode = (kind: CodeKind, targetId: string | null = null) =>
  db.query.telegramLinkCodes.findFirst({ where: and(ofTarget(kind, targetId), gt(c.expiresAt, new Date())) });

/** Dùng mã (một lần). Trả về null khi mã sai hoặc hết hạn. */
export async function consumeTelegramCode(kinds: CodeKind[], code: string) {
  const [row] = await db.delete(c).where(and(inArray(c.kind, kinds), eq(c.code, code), gt(c.expiresAt, new Date()))).returning();
  return row ?? null;
}

/** Đường dẫn mở chat riêng với bot để tài xế liên kết; kèm mã đơn thì xin nhận luôn đơn đó. */
export const DRIVER_START = "taixe";
export const CLAIM_START = "nhan_";
export const driverBotUrl = (botUsername: string) => `https://t.me/${botUsername}?start=${DRIVER_START}`;
export const driverClaimUrl = (botUsername: string, orderCode: string) => `https://t.me/${botUsername}?start=${CLAIM_START}${orderCode}`;
