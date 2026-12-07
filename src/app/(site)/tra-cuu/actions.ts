"use server";

import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalizePhone } from "@/lib/phone";

export type LookupState = { error: string } | undefined;

/** Tra cứu bằng SĐT (+ mã đơn nếu có). Không có mã → mở đơn gần nhất của SĐT đó. */
export async function lookupOrder(_prev: LookupState, fd: FormData): Promise<LookupState> {
  const phone = normalizePhone(String(fd.get("phone") ?? ""));
  const code = String(fd.get("code") ?? "").trim().toUpperCase();
  if (!phone) return { error: "Số điện thoại không hợp lệ" };
  if (!code) return { error: "Nhập mã đơn (vd TX261208001)" };
  const [row] = await db
    .select({ code: schema.orders.code, token: schema.orders.trackingToken })
    .from(schema.orders)
    .innerJoin(schema.customers, eq(schema.customers.id, schema.orders.customerId))
    .where(and(eq(schema.customers.phone, phone), eq(schema.orders.code, code)))
    .orderBy(desc(schema.orders.createdAt))
    .limit(1);
  if (!row) return { error: "Không tìm thấy đơn khớp mã và số điện thoại" };
  redirect(`/don/${row.code}?t=${row.token}`);
}
