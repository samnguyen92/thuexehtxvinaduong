import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getAdminSession, sessionMatchesPassword } from "./session";

export type CurrentAdmin = { id: string; email: string; name: string };

/** Admin đang đăng nhập (hoặc null). Cache trong một request. */
export const getCurrentAdmin = cache(async (): Promise<CurrentAdmin | null> => {
  const session = await getAdminSession();
  if (!session) return null;
  const user = await db.query.users.findFirst({
    where: eq(schema.users.id, session.id),
    columns: { id: true, email: true, name: true, active: true, passwordHash: true },
  });
  if (!user || !user.active || !sessionMatchesPassword(session, user.passwordHash)) return null;
  return { id: user.id, email: user.email, name: user.name };
});

/** Bắt buộc đăng nhập quản trị; chuyển về trang đăng nhập nếu chưa. */
export async function requireAdmin(): Promise<CurrentAdmin> {
  const user = await getCurrentAdmin();
  if (!user) redirect("/admin/login");
  return user;
}
