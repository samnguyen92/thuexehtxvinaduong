"use client";

import { useState, useTransition } from "react";
import { Loader2, TrendingUp, X } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { formatVnd } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { RefundAccount } from "@/db/schema";
import { BANKS } from "@/lib/banks";
import { customerCancel, customerChoosePayment, customerRaisePrice, customerRefundAccount } from "./actions";

function useAction() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        if (res.message) toast.success(res.message);
      } else toast.error(res.error);
    });
  return [pending, run] as const;
}

export function RaisePrice({
  code,
  token,
  current,
  reference,
}: {
  code: string;
  token: string;
  current: number;
  reference: number;
}) {
  const [pending, run] = useAction();
  const options = [50_000, 100_000, 200_000]
    .map((d) => current + d)
    .filter((p) => p <= Math.max(reference, current + 50_000));
  if (current < reference && !options.includes(reference)) options.push(reference);
  return (
    <div className="grid gap-2">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <TrendingUp className="size-4 text-primary" /> Tăng giá để nhanh có tài xế
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map((p) => (
          <Button key={p} variant="outline" disabled={pending} onClick={() => run(() => customerRaisePrice(code, token, p))}>
            {pending && <Loader2 className="animate-spin" />}
            {formatVnd(p)}
            {p === reference && <span className="text-xs text-muted-foreground">(giá tham khảo)</span>}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function PaymentChoice({
  code,
  token,
  mode,
  deposit,
  total,
  feePercent,
}: {
  code: string;
  token: string;
  mode: "DEPOSIT" | "FULL";
  deposit: number;
  total: number;
  feePercent: number;
}) {
  const [pending, run] = useAction();
  const options = [
    { value: "DEPOSIT" as const, title: `Cọc ${feePercent}%`, amount: deposit, hint: `Còn ${formatVnd(total - deposit)} trả tài xế khi đi` },
    { value: "FULL" as const, title: "Thanh toán toàn bộ", amount: total, hint: "Không cần trả thêm khi đi" },
  ];
  return (
    <div className="grid grid-cols-2 gap-2" aria-busy={pending}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={pending || mode === o.value}
          onClick={() => run(() => customerChoosePayment(code, token, o.value))}
          className={cn(
            "rounded-lg border bg-background p-3 text-left text-sm transition-colors",
            mode === o.value ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:border-foreground/30",
          )}
        >
          <span className="block font-medium">{o.title}</span>
          <span className="mt-0.5 block font-heading text-lg font-bold tabular-nums">{formatVnd(o.amount)}</span>
          <span className="block text-xs text-muted-foreground">{o.hint}</span>
        </button>
      ))}
    </div>
  );
}

export function CancelOrder({ code, token, warning }: { code: string; token: string; warning?: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" className="text-muted-foreground" />}>
        <X /> Huỷ đơn
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Huỷ đơn {code}?</DialogTitle>
          <DialogDescription>{warning ?? "Đơn sẽ bị huỷ và tài xế không còn thấy đơn này."}</DialogDescription>
        </DialogHeader>
        <Textarea placeholder="Lý do huỷ (không bắt buộc)" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Giữ đơn
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => run(async () => {
              const res = await customerCancel(code, token, reason);
              if (res.ok) setOpen(false);
              return res;
            })}
          >
            {pending && <Loader2 className="animate-spin" />}
            Huỷ đơn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Khách nhập tài khoản nhận tiền hoàn. */
export function RefundAccountForm({ code, token, current }: { code: string; token: string; current: RefundAccount | null }) {
  const [editing, setEditing] = useState(!current);
  const [pending, run] = useAction();
  if (!editing) {
    return (
      <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setEditing(true)}>
        Đổi tài khoản nhận tiền
      </Button>
    );
  }
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        run(async () => {
          const res = await customerRefundAccount(code, token, fd);
          if (res.ok) setEditing(false);
          return res;
        });
      }}
    >
      <NativeSelect name="bankBin" defaultValue={current?.bankBin ?? ""} required className="h-10 bg-background">
        <option value="">Chọn ngân hàng</option>
        {BANKS.map((b) => (
          <option key={b.bin} value={b.bin}>
            {b.name}
          </option>
        ))}
      </NativeSelect>
      <Input name="accountNumber" inputMode="numeric" placeholder="Số tài khoản" defaultValue={current?.accountNumber} required className="h-10 bg-background" />
      <Input name="accountName" placeholder="Tên chủ tài khoản" defaultValue={current?.accountName} required className="h-10 bg-background uppercase" />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending && <Loader2 className="animate-spin" />}
        Gửi tài khoản nhận tiền
      </Button>
    </form>
  );
}
