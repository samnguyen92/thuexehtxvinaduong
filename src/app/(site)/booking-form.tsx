"use client";

import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { useActionState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpDown, Clock, Loader2, Minus, Plus, TriangleAlert, Users } from "lucide-react";
import { DateTimePicker } from "@/components/date-time-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { VehicleType } from "@/db/schema";
import { VEHICLE_LABELS, VEHICLE_SEATS, VEHICLE_TYPES, formatVnd } from "@/lib/labels";
import { minOfferPrice } from "@/lib/pricing";
import type { BookingRoute, BookingZone } from "@/lib/site";
import { formatDateTime, formatDuration, parseVnLocal, toVnLocal } from "@/lib/time";
import { cn } from "@/lib/utils";
import { bookTrip } from "./actions";

const STEP = 50_000;

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={pending}>
      {pending && <Loader2 className="animate-spin" />}
      Gửi yêu cầu đặt xe
    </Button>
  );
}

export function BookingForm({
  zones,
  routes,
  maxDiscount,
  minLeadHours,
  feePercent,
}: {
  zones: BookingZone[];
  routes: BookingRoute[];
  maxDiscount: number;
  minLeadHours: number;
  feePercent: number;
}) {
  const [state, action] = useActionState(bookTrip, undefined);
  const [step, setStep] = useState<1 | 2>(1);
  const hcm = zones[0]?.id ?? "";
  const [origin, setOrigin] = useState(hcm);
  const [destination, setDestination] = useState("");
  const [vehicle, setVehicle] = useState<VehicleType>("7_SEAT");
  const [pickupTime, setPickupTime] = useState("");
  const [offer, setOffer] = useState<number | null>(null);
  // Ô giá khách gõ trực tiếp (chỉ chữ số); null = đang không gõ, hiện giá hiện tại.
  const [offerText, setOfferText] = useState<string | null>(null);
  const [timeError, setTimeError] = useState("");


  const destinations = useMemo(() => {
    const ids = new Set(routes.filter((r) => r.originZoneId === origin).map((r) => r.destinationZoneId));
    return zones.filter((z) => ids.has(z.id));
  }, [routes, zones, origin]);

  const priceOf = (t: VehicleType) =>
    routes.find((r) => r.originZoneId === origin && r.destinationZoneId === destination && r.vehicleType === t);
  const route = priceOf(vehicle);
  const reference = route?.basePrice ?? 0;
  const min = route ? minOfferPrice(reference, maxDiscount) : 0;
  const price = offer ?? reference;
  const discount = reference - price;
  const typed = offerText === null ? null : Number(offerText || 0);
  const offerError =
    typed !== null && route && (typed < min || typed > reference)
      ? typed < min
        ? `Giá thấp nhất ${formatVnd(min)}`
        : `Giá cao nhất ${formatVnd(reference)}`
      : "";

  /** Khách gõ xong giá: làm tròn 10.000đ, giữ trong khung [thấp nhất, tham khảo]. */
  function commitOffer() {
    if (typed === null || !route) return;
    const rounded = Math.round(typed / 10_000) * 10_000;
    setOffer(Math.min(reference, Math.max(min, rounded)));
    setOfferText(null);
  }
  const zoneName = (id: string) => zones.find((z) => z.id === id)?.name ?? "";
  const defaultAddress = (id: string) => {
    const z = zones.find((x) => x.id === id);
    return z ? (z.defaultAddress ?? `Trung tâm ${z.name}`) : "";
  };

  function pickRoute(o: string, d: string) {
    setOrigin(o);
    const ok = routes.some((r) => r.originZoneId === o && r.destinationZoneId === d);
    setDestination(ok ? d : "");
    setOffer(null);
    setOfferText(null);
  }

  const step1Ready = Boolean(route && pickupTime && !offerError);

  // Kiểm tra giờ đón trước khi sang bước 2. Không dùng thuộc tính `min` của ô ngày giờ:
  // bước 1 bị ẩn khi gửi, trình duyệt chặn gửi mà không báo gì nếu giờ sớm hơn `min`.
  function goToStep2() {
    const at = parseVnLocal(pickupTime);
    commitOffer();
    if (!at) {
      setTimeError("Chọn ngày và giờ đón");
      return;
    }
    const earliest = new Date(Date.now() + minLeadHours * 3600_000);
    if (at < earliest) {
      setTimeError(`Cần đặt trước ít nhất ${minLeadHours} giờ: chọn giờ đón từ ${formatDateTime(earliest)} trở đi.`);
      return;
    }
    setTimeError("");
    setStep(2);
  }

  return (
    <form action={action} className="grid gap-5">
      {/* Giữ toàn bộ dữ liệu bước 1 khi sang bước 2 */}
      <input type="hidden" name="originZoneId" value={origin} />
      <input type="hidden" name="destinationZoneId" value={destination} />
      <input type="hidden" name="vehicleType" value={vehicle} />
      <input type="hidden" name="pickupTime" value={pickupTime} />
      <input type="hidden" name="offeredPrice" value={price} />

      <div className={cn("grid gap-5", step !== 1 && "hidden")}>
        <div className="relative grid gap-2">
          <div className="grid gap-1.5">
            <Label htmlFor="origin">Điểm đi</Label>
            <NativeSelect id="origin" value={origin} onChange={(e) => pickRoute(e.target.value, destination)} className="h-11 text-base">
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="destination">Điểm đến</Label>
            <NativeSelect
              id="destination"
              value={destination}
              onChange={(e) => pickRoute(origin, e.target.value)}
              className="h-11 text-base"
            >
              <option value="">Chọn điểm đến</option>
              {destinations.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="absolute top-[3.1rem] right-10 z-10 rounded-full bg-background"
            disabled={!destination}
            onClick={() => pickRoute(destination, origin)}
            aria-label="Đổi chiều đi – đến"
          >
            <ArrowUpDown />
          </Button>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="pickupTime">Ngày giờ đón</Label>
          <DateTimePicker
            id="pickupTime"
            value={pickupTime}
            onChange={(v) => {
              setPickupTime(v);
              setTimeError("");
            }}
            minDate={toVnLocal(new Date()).slice(0, 10)}
            invalid={Boolean(timeError)}
          />
          {timeError ? (
            <p role="alert" className="text-xs text-destructive">
              {timeError}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">Đặt trước ít nhất {minLeadHours} giờ.</p>
          )}
        </div>

        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Hạng xe</legend>
          <div className="grid grid-cols-2 gap-2">
            {VEHICLE_TYPES.map((t) => {
              const r = priceOf(t);
              const unavailable = Boolean(destination) && !r;
              return (
                <label
                  key={t}
                  className={cn(
                    "flex cursor-pointer flex-col rounded-lg border bg-background p-2.5 text-sm transition-colors has-checked:border-primary has-checked:bg-primary/5 has-checked:ring-1 has-checked:ring-primary",
                    unavailable && "cursor-not-allowed opacity-50",
                  )}
                >
                  <input
                    type="radio"
                    name="vehicle-choice"
                    value={t}
                    checked={vehicle === t}
                    disabled={unavailable}
                    onChange={() => {
                      setVehicle(t);
                      setOffer(null);
                      setOfferText(null);
                    }}
                    className="sr-only"
                  />
                  <span className="font-medium">{VEHICLE_LABELS[t]}</span>
                  <span className="mt-0.5 text-xs text-muted-foreground">
                    {r ? formatVnd(r.basePrice) : unavailable ? "Chưa chạy" : `${VEHICLE_SEATS[t]} chỗ`}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {route && (
          <div className="grid gap-3 rounded-xl bg-brand-black p-4 text-white">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm text-white/70">Giá tham khảo trọn gói</span>
              <span className={cn("font-medium tabular-nums", discount > 0 && "text-white/50 line-through")}>
                {formatVnd(reference)}
              </span>
            </div>
            {route.durationMinutes && (
              <p className="flex items-center gap-1.5 text-xs text-white/60">
                <Clock className="size-3.5" />
                {route.distanceKm ? `${route.distanceKm} km · ` : ""}khoảng {formatDuration(route.durationMinutes)}
              </p>
            )}
            <div>
              <label htmlFor="offer" className="text-sm text-white/70">
                Giá bạn muốn trả <span className="text-white/50">(gõ số hoặc bấm − +)</span>
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="size-11"
                  disabled={price - STEP < min}
                  onClick={() => {
                    setOffer(Math.max(min, price - STEP));
                    setOfferText(null);
                  }}
                  aria-label="Giảm 50.000đ"
                >
                  <Minus />
                </Button>
                <div className="relative flex-1">
                  <input
                    id="offer"
                    inputMode="numeric"
                    autoComplete="off"
                    value={offerText === null ? price.toLocaleString("vi-VN") : Number(offerText || 0).toLocaleString("vi-VN")}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setOfferText(e.target.value.replace(/\D/g, "").slice(0, 9))}
                    onBlur={commitOffer}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitOffer();
                      }
                    }}
                    aria-invalid={offerError ? true : undefined}
                    className="h-11 w-full rounded-lg border border-white/20 bg-white/10 pr-7 text-center font-heading text-2xl font-bold tabular-nums text-white outline-none focus:border-primary aria-invalid:border-red-400"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-white/60">đ</span>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="size-11"
                  disabled={price >= reference}
                  onClick={() => {
                    setOffer(Math.min(reference, price + STEP));
                    setOfferText(null);
                  }}
                  aria-label="Tăng 50.000đ"
                >
                  <Plus />
                </Button>
              </div>
              <p className={cn("mt-1.5 text-center text-xs", offerError ? "text-red-300" : "text-white/60")}>
                {offerError || `Trả giá thấp nhất ${formatVnd(min)}`} · đã gồm phí cầu đường, xăng, tài xế
              </p>
            </div>
            {discount > 0 && (
              <p className="flex gap-2 rounded-lg bg-amber-400/15 p-2.5 text-xs text-amber-100">
                <TriangleAlert className="size-4 shrink-0 text-amber-300" />
                Giá thấp hơn tham khảo {formatVnd(discount)} có thể lâu mới có tài xế nhận, hoặc không có. Nếu chờ lâu,
                bạn có thể tăng giá ngay trên trang theo dõi đơn.
              </p>
            )}
          </div>
        )}

        <Button type="button" size="lg" className="h-12 text-base" disabled={!step1Ready} onClick={goToStep2}>
          {destination ? (pickupTime ? "Tiếp tục" : "Chọn ngày giờ đón") : "Chọn điểm đến"}
        </Button>
      </div>

      <div className={cn("grid gap-4", step !== 2 && "hidden")}>
        <button
          type="button"
          onClick={() => setStep(1)}
          className="flex items-center gap-1.5 justify-self-start text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          {route && `${zoneName(origin)} → ${zoneName(destination)} · ${formatVnd(price)}`}
        </button>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 grid gap-1.5 sm:col-span-1">
            <Label htmlFor="fullName">Họ tên</Label>
            <Input id="fullName" name="fullName" autoComplete="name" required className="h-11 text-base" />
          </div>
          <div className="col-span-2 grid gap-1.5 sm:col-span-1">
            <Label htmlFor="phone">Số điện thoại (Zalo)</Label>
            <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required className="h-11 text-base" />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pickupAddress">Địa chỉ đón</Label>
          <Input
            key={`p-${origin}`}
            id="pickupAddress"
            name="pickupAddress"
            defaultValue={defaultAddress(origin)}
            onFocus={(e) => e.target.select()}
            placeholder={`Số nhà, đường ở ${zoneName(origin)}`}
            required
            className="h-11 text-base"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="dropoffAddress">Địa chỉ trả</Label>
          <Input
            key={`d-${destination}`}
            id="dropoffAddress"
            name="dropoffAddress"
            defaultValue={defaultAddress(destination)}
            onFocus={(e) => e.target.select()}
            placeholder={`Khách sạn, số nhà, đường ở ${zoneName(destination)}`}
            required
            className="h-11 text-base"
          />
          <p className="text-xs text-muted-foreground">
            Đã điền sẵn địa chỉ mặc định. Muốn đón/trả tận nơi thì sửa lại, hoặc giữ nguyên để tài xế gọi hẹn điểm cụ thể.
          </p>
        </div>
        <div className="grid grid-cols-[8rem_1fr] gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="passengerCount" className="flex items-center gap-1">
              <Users className="size-3.5" /> Số khách
            </Label>
            <NativeSelect id="passengerCount" name="passengerCount" defaultValue="1" className="h-11 text-base">
              {Array.from({ length: VEHICLE_SEATS[vehicle] }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="note">Ghi chú</Label>
            <Textarea id="note" name="note" rows={1} placeholder="Hành lý, trẻ em, điểm dừng..." className="min-h-11 text-base" />
          </div>
        </div>
        {/* Bẫy bot */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

        <div className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          Đặt xe chưa mất tiền. Khi có tài xế nhận, bạn chọn <b>cọc {feePercent}%</b> hoặc <b>thanh toán toàn bộ</b> qua
          VietQR để giữ chuyến, rồi nhận hợp đồng vận chuyển điện tử. Xem{" "}
          <Link href="/chinh-sach" className="underline" target="_blank">
            chính sách huỷ chuyến
          </Link>
          .
        </div>
        {state && !state.ok && (
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {state.error}
          </p>
        )}
        <SubmitButton />
      </div>
    </form>
  );
}
