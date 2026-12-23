"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLang, useT } from "@/i18n/client";
import { bookEmpty, type EmptyBookingState } from "./actions";

export function EmptyTripBookForm({
  tripId,
  deposit,
  pickupLocal,
  seats,
  pickupDefault,
  dropoffDefault,
  pickupHint,
  dropoffHint,
}: {
  tripId: string;
  /** Khách có phải đặt cọc không. */
  deposit: boolean;
  /** Giờ đón (giờ VN) = giờ tài xế đăng. */
  pickupLocal: string;
  seats: number;
  pickupDefault: string;
  dropoffDefault: string;
  pickupHint: string;
  dropoffHint: string;
}) {
  const [state, action, pending] = useActionState<EmptyBookingState, FormData>(bookEmpty, undefined);
  const lang = useLang();
  const t = useT();
  const b = t.booking;
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="tripId" value={tripId} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <input type="hidden" name="pickupTime" value={pickupLocal} />
      <input type="hidden" name="lang" value={lang} />
      <div className="grid gap-1.5">
        <Label htmlFor="pickupAddress">{b.pickupAddress}</Label>
        <Input id="pickupAddress" name="pickupAddress" placeholder={pickupHint} defaultValue={pickupDefault} onFocus={(e) => e.target.select()} required minLength={5} className="h-11 text-base" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="dropoffAddress">{b.dropoffAddress}</Label>
        <Input id="dropoffAddress" name="dropoffAddress" placeholder={dropoffHint} defaultValue={dropoffDefault} onFocus={(e) => e.target.select()} required minLength={5} className="h-11 text-base" />
        <p className="text-xs text-muted-foreground">{t.trip.addressHint}</p>
      </div>
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="fullName">{b.fullName}</Label>
          <Input id="fullName" name="fullName" autoComplete="name" required className="h-11 text-base" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="passengerCount">{b.passengerCount}</Label>
          <Input id="passengerCount" name="passengerCount" type="number" min={1} max={seats} defaultValue={1} required className="h-11 text-base" />
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="phone">{t.trip.phone}</Label>
        <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required className="h-11 text-base" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="note">{t.trip.noteOptional}</Label>
        <Textarea id="note" name="note" rows={2} maxLength={500} placeholder={b.notePlaceholder} />
      </div>
      {state && !state.ok && (
        <p role="alert" className="rounded-lg bg-destructive/10 p-2 text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending} className="h-12 text-base">
        {pending && <Loader2 className="animate-spin" />} {t.trip.submit}
      </Button>
      <p className="text-center text-xs text-muted-foreground">{t.trip.submitHint(deposit)}</p>
    </form>
  );
}
