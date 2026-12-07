"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { ActionResult } from "@/lib/action-result";
import { useFormSubmit } from "@/lib/use-form-submit";
import { addLedgerEntry } from "../actions";

/** Ghi tay một dòng công nợ. */
export function LedgerForm({ driverId }: { driverId: string }) {
  const [key, setKey] = useState(0);
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(addLedgerEntry.bind(null, driverId), (res) => {
    if (res.ok) {
      toast.success(res.message);
      setKey((k) => k + 1);
    }
  });
  return (
    <form key={key} onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[14rem_10rem_1fr_auto] sm:items-end">
      <div className="grid gap-1.5">
        <Label htmlFor="type">Loại</Label>
        <NativeSelect id="type" name="type" defaultValue="DRIVER_PAID">
          <option value="DRIVER_PAID">Tài xế nộp tiền cho HTX</option>
          <option value="HTX_PAID">HTX chuyển tiền cho tài xế</option>
          <option value="PENALTY">Phí huỷ chuyến (tăng nợ)</option>
          <option value="ADJUST_UP">Điều chỉnh tăng nợ</option>
          <option value="ADJUST_DOWN">Điều chỉnh giảm nợ</option>
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="amount">Số tiền (đồng)</Label>
        <Input id="amount" name="amount" inputMode="numeric" required className="tabular-nums" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="note">Ghi chú</Label>
        <Input id="note" name="note" placeholder="Mã giao dịch, lý do..." />
      </div>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Ghi
      </Button>
      {state && !state.ok && <p className="text-sm text-destructive sm:col-span-4">{state.error}</p>}
    </form>
  );
}
