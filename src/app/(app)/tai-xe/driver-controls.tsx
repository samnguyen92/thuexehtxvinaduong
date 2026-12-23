"use client";

import { useState, useTransition } from "react";
import { Car, Flag, Loader2, Play, Undo2 } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { formatVnd } from "@/lib/labels";
import { driverAdvance, driverClaim, driverWithdraw } from "./actions";

type VehicleOption = { id: string; licensePlate: string; model: string | null };

export function ClaimButton({ orderId, summary, vehicles }: { orderId: string; summary: string; vehicles: VehicleOption[] }) {
  const [open, setOpen] = useState(false);
  const [vehicleId, setVehicleId] = useState(vehicles.length === 1 ? vehicles[0].id : "");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="lg" className="h-11 w-full" disabled={vehicles.length === 0} />}>
        {vehicles.length ? "Nhận đơn" : "HTX chưa có xe đúng hạng"}
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Nhận đơn</DialogTitle>
          <DialogDescription>{summary}</DialogDescription>
        </DialogHeader>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Chọn xe sẽ chạy</legend>
          {vehicles.map((v) => (
            <label
              key={v.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm has-checked:border-primary has-checked:bg-primary/5",
              )}
            >
              <input type="radio" name="vehicle" value={v.id} checked={vehicleId === v.id} onChange={() => setVehicleId(v.id)} className="accent-primary" />
              <Car className="size-4 text-muted-foreground" />
              <span className="font-medium">{v.licensePlate}</span>
              <span className="text-muted-foreground">{v.model}</span>
            </label>
          ))}
        </fieldset>
        <DialogFooter>
          <Button
            size="lg"
            className="w-full"
            disabled={!vehicleId || pending}
            onClick={() =>
              start(async () => {
                const res = await driverClaim(orderId, vehicleId);
                if (res.ok) {
                  toast.success(res.message);
                  setOpen(false);
                } else toast.error(res.error);
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />}
            Xác nhận nhận đơn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdvanceButton({ orderId, status, roundTrip }: { orderId: string; status: "CONFIRMED" | "IN_PROGRESS"; roundTrip: boolean }) {
  const [pending, start] = useTransition();
  const label = status === "CONFIRMED" ? "Bắt đầu chạy" : "Hoàn thành chuyến";
  return (
    <Button
      className="w-full"
      variant={status === "CONFIRMED" ? "default" : "outline"}
      disabled={pending}
      onClick={() => {
        if (!confirm(roundTrip && status === "IN_PROGRESS" ? "Chuyến khứ hồi: chỉ hoàn thành sau khi đã đưa khách về. Đã chạy xong cả hai chiều?" : `${label}?`)) return;
        start(async () => {
          const res = await driverAdvance(orderId);
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        });
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : status === "CONFIRMED" ? <Play /> : <Flag />}
      {label}
    </Button>
  );
}

/** Tài xế huỷ chuyến đã nhận: đơn quay về cho tài xế khác. */
export function WithdrawButton({ orderId, summary, penalty }: { orderId: string; summary: string; penalty: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" className="justify-self-start text-muted-foreground" />}>
        <Undo2 /> Không chạy được chuyến này
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Huỷ nhận chuyến?</DialogTitle>
          <DialogDescription>
            {summary}. Chuyến sẽ chuyển cho tài xế khác.
            {penalty > 0 && (
              <>
                {" "}Khách đã thanh toán nên bạn bị ghi nợ phí huỷ <b>{formatVnd(penalty)}</b>.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <Textarea placeholder="Lý do (xe hỏng, bận việc...)" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Vẫn chạy
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await driverWithdraw(orderId, reason);
                if (res.ok) {
                  toast.success(res.message);
                  setOpen(false);
                } else toast.error(res.error);
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />}
            Huỷ nhận chuyến
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
