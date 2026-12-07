import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getAdminSessionId } from "./session";

export type CurrentAdmin = { id: string; email: string; name: string };

/** Admin đang đăng nhập (hoặc null). Cache trong một request. */
export const getCurrentAdmin = cache(async (): Promise<CurrentAdmin | null> => {
  const userId = await getAdminSessionId();
  if (!userId) return null;
  const user = await db.query.users.findFirst({
    where: eq(schema.users.id, userId),
    columns: { id: true, email: true, name: true, active: true },
  });
  if (!user || !user.active) return null;
  return { id: user.id, email: user.email, name: user.name };
});

/** Bắt buộc đăng nhập quản trị; chuyển về trang đăng nhập nếu chưa. */
export async function requireAdmin(): Promise<CurrentAdmin> {
  const user = await getCurrentAdmin();
  if (!user) redirect("/admin/login");
  return user;
}
