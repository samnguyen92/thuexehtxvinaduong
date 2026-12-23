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
import { useLang, useT } from "@/i18n/client";
import { OFFER_STEP } from "@/lib/pricing";
import { customerCancel, customerChoosePayment, customerRaisePrice, customerRefundAccount } from "./actions";

function useAction() {
  const [pending, start] = useTransition();
  const lang = useLang();
  const run = (fn: (lang: "vi" | "en") => Promise<ActionResult>) =>
    start(async () => {
      const res = await fn(lang);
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
  bargain,
}: {
  code: string;
  token: string;
  current: number;
  reference: number;
  /** Tắt trả giá: chỉ tăng được tới giá tham khảo. */
  bargain: boolean;
}) {
  const [pending, run] = useAction();
  const t = useT().controls;
  const options = [1, 2, 3]
    .map((n) => current + n * OFFER_STEP)
    .filter((p) => p <= (bargain ? Math.max(reference, current + OFFER_STEP) : reference));
  if (current < reference && !options.includes(reference)) options.push(reference);
  return (
    <div className="grid gap-2">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <TrendingUp className="size-4 text-primary" /> {t.raiseTitle}
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map((p) => (
          <Button key={p} variant="outline" disabled={pending} onClick={() => run((lang) => customerRaisePrice(code, token, p, lang))}>
            {pending && <Loader2 className="animate-spin" />}
            {formatVnd(p)}
            {p === reference && <span className="text-xs text-muted-foreground">{t.referenceTag}</span>}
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
  const t = useT().controls;
  const options = [
    { value: "DEPOSIT" as const, title: t.deposit(feePercent), amount: deposit, hint: t.depositHint(total - deposit) },
    { value: "FULL" as const, title: t.full, amount: total, hint: t.fullHint },
  ];
  return (
    <div className="grid grid-cols-2 gap-2" aria-busy={pending}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={pending || mode === o.value}
          onClick={() => run((lang) => customerChoosePayment(code, token, o.value, lang))}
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
  const t = useT().controls;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" className="text-muted-foreground" />}>
        <X /> {t.cancel}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.cancelTitle(code)}</DialogTitle>
          <DialogDescription>{warning ?? t.cancelDefault}</DialogDescription>
        </DialogHeader>
        <Textarea placeholder={t.cancelReason} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t.keep}
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => run(async (lang) => {
              const res = await customerCancel(code, token, reason, lang);
              if (res.ok) setOpen(false);
              return res;
            })}
          >
            {pending && <Loader2 className="animate-spin" />}
            {t.cancel}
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
  const t = useT().controls;
  if (!editing) {
    return (
      <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setEditing(true)}>
        {t.changeAccount}
      </Button>
    );
  }
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        run(async (lang) => {
          const res = await customerRefundAccount(code, token, fd, lang);
          if (res.ok) setEditing(false);
          return res;
        });
      }}
    >
      <NativeSelect name="bankBin" defaultValue={current?.bankBin ?? ""} required className="h-10 bg-background">
        <option value="">{t.chooseBank}</option>
        {BANKS.map((b) => (
          <option key={b.bin} value={b.bin}>
            {b.name}
          </option>
        ))}
      </NativeSelect>
      <Input name="accountNumber" inputMode="numeric" placeholder={t.accountNumber} defaultValue={current?.accountNumber} required className="h-10 bg-background" />
      <Input name="accountName" placeholder={t.accountName} defaultValue={current?.accountName} required className="h-10 bg-background uppercase" />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending && <Loader2 className="animate-spin" />}
        {t.sendAccount}
      </Button>
    </form>
  );
}
