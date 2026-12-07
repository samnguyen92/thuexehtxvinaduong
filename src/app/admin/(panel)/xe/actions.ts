"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { type ActionResult, firstIssue } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";

const optionalText = z
  .string()
  .trim()
  .transform((v) => v || null);

const VehicleSchema = z.object({
  id: z.uuid().optional(),
  licensePlate: z
    .string()
    .trim()
    .toUpperCase()
    .min(5, "Nhập biển số xe"),
  vehicleType: z.enum(schema.vehicleType.enumValues),
  model: optionalText,
  color: optionalText,
  year: z
    .string()
    .trim()
    .transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1990 && v <= 2100), "Năm sản xuất không hợp lệ"),
  badgeNumber: optionalText,
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  note: optionalText,
});

export async function saveVehicle(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const get = (k: string) => String(fd.get(k) ?? "");
  const parsed = VehicleSchema.safeParse({
    id: get("id") || undefined,
    licensePlate: get("licensePlate"),
    vehicleType: get("vehicleType"),
    model: get("model"),
    color: get("color"),
    year: get("year"),
    badgeNumber: get("badgeNumber"),
    status: get("status") || "ACTIVE",
    note: get("note"),
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, ...values } = parsed.data;

  const dup = await db.query.vehicles.findFirst({
    where: id
      ? and(eq(schema.vehicles.licensePlate, values.licensePlate), ne(schema.vehicles.id, id))
      : eq(schema.vehicles.licensePlate, values.licensePlate),
    columns: { id: true },
  });
  if (dup) return { ok: false, error: "Biển số này đã có trong danh sách" };

  if (id) await db.update(schema.vehicles).set(values).where(eq(schema.vehicles.id, id));
  else await db.insert(schema.vehicles).values(values);
  revalidatePath("/admin/xe");
  return { ok: true, message: id ? "Đã lưu xe" : "Đã thêm xe" };
}
