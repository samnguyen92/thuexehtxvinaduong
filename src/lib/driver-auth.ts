import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getDriverSessionId } from "./session";

/** Tài xế đang đăng nhập và còn hoạt động (hoặc null). */
export const getCurrentDriver = cache(async () => {
  const id = await getDriverSessionId();
  if (!id) return null;
  const driver = await db.query.drivers.findFirst({
    where: eq(schema.drivers.id, id),
    columns: { id: true, fullName: true, phone: true, status: true, zaloUserId: true, telegramUserId: true },
  });
  return driver && driver.status === "ACTIVE" ? driver : null;
});

export async function requireDriver() {
  const driver = await getCurrentDriver();
  if (!driver) redirect("/tai-xe/dang-nhap");
  return driver;
}
