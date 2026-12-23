"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { useActionState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpDown, Clock, Loader2, Minus, Plus, TriangleAlert, Users } from "lucide-react";
import { PICK_ROUTE_EVENT, type PickRoute } from "@/components/site/book-route-link";
import { DateTimePicker } from "@/components/date-time-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { VehicleType } from "@/db/schema";
import { lp, zoneName as zoneLabel } from "@/i18n/config";
import { useLang, useT } from "@/i18n/client";
import { VEHICLE_SEATS, VEHICLE_TYPES, formatVnd } from "@/lib/labels";
import { OFFER_STEP, minOfferPrice, returnLegPrice, returnWindow, type ReturnOffer } from "@/lib/pricing";
import { telHref } from "@/lib/phone";
import type { BookingRoute, BookingZone } from "@/lib/site";
import { formatDateTime, formatDuration, nowMs, parseVnLocal, toVnLocal } from "@/lib/time";
import { cn } from "@/lib/utils";
import { bookTrip } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  const t = useT();
  return (
    <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={pending}>
      {pending && <Loader2 className="animate-spin" />}
      {t.booking.submit}
    </Button>
  );
}

export function BookingForm({
  zones,
  routes,
  maxDiscount,
  minLeadHours,
  feePercent,
  deposit,
  returnOffer,
  hotline,
  initial,
  initialVehicle = "7_SEAT",
}: {
  zones: BookingZone[];
  routes: BookingRoute[];
  /** 0 = không cho trả giá. */
  maxDiscount: number;
  minLeadHours: number;
  feePercent: number;
  /** Khách có phải đặt cọc không. */
  deposit: boolean;
  /** null = không nhận đặt khứ hồi. */
  returnOffer: ReturnOffer | null;
  /** Để mời gọi khi khách cần khứ hồi. Trống thì dẫn sang trang liên hệ. */
  hotline: string;
  /** Tuyến điền sẵn (trang tuyến). */
  initial?: PickRoute;
  initialVehicle?: VehicleType;
}) {
  const [state, action] = useActionState(bookTrip, undefined);
  const lang = useLang();
  const t = useT();
  const b = t.booking;
  const [step, setStep] = useState<1 | 2>(1);
  const hcm = zones[0]?.id ?? "";
  const [origin, setOrigin] = useState(initial?.origin ?? hcm);
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [vehicle, setVehicle] = useState<VehicleType>(initialVehicle);
  const [pickupTime, setPickupTime] = useState("");
  const [offer, setOffer] = useState<number | null>(null);
  // Ô giá khách gõ trực tiếp (chỉ chữ số); null = đang không gõ, hiện giá hiện tại.
  const [offerText, setOfferText] = useState<string | null>(null);
  const [timeError, setTimeError] = useState("");
  const [wantReturn, setWantReturn] = useState(false);
  const [returnTime, setReturnTime] = useState("");
  const [returnError, setReturnError] = useState("");

  // Bấm "Đặt xe" ở bảng giá: điền sẵn tuyến đó.
  useEffect(() => {
    const onPick = (e: Event) => {
      const { origin, destination } = (e as CustomEvent<PickRoute>).detail;
      setOrigin(origin);
      setDestination(destination);
      setOffer(null);
      setOfferText(null);
      setStep(1);
    };
    window.addEventListener(PICK_ROUTE_EVENT, onPick);
    return () => window.removeEventListener(PICK_ROUTE_EVENT, onPick);
  }, []);

  const destinations = useMemo(() => {
    const ids = new Set(routes.filter((r) => r.originZoneId === origin).map((r) => r.destinationZoneId));
    return zones.filter((z) => ids.has(z.id));
  }, [routes, zones, origin]);

  const priceOf = (t: VehicleType) =>
    routes.find((r) => r.originZoneId === origin && r.destinationZoneId === destination && r.vehicleType === t);
  const backOf = (t: VehicleType) =>
    routes.find((r) => r.originZoneId === destination && r.destinationZoneId === origin && r.vehicleType === t);
  /** Chưa chọn điểm đến: giá thấp nhất từ điểm đi. */
  const priceFrom = (v: VehicleType) => {
    const prices = routes.filter((r) => r.originZoneId === origin && r.vehicleType === v).map((r) => r.basePrice);
    return prices.length ? Math.min(...prices) : null;
  };
  const route = priceOf(vehicle);
  const back = backOf(vehicle);
  // Chưa chọn điểm đến thì vẫn cho chọn khứ hồi trước.
  const canReturn = Boolean(returnOffer) && (!destination || Boolean(back));
  const roundTrip = wantReturn && canReturn;
  const fareOf = (t: VehicleType) => {
    const out = priceOf(t);
    const ret = backOf(t);
    if (!out) return null;
    return out.basePrice + (roundTrip && returnOffer && ret ? returnLegPrice(ret.basePrice, returnOffer.discountPercent) : 0);
  };
  const reference = fareOf(vehicle) ?? 0;
  const bargain = maxDiscount > 0;
  const min = route ? minOfferPrice(reference, maxDiscount) : 0;
  const price = offer ?? reference;
  const discount = reference - price;
  const typed = offerText === null ? null : Number(offerText || 0);
  const offerError =
    typed !== null && route && (typed < min || typed > reference)
      ? typed < min
        ? b.minPrice(min)
        : b.maxPrice(reference)
      : "";

  /** Khách gõ xong giá: làm tròn theo bước giá tính từ giá tham khảo, giữ trong khung [thấp nhất, tham khảo]. */
  function commitOffer() {
    if (typed === null || !route) return;
    const rounded = reference - Math.round((reference - typed) / OFFER_STEP) * OFFER_STEP;
    setOffer(Math.min(reference, Math.max(min, rounded)));
    setOfferText(null);
  }
  const zoneName = (id: string) => {
    const z = zones.find((x) => x.id === id);
    return z ? zoneLabel(z, lang) : "";
  };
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

  const step1Ready = Boolean(route && pickupTime && (!roundTrip || returnTime) && !offerError);

  // Kiểm tra giờ đón trước khi sang bước 2. Không dùng thuộc tính `min` của ô ngày giờ:
  // bước 1 bị ẩn khi gửi, trình duyệt chặn gửi mà không báo gì nếu giờ sớm hơn `min`.
  function goToStep2() {
    const at = parseVnLocal(pickupTime);
    commitOffer();
    if (!at) {
      setTimeError(b.chooseDateTime);
      return;
    }
    const earliest = new Date(nowMs() + minLeadHours * 3600_000);
    if (at < earliest) {
      setTimeError(b.tooSoon(minLeadHours, formatDateTime(earliest, lang)));
      return;
    }
    setTimeError("");
    if (roundTrip && returnOffer) {
      const backAt = parseVnLocal(returnTime);
      if (!backAt) {
        setReturnError(b.chooseReturn);
        return;
      }
      const { earliest: from, latest: to } = returnWindow(at, route?.durationMinutes ?? null, returnOffer.maxDays);
      if (backAt < from || backAt > to) {
        setReturnError(b.returnRange(formatDateTime(from, lang), formatDateTime(to, lang)));
        return;
      }
    }
    setReturnError("");
    setStep(2);
  }

  return (
    <form action={action} className="grid gap-5">
      {/* Giữ toàn bộ dữ liệu bước 1 khi sang bước 2 */}
      <input type="hidden" name="originZoneId" value={origin} />
      <input type="hidden" name="destinationZoneId" value={destination} />
      <input type="hidden" name="vehicleType" value={vehicle} />
      <input type="hidden" name="pickupTime" value={pickupTime} />
      <input type="hidden" name="returnTime" value={roundTrip ? returnTime : ""} />
      <input type="hidden" name="offeredPrice" value={price} />
      <input type="hidden" name="lang" value={lang} />

      <div className={cn("grid gap-5", step !== 1 && "hidden")}>
        {returnOffer && (
          <div role="group" aria-label={b.tripKind} className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
            {[false, true].map((kind) => (
              <button
                key={String(kind)}
                type="button"
                aria-pressed={roundTrip === kind}
                disabled={kind && !canReturn}
                onClick={() => {
                  setWantReturn(kind);
                  setReturnError("");
                  setOffer(null);
                  setOfferText(null);
                }}
                className={cn(
                  "flex min-h-11 flex-col items-center justify-center rounded-md px-2 py-1 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50",
                  roundTrip === kind ? "bg-background shadow-sm" : "text-muted-foreground",
                )}
              >
                {kind ? b.roundTrip : b.oneWay}
                {kind && returnOffer.discountPercent > 0 && (
                  <span className="text-xs font-normal text-primary">{b.returnDiscount(returnOffer.discountPercent)}</span>
                )}
              </button>
            ))}
          </div>
        )}
        <div className="relative grid gap-2">
          <div className="grid gap-1.5">
            <Label htmlFor="origin">{b.origin}</Label>
            <NativeSelect id="origin" value={origin} onChange={(e) => pickRoute(e.target.value, destination)} className="h-11 text-base">
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {zoneLabel(z, lang)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="destination">{b.destination}</Label>
            <NativeSelect
              id="destination"
              value={destination}
              onChange={(e) => pickRoute(origin, e.target.value)}
              className="h-11 text-base"
            >
              <option value="">{b.chooseDestination}</option>
              {destinations.map((z) => (
                <option key={z.id} value={z.id}>
                  {zoneLabel(z, lang)}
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
            aria-label={b.swap}
          >
            <ArrowUpDown />
          </Button>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="pickupTime">{b.pickupTime}</Label>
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
            <p className="text-xs text-muted-foreground">{b.minLead(minLeadHours)}</p>
          )}
        </div>

        {roundTrip && returnOffer && (
          <div className="grid gap-1.5">
            <Label htmlFor="returnTime">{b.returnTime}</Label>
            <DateTimePicker
              id="returnTime"
              value={returnTime}
              onChange={(v) => {
                setReturnTime(v);
                setReturnError("");
              }}
              minDate={pickupTime.slice(0, 10) || toVnLocal(new Date()).slice(0, 10)}
              invalid={Boolean(returnError)}
            />
            {returnError ? (
              <p role="alert" className="text-xs text-destructive">
                {returnError}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">{b.returnHint(returnOffer.maxDays)}</p>
            )}
          </div>
        )}

        {!returnOffer && (
          <p className="rounded-lg bg-muted px-3 py-2.5 text-sm">
            {b.needReturn}{" "}
            {hotline ? (
              <a href={telHref(hotline)} className="font-semibold whitespace-nowrap text-primary hover:underline">
                {t.header.call} {hotline}
              </a>
            ) : (
              <Link href={lp(lang, "/lien-he")} className="font-semibold text-primary hover:underline">
                {b.contactUs}
              </Link>
            )}
          </p>
        )}

        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">{b.vehicleClass}</legend>
          <div className="grid grid-cols-2 gap-2">
            {VEHICLE_TYPES.map((v) => {
              const r = priceOf(v);
              const unavailable = Boolean(destination) && !r;
              const from = priceFrom(v);
              return (
                <label
                  key={v}
                  className={cn(
                    "flex cursor-pointer flex-col rounded-lg border bg-background p-2.5 text-sm transition-colors has-checked:border-primary has-checked:bg-primary/5 has-checked:ring-1 has-checked:ring-primary",
                    unavailable && "cursor-not-allowed opacity-50",
                  )}
                >
                  <input
                    type="radio"
                    name="vehicle-choice"
                    value={v}
                    checked={vehicle === v}
                    disabled={unavailable}
                    onChange={() => {
                      setVehicle(v);
                      setOffer(null);
                      setOfferText(null);
                    }}
                    className="sr-only"
                  />
                  <span className="font-medium">{t.common.vehicle[v]}</span>
                  <span className={cn("mt-0.5", r ? "font-heading text-lg font-bold text-primary tabular-nums" : "text-xs text-muted-foreground")}>
                    {r ? formatVnd(fareOf(v) ?? r.basePrice) : unavailable ? b.notRunning : from ? `${t.home.from} ${formatVnd(from)}` : t.common.seats(VEHICLE_SEATS[v])}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {route && (
          <div className="grid gap-3 rounded-xl bg-brand-black p-4 text-white">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm text-white/70">{bargain ? b.reference : b.fixedFare}</span>
              <span className={cn("font-medium tabular-nums", !bargain && "font-heading text-2xl font-bold", discount > 0 && "text-white/50 line-through")}>
                {formatVnd(reference)}
              </span>
            </div>
            {roundTrip && back && returnOffer && (
              <dl className="grid gap-1 text-sm text-white/80">
                <div className="flex justify-between gap-2">
                  <dt>{b.outbound}</dt>
                  <dd className="tabular-nums">{formatVnd(route.basePrice)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>{b.inbound}</dt>
                  <dd className="tabular-nums">
                    {returnOffer.discountPercent > 0 && <span className="mr-2 text-white/50 line-through">{formatVnd(back.basePrice)}</span>}
                    {formatVnd(returnLegPrice(back.basePrice, returnOffer.discountPercent))}
                  </dd>
                </div>
              </dl>
            )}
            {route.durationMinutes && (
              <p className="flex items-center gap-1.5 text-xs text-white/60">
                <Clock className="size-3.5" />
                {b.about(route.distanceKm ? `${route.distanceKm} km · ` : "", formatDuration(route.durationMinutes, lang))}
                {roundTrip && ` ${b.eachWay}`}
              </p>
            )}
            {!bargain && <p className="text-xs text-white/60">{b.includedFixed}</p>}
            {bargain && (
              <div>
                <label htmlFor="offer" className="text-sm text-white/70">
                  {b.offerLabel} <span className="text-white/50">{b.offerHint}</span>
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="size-11"
                    disabled={price <= min}
                    onClick={() => {
                      setOffer(Math.max(min, price - OFFER_STEP));
                      setOfferText(null);
                    }}
                    aria-label={b.decrease}
                  >
                    <Minus />
                  </Button>
                  <div className="relative flex-1">
                    <input
                      id="offer"
                      inputMode="numeric"
                      autoComplete="off"
                      value={(offerText === null ? price : Number(offerText || 0)).toLocaleString(lang === "en" ? "en-US" : "vi-VN")}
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
                      setOffer(Math.min(reference, price + OFFER_STEP));
                      setOfferText(null);
                    }}
                    aria-label={b.increase}
                  >
                    <Plus />
                  </Button>
                </div>
                <p className={cn("mt-1.5 text-center text-xs", offerError ? "text-red-300" : "text-white/60")}>
                  {offerError || b.lowest(min)} · {b.included}
                </p>
              </div>
            )}
            {discount > 0 && (
              <p className="flex gap-2 rounded-lg bg-amber-400/15 p-2.5 text-xs text-amber-100">
                <TriangleAlert className="size-4 shrink-0 text-amber-300" />
                {b.lowWarning(discount)}
              </p>
            )}
          </div>
        )}

        <Button type="button" size="lg" className="h-12 text-base" disabled={!step1Ready} onClick={goToStep2}>
          {!destination ? b.chooseDestination : !pickupTime ? b.chooseTime : roundTrip && !returnTime ? b.chooseReturn : b.continue}
        </Button>
      </div>

      <div className={cn("grid gap-4", step !== 2 && "hidden")}>
        <button
          type="button"
          onClick={() => setStep(1)}
          className="flex items-center gap-1.5 justify-self-start text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          {route && `${zoneName(origin)} → ${zoneName(destination)}${roundTrip ? ` · ${b.roundTrip}` : ""} · ${formatVnd(price)}`}
        </button>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 grid gap-1.5 sm:col-span-1">
            <Label htmlFor="fullName">{b.fullName}</Label>
            <Input id="fullName" name="fullName" autoComplete="name" required className="h-11 text-base" />
          </div>
          <div className="col-span-2 grid gap-1.5 sm:col-span-1">
            <Label htmlFor="phone">{b.phone}</Label>
            <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required className="h-11 text-base" />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pickupAddress">{b.pickupAddress}</Label>
          <Input
            key={`p-${origin}`}
            id="pickupAddress"
            name="pickupAddress"
            defaultValue={defaultAddress(origin)}
            onFocus={(e) => e.target.select()}
            placeholder={b.pickupPlaceholder(zoneName(origin))}
            required
            className="h-11 text-base"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="dropoffAddress">{b.dropoffAddress}</Label>
          <Input
            key={`d-${destination}`}
            id="dropoffAddress"
            name="dropoffAddress"
            defaultValue={defaultAddress(destination)}
            onFocus={(e) => e.target.select()}
            placeholder={b.dropoffPlaceholder(zoneName(destination))}
            required
            className="h-11 text-base"
          />
          <p className="text-xs text-muted-foreground">
            {b.addressHint}
          </p>
          {roundTrip && <p className="text-xs text-muted-foreground">{b.returnAddress}</p>}
        </div>
        <div className="grid grid-cols-[8rem_1fr] gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="passengerCount" className="flex items-center gap-1">
              <Users className="size-3.5" /> {b.passengerCount}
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
            <Label htmlFor="note">{b.note}</Label>
            <Textarea id="note" name="note" rows={1} placeholder={b.notePlaceholder} className="min-h-11 text-base" />
          </div>
        </div>
        {/* Bẫy bot */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

        <div className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          {b.payInfo(feePercent, deposit)}{" "}
          <Link href={lp(lang, "/chinh-sach")} className="underline" target="_blank">
            {b.policyLink}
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
