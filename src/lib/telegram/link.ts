import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { db, schema } from "@/db";

const c = schema.telegramLinkCodes;
// Bỏ các ký tự dễ nhầm: 0/O, 1/I/L.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const TTL_MS = { GROUP: 30 * 60_000, ADMIN: 15 * 60_000 };

/** Tiền tố trong đường dẫn t.me/<bot>?start=ad_<mã>. */
export const ADMIN_START = "ad_";

const ofTarget = (kind: "GROUP" | "ADMIN", targetId: string | null) =>
  and(eq(c.kind, kind), targetId ? eq(c.targetId, targetId) : undefined);

/** Tạo mã mới, thay mã cũ cùng mục đích. */
export async function createTelegramCode(kind: "GROUP" | "ADMIN", targetId: string | null = null) {
  const code =
    kind === "GROUP"
      ? Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")
      : randomBytes(18).toString("base64url");
  await db.delete(c).where(lt(c.expiresAt, new Date()));
  await db.delete(c).where(ofTarget(kind, targetId));
  await db.insert(c).values({ code, kind, targetId, expiresAt: new Date(Date.now() + TTL_MS[kind]) });
}

export const activeTelegramCode = (kind: "GROUP" | "ADMIN", targetId: string | null = null) =>
  db.query.telegramLinkCodes.findFirst({ where: and(ofTarget(kind, targetId), gt(c.expiresAt, new Date())) });

/** Dùng mã (một lần). Trả về null khi mã sai hoặc hết hạn. */
export async function consumeTelegramCode(kind: "GROUP" | "ADMIN", code: string) {
  const [row] = await db.delete(c).where(and(eq(c.kind, kind), eq(c.code, code), gt(c.expiresAt, new Date()))).returning();
  return row ?? null;
}
