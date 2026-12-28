"use client";

import { useState, type ReactElement } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { useFormSubmit } from "@/lib/use-form-submit";
import { addLead } from "./actions";

export function LeadDialog({ trigger }: { trigger: ReactElement }) {
  const [open, setOpen] = useState(false);
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(addLead, (res) => {
    if (!res.ok) return;
    toast.success(res.message);
    setOpen(false);
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Thêm khách</DialogTitle>
          <DialogDescription>Dán bài đăng hoặc ghi khách cần gì. AI tự rút tuyến, ngày đi và xếp loại.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Nội dung" wide>
            <Textarea name="content" rows={5} maxLength={3000} className="max-h-60" required placeholder="Vd: Cần xe 7 chỗ đi Vũng Tàu sáng thứ bảy, 6 người..." />
          </Field>
          <Field label="Tên khách">
            <Input name="name" maxLength={120} />
          </Field>
          <Field label="Số điện thoại">
            <Input name="phone" inputMode="tel" maxLength={20} />
          </Field>
          <Field label="Link bài">
            <Input name="url" type="url" placeholder="https://..." />
          </Field>
          <Field label="Nhóm hoặc trang">
            <Input name="source" maxLength={200} />
          </Field>
          {state && !state.ok && (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              {state.error}
            </p>
          )}
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} {pending ? "AI đang đọc" : "Lưu khách"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
