"use client";

import { useState, type ReactElement } from "react";
import { Copy, Loader2, Shuffle } from "lucide-react";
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
import { saveDriver } from "./actions";

export type DriverFormValues = {
  id: string;
  fullName: string;
  phone: string;
  licenseNumber: string | null;
  status: "ACTIVE" | "SUSPENDED";
  note: string | null;
};

/** Mã 6 số ngẫu nhiên, bỏ các mã dễ đoán (cùng một số, dãy tăng/giảm). */
function randomPin(): string {
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    const pin = String(buf[0] % 1_000_000).padStart(6, "0");
    if (/^(\d)\1{5}$/.test(pin) || "0123456789".includes(pin) || "9876543210".includes(pin)) continue;
    return pin;
  }
}

export function DriverDialog({ driver, trigger }: { driver?: DriverFormValues; trigger: ReactElement }) {
  const [open, setOpen] = useState(false);
  // Tài xế mới: điền sẵn mã ngẫu nhiên (admin sửa được). Sửa tài xế: để trống = giữ mã cũ.
  const [pin, setPin] = useState("");
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(saveDriver, (res) => {
    if (res.ok) {
      toast.success(pin ? `${res.message}. Mã đăng nhập: ${pin}` : res.message, {
        duration: pin ? 15_000 : undefined,
        description: pin ? "Gửi số điện thoại và mã này cho tài xế." : undefined,
      });
      setOpen(false);
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setPin(driver ? "" : randomPin());
        setOpen(o);
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{driver ? "Sửa tài xế" : "Thêm tài xế"}</DialogTitle>
          <DialogDescription>
            Tài xế đăng nhập trang nhận đơn bằng số điện thoại và mã 6 số do admin cấp.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          {driver && <input type="hidden" name="id" value={driver.id} />}
          <div className="grid gap-1.5">
            <Label htmlFor="fullName">Họ tên</Label>
            <Input id="fullName" name="fullName" defaultValue={driver?.fullName} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="phone">Số điện thoại</Label>
              <Input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={driver?.phone} required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="licenseNumber">Số GPLX</Label>
              <Input id="licenseNumber" name="licenseNumber" defaultValue={driver?.licenseNumber ?? ""} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="pin">{driver ? "Đặt lại mã đăng nhập" : "Mã đăng nhập"}</Label>
              <div className="flex gap-1">
                <Input
                  id="pin"
                  name="pin"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder={driver ? "Bỏ trống: giữ mã cũ" : "6 chữ số"}
                  required={!driver}
                  autoComplete="off"
                  className="font-mono tracking-widest tabular-nums"
                />
                <Button type="button" variant="outline" size="icon" onClick={() => setPin(randomPin())} aria-label="Tạo mã ngẫu nhiên" title="Tạo mã ngẫu nhiên">
                  <Shuffle />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={pin.length !== 6}
                  onClick={() => navigator.clipboard.writeText(pin).then(() => toast.success("Đã sao chép mã"))}
                  aria-label="Sao chép mã"
                  title="Sao chép mã"
                >
                  <Copy />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {driver ? "Bấm nút đổi mã để tạo mã mới, hoặc tự gõ." : "Mã ngẫu nhiên, sửa được nếu muốn."}
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="status">Trạng thái</Label>
              <NativeSelect id="status" name="status" defaultValue={driver?.status ?? "ACTIVE"}>
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="SUSPENDED">Tạm khoá</option>
              </NativeSelect>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="note">Ghi chú</Label>
            <Textarea id="note" name="note" rows={2} defaultValue={driver?.note ?? ""} />
          </div>
          {state && !state.ok && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {driver ? "Lưu" : "Thêm tài xế"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
