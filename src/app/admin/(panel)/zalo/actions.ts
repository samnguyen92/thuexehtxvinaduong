"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { createPkce, getZalo, oauthState, permissionUrl, updateZalo } from "@/lib/zalo/client";
import { deliver } from "@/lib/zalo/notify";

const TOKENS_CLEARED = { accessToken: "", refreshToken: "", accessTokenExpiresAt: 0, oaId: "", oaName: "" };

export async function saveZaloApp(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const get = (k: string) => String(fd.get(k) ?? "").trim();
  const appId = get("appId");
  if (!/^\d{6,25}$/.test(appId)) return { ok: false, error: "App ID của Zalo là một dãy số" };
  const cur = await getZalo();
  const appSecret = get("appSecret") || cur.appSecret;
  if (appSecret.length < 10) return { ok: false, error: "Vui lòng nhập Secret Key của ứng dụng" };
  // Cho phép dán cả thẻ <meta ... content="..."> Zalo cung cấp.
  const rawVerification = get("siteVerification");
  const siteVerification = rawVerification.match(/content="([^"]+)"/)?.[1] ?? rawVerification;

  await updateZalo({
    appId,
    appSecret,
    oaSecretKey: get("oaSecretKey") || cur.oaSecretKey,
    siteVerification,
    // Đổi sang ứng dụng khác: token cũ không còn dùng được.
    ...(cur.appId && cur.appId !== appId ? TOKENS_CLEARED : {}),
  });
  // Thẻ meta xác thực tên miền nằm ở layout trang công khai.
  revalidatePath("/", "layout");
  return { ok: true, message: "Đã lưu cấu hình ứng dụng Zalo" };
}

export async function connectZalo() {
  await requireAdmin();
  const z = await getZalo();
  if (!z.appId || !z.appSecret) redirect("/admin/zalo?error=" + encodeURIComponent("Nhập App ID và Secret Key trước"));
  const { verifier, challenge } = createPkce();
  await updateZalo({ pendingCodeVerifier: verifier });
  redirect(permissionUrl(z, `${process.env.APP_URL}/api/zalo/callback`, challenge, oauthState(verifier)));
}

export async function disconnectZalo() {
  await requireAdmin();
  await updateZalo(TOKENS_CLEARED);
  revalidatePath("/admin/zalo");
}

export async function sendTestToMe(): Promise<ActionResult> {
  const admin = await requireAdmin();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, admin.id), columns: { zaloUserId: true } });
  if (!user?.zaloUserId) return { ok: false, error: "Tài khoản của bạn chưa liên kết Zalo" };
  const ok = await deliver(
    { type: "ADMIN", id: admin.id, zaloUserId: user.zaloUserId },
    "reply",
    "Tin thử từ hệ thống đặt xe: kết nối Zalo OA hoạt động bình thường.",
  );
  revalidatePath("/admin/zalo");
  return ok ? { ok: true, message: "Đã gửi tin thử, kiểm tra Zalo của bạn" } : { ok: false, error: "Gửi không được, xem nhật ký bên dưới" };
}

export async function unlinkMyZalo() {
  const admin = await requireAdmin();
  await db.update(schema.users).set({ zaloUserId: null }).where(eq(schema.users.id, admin.id));
  revalidatePath("/admin/zalo");
}
