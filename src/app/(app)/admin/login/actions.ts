"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db, schema } from "@/db";
import { createAdminSession, deleteSession } from "@/lib/session";

// Hash giả để vẫn tốn thời gian so sánh khi email không tồn tại.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export type LoginState = { error?: string; email?: string } | undefined;

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Email không hợp lệ")),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const parsed = LoginSchema.safeParse({ email, password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, email };

  const user = await db.query.users.findFirst({ where: eq(schema.users.email, parsed.data.email) });
  const ok = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) return { error: "Email hoặc mật khẩu không đúng", email };
  if (!user.active) return { error: "Tài khoản đã bị khoá", email };

  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, user.id));
  await createAdminSession(user.id, user.passwordHash);
  redirect("/admin");
}

export async function logout() {
  await deleteSession("admin");
  redirect("/admin/login");
}
