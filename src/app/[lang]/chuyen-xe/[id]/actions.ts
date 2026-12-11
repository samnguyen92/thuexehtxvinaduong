"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { firstIssue } from "@/lib/action-result";
import { bookEmptyTrip } from "@/lib/empty-trips";
import { normalizePhone } from "@/lib/phone";
import { clientIpHash } from "@/lib/request";
import { isLocale, lp } from "@/i18n/config";
import { tr } from "@/i18n/errors";
import { parseVnLocal } from "@/lib/time";

export type EmptyBookingState = { ok: false; error: string } | undefined;

const Schema = z.object({
  tripId: z.uuid(),
  pickupTime: z.string().transform((v, ctx) => {
    const d = parseVnLocal(v);
    if (!d) ctx.addIssue({ code: "custom", message: "Chọn giờ đón" });
    return d ?? new Date(0);
  }),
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

export async function bookEmpty(_prev: EmptyBookingState, fd: FormData): Promise<EmptyBookingState> {
  const lang = isLocale(fd.get("lang")) ? (fd.get("lang") as "vi" | "en") : "vi";
  if (fd.get("website")) return { ok: false, error: tr("Không gửi được đơn, vui lòng thử lại", lang) };
  const get = (k: string) => String(fd.get(k) ?? "");
  const parsed = Schema.safeParse({
    tripId: get("tripId"),
    pickupTime: get("pickupTime"),
    fullName: get("fullName"),
    phone: get("phone"),
    pickupAddress: get("pickupAddress"),
    dropoffAddress: get("dropoffAddress"),
    passengerCount: get("passengerCount") || "1",
    note: get("note"),
  });
  if (!parsed.success) return { ok: false, error: tr(firstIssue(parsed.error), lang) };
  const res = await bookEmptyTrip({ ...parsed.data, source: "WEB", ipHash: await clientIpHash(), locale: lang });
  if (!res.ok) return { ok: false, error: tr(res.error, lang) };
  redirect(lp(lang, `/don/${res.code}?t=${res.token}&moi=1`));
}
