"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { useFormSubmit } from "@/lib/use-form-submit";
import { deleteFaq, saveFaq } from "./actions";

type Faq = { id?: string; question: string; answer: string; active?: boolean };

/** Thêm / sửa một câu trả lời mẫu. Không có id: thêm mới (có thể điền sẵn từ hội thoại). */
export function FaqDialog({ faq, trigger }: { faq?: Faq; trigger: string }) {
  const [open, setOpen] = useState(false);
  const [deleting, start] = useTransition();
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(saveFaq, (res) => {
    if (res.ok) {
      toast.success(res.message);
      setOpen(false);
    }
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="xs" variant="outline" />}>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{faq?.id ? "Sửa câu trả lời mẫu" : "Thêm câu trả lời mẫu"}</DialogTitle>
          <DialogDescription>AI dùng câu này cho mọi khách hỏi cùng ý. Bỏ tên, SĐT, địa chỉ và link đơn của khách.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-3">
          {faq?.id && <input type="hidden" name="id" value={faq.id} />}
          <Field label="Khách hỏi">
            <Input name="question" defaultValue={faq?.question} maxLength={500} required />
          </Field>
          <Field label="Trả lời">
            <Textarea name="answer" defaultValue={faq?.answer} rows={6} maxLength={2000} required />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" value="1" defaultChecked={faq?.active ?? true} className="size-4" /> Đang dùng
          </label>
          {state && !state.ok && <p className="text-sm text-destructive">{state.error}</p>}
          <DialogFooter>
            {faq?.id && (
              <Button
                type="button"
                variant="destructive"
                disabled={deleting || pending}
                onClick={() =>
                  confirm("Xoá câu trả lời mẫu này?") &&
                  start(async () => {
                    const res = await deleteFaq(faq.id!);
                    if (res.ok) toast.success(res.message);
                    else toast.error(res.error);
                  })
                }
              >
                Xoá
              </Button>
            )}
            <Button type="submit" disabled={pending || deleting}>
              {pending && <Loader2 className="animate-spin" />} Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
