import "server-only";
import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatVnd } from "./labels";
import { recordPayment, type PaymentOutcome } from "./orders";
import { getSetting } from "./settings";
import { notifyBankUnmatched } from "./zalo/notify";

/** Dữ liệu Sepay gửi về webhook khi có giao dịch. */
export type SepayTransaction = {
  id: number | string;
  gateway?: string;
  transactionDate?: string; // "2026-12-08 14:02:37" giờ VN
  accountNumber?: string;
  code?: string | null;
  content?: string;
  transferType?: "in" | "out";
  transferAmount?: number;
  referenceCode?: string;
  description?: string;
};

/** So khớp header "Authorization: Apikey <key>" với key đã lưu. */
export function checkSepayAuth(header: string | null, apiKey: string) {
  if (!apiKey || !header) return false;
  const m = header.trim().match(/^apikey\s+(.+)$/i);
  if (!m) return false;
  const a = Buffer.from(m[1].trim());
  const b = Buffer.from(apiKey);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Tìm mã đơn (TX + 9 số) trong nội dung chuyển khoản. Ngân hàng hay chèn thêm chữ, dấu chấm, gạch. */
export function findOrderCode(...texts: (string | null | undefined)[]) {
  for (const t of texts) {
    const m = (t ?? "").toUpperCase().match(/TX(\d{9})(?!\d)/);
    if (m) return `TX${m[1]}`;
  }
  return null;
}

/** "2026-12-08 14:02:37" (giờ VN) → Date. */
function parseVnDateTime(s: string | undefined) {
  const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return new Date();
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 7, +m[5], +(m[6] ?? 0)));
}

function outcomeNote(o: PaymentOutcome, amount: number) {
  if (o.cancelled) return `Đơn đã huỷ: cần hoàn ${formatVnd(amount)}`;
  const parts: string[] = [];
  if (o.confirmed) parts.push("Đủ tiền, đã xác nhận đơn");
  if (o.switchedToFull) parts.push("đổi sang thanh toán toàn bộ");
  if (o.shortBy > 0) parts.push(`Còn thiếu ${formatVnd(o.shortBy)}`);
  if (o.excess > 0) parts.push(`Chuyển dư, cần hoàn ${formatVnd(o.excess)}`);
  return parts.join(", ") || "Đã ghi nhận";
}

/** Ghi giao dịch vào đơn có mã khớp. Dùng chung cho webhook và admin gán tay. */
export async function applyToOrder(txId: string, orderCode: string, adminId: string | null) {
  const order = await db.query.orders.findFirst({ where: (o, { eq }) => eq(o.code, orderCode) });
  if (!order) return { ok: false as const, error: `Không có đơn ${orderCode}` };
  const tx = await db.query.bankTransactions.findFirst({ where: (t, { eq }) => eq(t.id, txId) });
  if (!tx) return { ok: false as const, error: "Không tìm thấy giao dịch" };
  if (tx.status === "MATCHED") return { ok: false as const, error: "Giao dịch đã được ghi vào đơn" };

  const res = await recordPayment(
    order.id,
    {
      amount: tx.amount,
      method: "VIETQR",
      reference: `SEPAY:${tx.sepayId}`,
      note: [tx.gateway, tx.referenceCode].filter(Boolean).join(" · ") || null,
    },
    adminId,
  );
  if (!res.ok) {
    await db
      .update(schema.bankTransactions)
      .set({ note: res.error })
      .where(sql`${schema.bankTransactions.id} = ${txId}`);
    return res;
  }
  await db
    .update(schema.bankTransactions)
    .set({ status: "MATCHED", orderId: order.id, note: outcomeNote(res, tx.amount), handledBy: adminId })
    .where(sql`${schema.bankTransactions.id} = ${txId}`);
  return { ok: true as const };
}

/** Xử lý một giao dịch Sepay báo về. Trả "duplicate" nếu đã xử lý (Sepay gửi lại). */
export async function handleSepayTransaction(t: SepayTransaction) {
  if (t.transferType !== "in") return "ignored";
  const amount = Math.round(Number(t.transferAmount ?? 0));
  if (!(amount > 0) || t.id === undefined || t.id === null) return "ignored";

  const content = [t.content, t.description].filter(Boolean).join(" | ");
  const [row] = await db
    .insert(schema.bankTransactions)
    .values({
      sepayId: String(t.id),
      gateway: t.gateway ?? null,
      accountNumber: t.accountNumber ?? null,
      amount,
      content,
      referenceCode: t.referenceCode ?? null,
      transactionAt: parseVnDateTime(t.transactionDate),
      status: "UNMATCHED",
    })
    .onConflictDoNothing({ target: schema.bankTransactions.sepayId })
    .returning({ id: schema.bankTransactions.id });
  if (!row) return "duplicate";

  const code = findOrderCode(t.code, t.content, t.description);
  const res = code ? await applyToOrder(row.id, code, null) : null;
  if (!res?.ok) notifyBankUnmatched(amount, content);
  return res?.ok ? "matched" : "unmatched";
}

export async function sepayApiKey() {
  return (await getSetting("sepay")).apiKey;
}
