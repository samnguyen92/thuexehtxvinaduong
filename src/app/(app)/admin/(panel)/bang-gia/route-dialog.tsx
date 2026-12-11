"use client";

import { useState, type ReactElement } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { VehicleType } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { VEHICLE_LABELS, VEHICLE_TYPES } from "@/lib/labels";
import { useFormSubmit } from "@/lib/use-form-submit";
import { saveRoute } from "./actions";

export type RouteValues = {
  originZoneId: string;
  destinationZoneId: string;
  distanceKm: number | null;
  durationMinutes: number | null;
  prices: Partial<Record<VehicleType, number>>;
};

export function RouteDialog({
  zones,
  route,
  trigger,
}: {
  zones: { id: string; name: string }[];
  route?: RouteValues;
  trigger: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(saveRoute, (res) => {
    if (res.ok) {
      toast.success(res.message);
      setOpen(false);
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{route ? "Sửa giá tuyến" : "Thêm tuyến"}</DialogTitle>
          <DialogDescription>
            Giá trọn gói một chiều. Bỏ trống ô giá nếu hạng xe đó không chạy tuyến này.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="originZoneId">Điểm đi</Label>
              <NativeSelect id="originZoneId" name="originZoneId" defaultValue={route?.originZoneId ?? ""} required>
                <option value="" disabled>
                  Chọn vùng
                </option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="destinationZoneId">Điểm đến</Label>
              <NativeSelect
                id="destinationZoneId"
                name="destinationZoneId"
                defaultValue={route?.destinationZoneId ?? ""}
                required
              >
                <option value="" disabled>
                  Chọn vùng
                </option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="distanceKm">Quãng đường (km)</Label>
              <Input id="distanceKm" name="distanceKm" inputMode="numeric" defaultValue={route?.distanceKm ?? ""} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="durationMinutes">Thời gian (phút)</Label>
              <Input
                id="durationMinutes"
                name="durationMinutes"
                inputMode="numeric"
                defaultValue={route?.durationMinutes ?? ""}
              />
            </div>
          </div>
          <div className="grid gap-3 rounded-lg bg-muted/60 p-3">
            {VEHICLE_TYPES.map((t) => (
              <div key={t} className="grid grid-cols-[1fr_9rem] items-center gap-3">
                <Label htmlFor={`price_${t}`}>{VEHICLE_LABELS[t]}</Label>
                <Input
                  id={`price_${t}`}
                  name={`price_${t}`}
                  inputMode="numeric"
                  placeholder="vd 1500000"
                  defaultValue={route?.prices[t] ?? ""}
                  className="text-right tabular-nums"
                />
              </div>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="bothWays" defaultChecked={!route} className="size-4 accent-primary" />
            Áp dụng cùng giá cho chiều ngược lại
          </label>
          {state && !state.ok && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              Lưu giá
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
