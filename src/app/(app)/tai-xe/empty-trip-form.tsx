"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { DateTimePicker } from "@/components/date-time-picker";
import { Field } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { VehicleType } from "@/db/schema";
import { VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { useFormSubmit } from "@/lib/use-form-submit";
import { driverCancelEmptyTrip, driverPostEmptyTrip } from "./actions";

type Zone = { id: string; name: string };
type Vehicle = { id: string; licensePlate: string; model: string | null; vehicleType: VehicleType };

/** Form tài xế đăng chuyến: tuyến, ngày giờ chạy, giá đề xuất. `prices`: giá bảng giá theo "đi|đến|hạng xe". */
export function EmptyTripForm({
  zones,
  vehicles,
  prices,
  minPercent,
  minDate,
}: {
  zones: Zone[];
  vehicles: Vehicle[];
  prices: Record<string, number>;
  minPercent: number;
  /** Ngày sớm nhất được chọn (giờ VN, "2026-12-24"). */
  minDate: string;
}) {
  const [key, setKey] = useState(0);
  const [vehicleId, setVehicleId] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [departAt, setDepartAt] = useState("");
  const [state, onSubmit, pending] = useFormSubmit(driverPostEmptyTrip, (res) => {
    if (res.ok) {
      toast.success(res.message);
      setKey((k) => k + 1);
      setOrigin("");
      setDestination("");
      setDepartAt("");
    }
  });
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const base = vehicle && origin && destination ? prices[`${origin}|${destination}|${vehicle.vehicleType}`] : undefined;
  const min = base ? Math.ceil((base * minPercent) / 100 / 10_000) * 10_000 : undefined;

  return (
    <form key={key} onSubmit={onSubmit} className="grid gap-3 rounded-xl border bg-background p-4">
      <div>
        <h2 className="font-medium">Đăng chuyến của bạn</h2>
        <p className="text-sm text-muted-foreground">
          Có lịch chạy tuyến nào? Đăng tuyến, ngày giờ và giá đề xuất. Chuyến hiện trên website như một chuyến có sẵn, khách
          đặt là giữ chỗ ngay, HTX báo bạn qua Zalo.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Điểm đi">
          <NativeSelect name="originZoneId" value={origin} onChange={(e) => setOrigin(e.target.value)} required>
            <option value="">Chọn</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Điểm đến">
          <NativeSelect name="destinationZoneId" value={destination} onChange={(e) => setDestination(e.target.value)} required>
            <option value="">Chọn</option>
            {zones
              .filter((z) => z.id !== origin)
              .map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Xe">
        <NativeSelect name="vehicleId" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} required>
          <option value="">Chọn xe</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.licensePlate} · {VEHICLE_LABELS[v.vehicleType]}
              {v.model ? ` · ${v.model}` : ""}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Ngày giờ chạy (giờ đón khách)">
        <DateTimePicker name="departAt" value={departAt} onChange={setDepartAt} minDate={minDate} />
      </Field>
      <Field
        label="Giá đề xuất cả chuyến (đồng)"
        hint={
          base && min
            ? `Bảng giá ${formatVnd(base)}. Đặt từ ${formatVnd(min)} đến ${formatVnd(base)}. Bạn nhận giá trừ phí HTX.`
            : vehicle && origin && destination
              ? "Tuyến này chưa có trong bảng giá cho hạng xe này."
              : "Chọn tuyến và xe để xem khung giá."
        }
      >
        <Input name="price" type="number" inputMode="numeric" min={min} max={base} step={10_000} required />
      </Field>
      <Field label="Ghi chú cho khách (không bắt buộc)">
        <Input name="note" maxLength={300} placeholder="vd: đón dọc QL51, có chỗ để hành lý" />
      </Field>
      {state && !state.ok && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Plus />} Đăng chuyến
      </Button>
    </form>
  );
}

export function CancelEmptyTripButton({ tripId }: { tripId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() =>
        start(async () => {
          if (!confirm("Huỷ chuyến đã đăng này?")) return;
          const res = await driverCancelEmptyTrip(tripId);
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <X />} Huỷ
    </Button>
  );
}
