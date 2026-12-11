"use server";

import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalizePhone } from "@/lib/phone";
import { isLocale, lp } from "@/i18n/config";
import { tr } from "@/i18n/errors";

export type LookupState = { error: string } | undefined;

/** Tra cứu bằng SĐT (+ mã đơn nếu có). Không có mã → mở đơn gần nhất của SĐT đó. */
export async function lookupOrder(_prev: LookupState, fd: FormData): Promise<LookupState> {
  const lang = isLocale(fd.get("lang")) ? (fd.get("lang") as "vi" | "en") : "vi";
  const phone = normalizePhone(String(fd.get("phone") ?? ""));
  const code = String(fd.get("code") ?? "").trim().toUpperCase();
  if (!phone) return { error: tr("Số điện thoại không hợp lệ", lang) };
  if (!code) return { error: tr("Nhập mã đơn (vd TX261208001)", lang) };
  const [row] = await db
    .select({ code: schema.orders.code, token: schema.orders.trackingToken })
    .from(schema.orders)
    .innerJoin(schema.customers, eq(schema.customers.id, schema.orders.customerId))
    .where(and(eq(schema.customers.phone, phone), eq(schema.orders.code, code)))
    .orderBy(desc(schema.orders.createdAt))
    .limit(1);
  if (!row) return { error: tr("Không tìm thấy đơn khớp mã và số điện thoại", lang) };
  redirect(lp(lang, `/don/${row.code}?t=${row.token}`));
}
