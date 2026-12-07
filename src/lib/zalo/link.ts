import "server-only";
import { randomInt } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ZaloTarget } from "@/db/schema";

// Bỏ các ký tự dễ nhầm: 0/O, 1/I/L.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomCode() {
  for (;;) {
    const c = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    // Có cả chữ và số để không trùng với một từ người dùng gõ bình thường.
    if (/\d/.test(c) && /[A-Z]/.test(c)) return c;
  }
}

/** Mã liên kết cố định cho một đơn / tài xế / admin (tạo lần đầu khi cần). */
export async function ensureLinkCode(targetType: ZaloTarget, targetId: string) {
  const where = and(eq(schema.zaloLinkCodes.targetType, targetType), eq(schema.zaloLinkCodes.targetId, targetId));
  const existing = await db.query.zaloLinkCodes.findFirst({ where });
  if (existing) return existing.code;
  for (let i = 0; i < 5; i++) {
    const [row] = await db
      .insert(schema.zaloLinkCodes)
      .values({ code: randomCode(), targetType, targetId })
      .onConflictDoNothing()
      .returning({ code: schema.zaloLinkCodes.code });
    if (row) return row.code;
    // Trùng mục tiêu (hai lần mở trang cùng lúc) → lấy mã đã có; trùng mã → thử mã khác.
    const again = await db.query.zaloLinkCodes.findFirst({ where });
    if (again) return again.code;
  }
  throw new Error("Không tạo được mã liên kết Zalo");
}

/** Tìm mã liên kết trong tin nhắn người dùng gửi vào OA. */
export async function findLinkCode(text: string) {
  const tokens = text.toUpperCase().match(/\b[A-Z0-9]{6}\b/g) ?? [];
  const candidates = tokens.filter((t) => /\d/.test(t) && /[A-Z]/.test(t) && [...t].every((ch) => ALPHABET.includes(ch)));
  for (const code of candidates) {
    const row = await db.query.zaloLinkCodes.findFirst({ where: eq(schema.zaloLinkCodes.code, code) });
    if (row) return row;
  }
  return null;
}
