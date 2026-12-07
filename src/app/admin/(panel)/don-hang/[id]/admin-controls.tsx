"use client";

import { useState, useTransition } from "react";
import { Ban, Flag, Loader2, Play, Undo2, UserCheck, Wallet } from "lucide-react";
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
import type { ActionResult } from "@/lib/action-result";
import { useFormSubmit } from "@/lib/use-form-submit";
import { adminAdvance, adminAssign, adminCancel, adminRecordPayment, adminRelease } from "./actions";

function useRun() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message);
        after?.();
      } else toast.error(res.error);
    });
  return [pending, run] as const;
}

export function AssignDialog({
  orderId,
  drivers,
  vehicles,
}: {
  orderId: string;
  drivers: { id: string; fullName: string; phone: string }[];
  vehicles: { id: string; licensePlate: string; model: string | null }[];
}) {
  const [open, setOpen] = useState(false);
  const [driverId, setDriverId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [pending, run] = useRun();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <UserCheck /> Gán tài xế
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Gán tài xế</DialogTitle>
          <DialogDescription>Dùng khi tài xế nhận qua điện thoại / nhóm Zalo. Khách sẽ thấy xe và mã thanh toán.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="driver">Tài xế</Label>
            <NativeSelect id="driver" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
              <option value="">Chọn tài xế</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} · {d.phone}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vehicle">Xe (đúng hạng khách đặt)</Label>
            <NativeSelect id="vehicle" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
              <option value="">Chọn xe</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.licensePlate} {v.model && `· ${v.model}`}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={!driverId || !vehicleId || pending}
            onClick={() => run(() => adminAssign(orderId, driverId, vehicleId), () => setOpen(false))}
          >
            {pending && <Loader2 className="animate-spin" />}
            Gán tài xế
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentDialog({ orderId, suggested }: { orderId: string; suggested: number }) {
  const [open, setOpen] = useState(false);
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(adminRecordPayment.bind(null, orderId), (res) => {
    if (res.ok) {
      toast.success(res.message);
      setOpen(false);
    }
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Wallet /> Xác nhận đã nhận tiền
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ghi nhận tiền khách chuyển</DialogTitle>
          <DialogDescription>Kiểm tra sao kê ngân hàng có giao dịch đúng nội dung mã đơn rồi mới xác nhận.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="amount">Số tiền (đồng)</Label>
              <Input id="amount" name="amount" inputMode="numeric" defaultValue={suggested} required className="tabular-nums" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="method">Hình thức</Label>
              <NativeSelect id="method" name="method" defaultValue="VIETQR">
                <option value="VIETQR">Chuyển khoản</option>
                <option value="CASH">Tiền mặt</option>
                <option value="OTHER">Khác</option>
              </NativeSelect>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="reference">Mã giao dịch ngân hàng</Label>
            <Input id="reference" name="reference" placeholder="Không bắt buộc, giúp tránh ghi trùng" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pnote">Ghi chú</Label>
            <Textarea id="pnote" name="note" rows={2} />
          </div>
          {state && !state.ok && <p className="text-sm text-destructive">{state.error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              Xác nhận
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReleaseButton({ orderId }: { orderId: string }) {
  const [pending, run] = useRun();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() => {
        const reason = prompt("Lý do đổi tài xế?");
        if (reason === null) return;
        run(() => adminRelease(orderId, reason));
      }}
    >
      <Undo2 /> Đổi tài xế
    </Button>
  );
}

export function AdvanceButton({ orderId, status }: { orderId: string; status: "CONFIRMED" | "IN_PROGRESS" }) {
  const [pending, run] = useRun();
  return (
    <Button variant="outline" disabled={pending} onClick={() => run(() => adminAdvance(orderId))}>
      {status === "CONFIRMED" ? <Play /> : <Flag />}
      {status === "CONFIRMED" ? "Đánh dấu đang chạy" : "Đánh dấu hoàn thành"}
    </Button>
  );
}

export function CancelDialog({ orderId, warning }: { orderId: string; warning: string }) {
  const [open, setOpen] = useState(false);
  const [by, setBy] = useState<"CUSTOMER" | "DRIVER" | "ADMIN">("CUSTOMER");
  const [reason, setReason] = useState("");
  const [pending, run] = useRun();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="destructive" />}>
        <Ban /> Huỷ đơn
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Huỷ đơn</DialogTitle>
          <DialogDescription>{warning}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="by">Bên huỷ</Label>
            <NativeSelect id="by" value={by} onChange={(e) => setBy(e.target.value as typeof by)}>
              <option value="CUSTOMER">Khách huỷ</option>
              <option value="DRIVER">Tài xế huỷ</option>
              <option value="ADMIN">HTX huỷ</option>
            </NativeSelect>
          </div>
          <Textarea placeholder="Lý do" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
        </div>
        <DialogFooter>
          <Button variant="destructive" disabled={pending} onClick={() => run(() => adminCancel(orderId, by, reason), () => setOpen(false))}>
            {pending && <Loader2 className="animate-spin" />}
            Huỷ đơn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
