"use server";

import { revalidatePath } from "next/cache";
import { revalidateSite } from "@/lib/revalidate";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { type ActionResult, firstIssue } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { VEHICLE_TYPES } from "@/lib/labels";

function done(message: string): ActionResult {
  revalidatePath("/admin/bang-gia");
  revalidateSite();
  return { ok: true, message };
}

/** "Phan Thiết – Mũi Né" → "PHAN_THIET_MUI_NE" */
function zoneCode(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

const ZoneSchema = z.object({
  name: z.string().trim().min(2, "Nhập tên vùng"),
  province: z.string().trim(),
});

export async function addZone(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = ZoneSchema.safeParse({ name: fd.get("name"), province: fd.get("province") ?? "" });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const code = zoneCode(parsed.data.name);
  if (!code) return { ok: false, error: "Tên vùng không hợp lệ" };
  const [row] = await db
    .insert(schema.zones)
    .values({ code, name: parsed.data.name, province: parsed.data.province || null, sortOrder: 100 })
    .onConflictDoNothing()
    .returning({ id: schema.zones.id });
  if (!row) return { ok: false, error: "Vùng này đã có" };
  return done("Đã thêm vùng");
}

/** Tên tiếng Anh (trang /en) và địa chỉ đón/trả mặc định của một vùng. */
export async function saveZoneInfo(id: string, info: { nameEn: string; address: string }): Promise<ActionResult> {
  await requireAdmin();
  const address = z.string().trim().max(300).parse(info.address);
  const nameEn = z.string().trim().max(100).parse(info.nameEn);
  if (address && address.length < 5) return { ok: false, error: "Địa chỉ quá ngắn" };
  await db
    .update(schema.zones)
    .set({ defaultAddress: address || null, nameEn: nameEn || null })
    .where(eq(schema.zones.id, z.uuid().parse(id)));
  revalidateSite();
  return done("Đã lưu vùng");
}

export async function toggleZone(id: string, active: boolean): Promise<ActionResult> {
  await requireAdmin();
  await db.update(schema.zones).set({ active }).where(eq(schema.zones.id, z.uuid().parse(id)));
  return done(active ? "Đã mở vùng" : "Đã ẩn vùng");
}

const price = z
  .string()
  .trim()
  .transform((v) => (v ? Number(v.replace(/\D/g, "")) : null))
  .refine((v) => v === null || (v >= 50_000 && v <= 50_000_000), "Giá phải từ 50.000đ đến 50.000.000đ");
const optionalInt = z
  .string()
  .trim()
  .transform((v) => (v ? Number(v) : null))
  .refine((v) => v === null || (Number.isInteger(v) && v > 0), "Số km / phút phải là số nguyên dương");

const RouteSchema = z
  .object({
    originZoneId: z.uuid("Chọn điểm đi"),
    destinationZoneId: z.uuid("Chọn điểm đến"),
    distanceKm: optionalInt,
    durationMinutes: optionalInt,
    prices: z.array(price),
    bothWays: z.boolean(),
  })
  .refine((v) => v.originZoneId !== v.destinationZoneId, "Điểm đi và điểm đến phải khác nhau")
  .refine((v) => v.prices.some((p) => p !== null), "Nhập giá cho ít nhất một hạng xe");

/**
 * Lưu giá một tuyến (có hướng) cho các hạng xe đang mở. Ô giá bỏ trống = hạng xe đó không chạy tuyến này.
 * bothWays: ghi cùng giá cho chiều ngược lại.
 */
export async function saveRoute(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const get = (k: string) => String(fd.get(k) ?? "");
  const parsed = RouteSchema.safeParse({
    originZoneId: get("originZoneId"),
    destinationZoneId: get("destinationZoneId"),
    distanceKm: get("distanceKm"),
    durationMinutes: get("durationMinutes"),
    prices: VEHICLE_TYPES.map((t) => get(`price_${t}`)),
    bothWays: fd.get("bothWays") === "on",
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const r = parsed.data;

  const directions: [string, string][] = [[r.originZoneId, r.destinationZoneId]];
  if (r.bothWays) directions.push([r.destinationZoneId, r.originZoneId]);

  await db.transaction(async (tx) => {
    for (const [o, d] of directions) {
      for (const [i, vehicleType] of VEHICLE_TYPES.entries()) {
        const basePrice = r.prices[i];
        const where = and(
          eq(schema.routePrices.originZoneId, o),
          eq(schema.routePrices.destinationZoneId, d),
          eq(schema.routePrices.vehicleType, vehicleType),
        );
        if (basePrice === null) {
          await tx.update(schema.routePrices).set({ active: false }).where(where);
          continue;
        }
        await tx
          .insert(schema.routePrices)
          .values({
            originZoneId: o,
            destinationZoneId: d,
            vehicleType,
            basePrice,
            distanceKm: r.distanceKm,
            durationMinutes: r.durationMinutes,
          })
          .onConflictDoUpdate({
            target: [schema.routePrices.originZoneId, schema.routePrices.destinationZoneId, schema.routePrices.vehicleType],
            set: { basePrice, distanceKm: r.distanceKm, durationMinutes: r.durationMinutes, active: true },
          });
      }
    }
  });
  return done(r.bothWays ? "Đã lưu giá cả hai chiều" : "Đã lưu giá");
}

export async function deleteRoute(originZoneId: string, destinationZoneId: string): Promise<ActionResult> {
  await requireAdmin();
  await db
    .delete(schema.routePrices)
    .where(
      and(
        eq(schema.routePrices.originZoneId, z.uuid().parse(originZoneId)),
        eq(schema.routePrices.destinationZoneId, z.uuid().parse(destinationZoneId)),
      ),
    );
  return done("Đã xoá tuyến");
}
