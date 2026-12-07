"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { schema } from "@/db";
import { firstIssue } from "@/lib/action-result";
import { createOrder } from "@/lib/orders";
import { normalizePhone } from "@/lib/phone";
import { clientIpHash } from "@/lib/request";
import { parseVnLocal } from "@/lib/time";

export type BookingState = { ok: false; error: string } | undefined;

const BookingSchema = z.object({
  originZoneId: z.uuid("Chọn điểm đi"),
  destinationZoneId: z.uuid("Chọn điểm đến"),
  vehicleType: z.enum(schema.vehicleType.enumValues, "Chọn hạng xe"),
  pickupTime: z.string().transform((v, ctx) => {
    const d = parseVnLocal(v);
    if (!d) ctx.addIssue({ code: "custom", message: "Chọn ngày giờ đón" });
    return d ?? new Date(0);
  }),
  offeredPrice: z.coerce.number().int("Giá không hợp lệ").positive("Giá không hợp lệ"),
  fullName: z.string().trim().min(2, "Nhập họ tên").max(100),
  phone: z.string().transform((v, ctx) => {
    const p = normalizePhone(v);
    if (!p) ctx.addIssue({ code: "custom", message: "Số điện thoại không hợp lệ" });
    return p ?? "";
  }),
  pickupAddress: z.string().trim().min(5, "Nhập địa chỉ đón cụ thể").max(300),
  dropoffAddress: z.string().trim().min(5, "Nhập địa chỉ trả cụ thể").max(300),
  passengerCount: z.coerce.number().int().min(1, "Số khách không hợp lệ").max(9),
  note: z
    .string()
    .trim()
    .max(500)
    .transform((v) => v || null),
});

export async function bookTrip(_prev: BookingState, fd: FormData): Promise<BookingState> {
  // Ô ẩn: người thật không thấy, bot điền vào → bỏ qua lặng lẽ.
  if (fd.get("website")) return { ok: false, error: "Không gửi được đơn, vui lòng thử lại" };
  const get = (k: string) => String(fd.get(k) ?? "");
  const parsed = BookingSchema.safeParse({
    originZoneId: get("originZoneId"),
    destinationZoneId: get("destinationZoneId"),
    vehicleType: get("vehicleType"),
    pickupTime: get("pickupTime"),
    offeredPrice: get("offeredPrice"),
    fullName: get("fullName"),
    phone: get("phone"),
    pickupAddress: get("pickupAddress"),
    dropoffAddress: get("dropoffAddress"),
    passengerCount: get("passengerCount") || "1",
    note: get("note"),
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const res = await createOrder({ ...parsed.data, source: "WEB", ipHash: await clientIpHash() });
  if (!res.ok) return res;
  redirect(`/don/${res.code}?t=${res.token}&moi=1`);
}
