"use client";

import { useState, useTransition } from "react";
import { Ban, Flag, HandCoins, Loader2, Play, Undo2, UserCheck, Wallet } from "lucide-react";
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
import { formatVnd } from "@/lib/labels";
import { adminAdvance, adminApproveRequest, adminAssign, adminCancel, adminRecordPayment, adminRecordRefund, adminRejectRequest, adminWithdraw } from "./actions";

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
  request,
}: {
  orderId: string;
  drivers: { id: string; fullName: string; phone: string }[];
  vehicles: { id: string; licensePlate: string; model: string | null }[];
  /** Duyệt yêu cầu nhận đơn gửi qua Zalo hoặc Telegram (điền sẵn tài xế nếu nhận ra). */
  request?: { id: string; driverId: string | null; fromMember: boolean; channel: "Zalo" | "Telegram" };
}) {
  const [open, setOpen] = useState(false);
  const [driverId, setDriverId] = useState(request?.driverId ?? "");
  const [linkAccount, setLinkAccount] = useState(false);
  const [vehicleId, setVehicleId] = useState("");
  const [pending, run] = useRun();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size={request ? "sm" : "default"} />}>
        <UserCheck /> {request ? "Duyệt" : "Gán tài xế"}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{request ? "Duyệt tài xế nhận đơn" : "Gán tài xế"}</DialogTitle>
          <DialogDescription>
            {request
              ? "Khách sẽ thấy xe và mã thanh toán. Tài xế mới cần được thêm ở mục Tài xế và Xe trước khi duyệt."
              : "Dùng khi tài xế nhận qua điện thoại / nhóm Zalo. Khách sẽ thấy xe và mã thanh toán."}
          </DialogDescription>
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
          {request && !request.fromMember && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 size-4" checked={linkAccount} onChange={(e) => setLinkAccount(e.target.checked)} />
              <span>
                Gắn {request.channel} này với tài xế đã chọn. Tài khoản này sẽ nhận SĐT khách khi chuyến chốt, nên hãy gọi SĐT tài xế để kiểm tra đúng người trước.
              </span>
            </label>
          )}
        </div>
        <DialogFooter>
          <Button
            disabled={!driverId || !vehicleId || pending}
            onClick={() =>
              run(
                () =>
                  request
                    ? adminApproveRequest(orderId, request.id, driverId, vehicleId, linkAccount)
                    : adminAssign(orderId, driverId, vehicleId),
                () => setOpen(false),
              )
            }
          >
            {pending && <Loader2 className="animate-spin" />}
            {request ? "Duyệt và gán" : "Gán tài xế"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RejectRequestButton({ orderId, requestId }: { orderId: string; requestId: string }) {
  const [pending, run] = useRun();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() => confirm("Từ chối tài xế này?") && run(() => adminRejectRequest(orderId, requestId))}
    >
      Từ chối
    </Button>
  );
}

export function PaymentDialog({ orderId, suggested, refund = false }: { orderId: string; suggested: number; refund?: boolean }) {
  const [open, setOpen] = useState(false);
  const action = refund ? adminRecordRefund : adminRecordPayment;
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(action.bind(null, orderId), (res) => {
    if (res.ok) {
      toast.success(res.message);
      setOpen(false);
    }
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        {refund ? <HandCoins /> : <Wallet />} {refund ? "Ghi nhận đã hoàn tiền" : "Xác nhận đã nhận tiền"}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{refund ? "Ghi nhận đã hoàn tiền cho khách" : "Ghi nhận tiền khách chuyển"}</DialogTitle>
          <DialogDescription>
            {refund
              ? "Chuyển khoản hoàn cho khách trước, rồi ghi lại số tiền và mã giao dịch."
              : "Kiểm tra sao kê ngân hàng có giao dịch đúng nội dung mã đơn rồi mới xác nhận."}
          </DialogDescription>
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

/** Tài xế không chạy được: đưa đơn lại cho tài xế khác, có thể ghi nợ phí huỷ cho tài xế. */
export function WithdrawDialog({ orderId, paid, fee }: { orderId: string; paid: boolean; fee: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [penalty, setPenalty] = useState(paid);
  const [pending, run] = useRun();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Undo2 /> Đổi tài xế
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Đưa đơn cho tài xế khác</DialogTitle>
          <DialogDescription>
            Đơn quay về chờ tài xế, giữ nguyên giá{paid ? " và tiền khách đã trả. Tài xế mới nhận là chuyến được xác nhận ngay" : ""}. Tài xế
            khác được báo qua Zalo.
          </DialogDescription>
        </DialogHeader>
        <Textarea placeholder="Lý do (vd: xe hỏng, tài xế bận)" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4" checked={penalty} onChange={(e) => setPenalty(e.target.checked)} />
          <span>
            Ghi nợ phí huỷ <b>{formatVnd(fee)}</b> cho tài xế (bằng phí HTX của chuyến)
          </span>
        </label>
        <DialogFooter>
          <Button disabled={pending} onClick={() => run(() => adminWithdraw(orderId, reason, penalty), () => setOpen(false))}>
            {pending && <Loader2 className="animate-spin" />}
            Đổi tài xế
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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

export function CancelDialog({ orderId, warnings }: { orderId: string; warnings: { CUSTOMER: string; ADMIN: string } }) {
  const [open, setOpen] = useState(false);
  const [by, setBy] = useState<"CUSTOMER" | "ADMIN">("CUSTOMER");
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
          <DialogDescription>{warnings[by]}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="by">Bên huỷ</Label>
            <NativeSelect id="by" value={by} onChange={(e) => setBy(e.target.value as typeof by)}>
              <option value="CUSTOMER">Khách huỷ</option>
              <option value="ADMIN">HTX huỷ (không sắp xếp được xe)</option>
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
