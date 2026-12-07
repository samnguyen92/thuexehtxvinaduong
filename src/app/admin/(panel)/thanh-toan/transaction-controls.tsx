"use client";

import { useState, useTransition } from "react";
import { Link2, Loader2 } from "lucide-react";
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
import { formatVnd } from "@/lib/labels";
import { assignTransaction, toggleIgnore } from "./actions";

export function AssignTransaction({ txId, amount, content }: { txId: string; amount: number; content: string }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>
        <Link2 /> Gán đơn
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Gán {formatVnd(amount)} vào đơn</DialogTitle>
          <DialogDescription className="break-words">Nội dung chuyển khoản: “{content || "trống"}”</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          placeholder="Mã đơn, vd TX261208001"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="uppercase"
        />
        <p className="text-xs text-muted-foreground">
          Đủ tiền thì đơn tự xác nhận và khách nhận SĐT tài xế, hợp đồng. Thiếu hoặc dư sẽ được ghi lại để xử lý.
        </p>
        <DialogFooter>
          <Button
            disabled={pending || !code.trim()}
            onClick={() =>
              start(async () => {
                const res = await assignTransaction(txId, code);
                if (res.ok) {
                  toast.success(res.message);
                  setOpen(false);
                } else toast.error(res.error);
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />} Ghi vào đơn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function IgnoreButton({ txId, ignored }: { txId: string; ignored: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await toggleIgnore(txId, !ignored);
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        })
      }
    >
      {ignored ? "Khôi phục" : "Bỏ qua"}
    </Button>
  );
}
