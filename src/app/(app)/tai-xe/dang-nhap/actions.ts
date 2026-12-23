"use server";

import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, schema } from "@/db";
import { normalizePhone } from "@/lib/phone";
import { createDriverSession, deleteSession } from "@/lib/session";

const DUMMY_HASH = bcrypt.hashSync("000000", 10);
const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

export type DriverLoginState = { error?: string; phone?: string } | undefined;

export async function driverLogin(_prev: DriverLoginState, fd: FormData): Promise<DriverLoginState> {
  const rawPhone = String(fd.get("phone") ?? "");
  const pin = String(fd.get("pin") ?? "");
  const phone = normalizePhone(rawPhone);
  if (!phone || !/^\d{6}$/.test(pin)) return { error: "Nhập số điện thoại và mã 6 số", phone: rawPhone };

  const driver = await db.query.drivers.findFirst({ where: eq(schema.drivers.phone, phone) });
  if (driver?.pinLockedUntil && driver.pinLockedUntil > new Date()) {
    return { error: `Nhập sai nhiều lần. Thử lại sau ${LOCK_MINUTES} phút hoặc liên hệ admin.`, phone: rawPhone };
  }
  const ok = await bcrypt.compare(pin, driver?.pinHash ?? DUMMY_HASH);
  if (!driver || !driver.pinHash || !ok) {
    if (driver) {
      await db
        .update(schema.drivers)
        .set({
          pinFailures: sql`${schema.drivers.pinFailures} + 1`,
          pinLockedUntil: sql`case when ${schema.drivers.pinFailures} + 1 >= ${MAX_FAILURES} then now() + make_interval(mins => ${LOCK_MINUTES}) else null end`,
        })
        .where(eq(schema.drivers.id, driver.id));
    }
    return { error: "Số điện thoại hoặc mã không đúng", phone: rawPhone };
  }
  if (driver.status !== "ACTIVE") return { error: "Tài khoản đang tạm khoá, liên hệ admin HTX", phone: rawPhone };

  await db.update(schema.drivers).set({ pinFailures: 0, pinLockedUntil: null }).where(eq(schema.drivers.id, driver.id));
  await createDriverSession(driver.id);
  // Mở từ link một đơn: đăng nhập xong tới đúng đơn đó.
  const order = String(fd.get("order") ?? "");
  redirect(/^TX\d{9,}$/.test(order) ? `/tai-xe#${order}` : "/tai-xe");
}

export async function driverLogout() {
  await deleteSession("driver");
  redirect("/tai-xe/dang-nhap");
}
