"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { revalidateSite } from "@/lib/revalidate";
import { setReviewStatus } from "@/lib/reviews";

export async function moderateReview(id: string, status: "PUBLISHED" | "HIDDEN", seenAt: string): Promise<ActionResult> {
  await requireAdmin();
  const res = await setReviewStatus(z.uuid().parse(id), z.enum(["PUBLISHED", "HIDDEN"]).parse(status), z.string().parse(seenAt));
  if (!res.ok) return res;
  revalidatePath("/admin", "layout");
  revalidateSite();
  return { ok: true, message: status === "PUBLISHED" ? "Đã đăng nhận xét lên website" : "Đã ẩn nhận xét" };
}
