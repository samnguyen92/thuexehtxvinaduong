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
import { Textarea } from "@/components/ui/textarea";
import type { VehicleType } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { VEHICLE_LABELS, VEHICLE_TYPES } from "@/lib/labels";
import { useFormSubmit } from "@/lib/use-form-submit";
import { saveVehicle } from "./actions";

export type VehicleFormValues = {
  id: string;
  licensePlate: string;
  vehicleType: VehicleType;
  model: string | null;
  color: string | null;
  year: number | null;
  badgeNumber: string | null;
  status: "ACTIVE" | "SUSPENDED";
  note: string | null;
};

export function VehicleDialog({ vehicle, trigger }: { vehicle?: VehicleFormValues; trigger: ReactElement }) {
  const [open, setOpen] = useState(false);
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(saveVehicle, (res) => {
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
          <DialogTitle>{vehicle ? "Sửa xe" : "Thêm xe"}</DialogTitle>
          <DialogDescription>Biển số và số phù hiệu được in vào hợp đồng vận chuyển.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          {vehicle && <input type="hidden" name="id" value={vehicle.id} />}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="licensePlate">Biển số</Label>
              <Input id="licensePlate" name="licensePlate" placeholder="51A-123.45" defaultValue={vehicle?.licensePlate} required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="vehicleType">Hạng xe</Label>
              <NativeSelect id="vehicleType" name="vehicleType" defaultValue={vehicle?.vehicleType ?? "7_SEAT"}>
                {VEHICLE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {VEHICLE_LABELS[t]}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="model">Dòng xe</Label>
              <Input id="model" name="model" placeholder="Toyota Innova" defaultValue={vehicle?.model ?? ""} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="badgeNumber">Số phù hiệu</Label>
              <Input id="badgeNumber" name="badgeNumber" defaultValue={vehicle?.badgeNumber ?? ""} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="color">Màu</Label>
              <Input id="color" name="color" defaultValue={vehicle?.color ?? ""} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="year">Năm SX</Label>
              <Input id="year" name="year" inputMode="numeric" defaultValue={vehicle?.year ?? ""} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="status">Trạng thái</Label>
              <NativeSelect id="status" name="status" defaultValue={vehicle?.status ?? "ACTIVE"}>
                <option value="ACTIVE">Hoạt động</option>
                <option value="SUSPENDED">Ngưng</option>
              </NativeSelect>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="note">Ghi chú</Label>
            <Textarea id="note" name="note" rows={2} defaultValue={vehicle?.note ?? ""} />
          </div>
          {state && !state.ok && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {vehicle ? "Lưu" : "Thêm xe"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
