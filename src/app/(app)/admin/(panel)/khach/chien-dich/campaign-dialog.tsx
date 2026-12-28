"use client";

import { useState, type ReactElement } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { useFormSubmit } from "@/lib/use-form-submit";
import { saveCampaign } from "../actions";

export type CampaignValues = { id?: string; name: string; description: string; keywords: string; area: string; runHour: number; maxPerRun: number; enabled: boolean };

export function CampaignDialog({ campaign, trigger }: { campaign: CampaignValues; trigger: ReactElement }) {
  const [open, setOpen] = useState(false);
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(saveCampaign, (res) => {
    if (!res.ok) return;
    toast.success(res.message);
    setOpen(false);
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{campaign.id ? "Sửa chiến dịch" : "Tạo chiến dịch"}</DialogTitle>
          <DialogDescription>AI tìm trên web các nơi có thể cần thuê xe và lấy thông tin liên hệ công khai của họ.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          {campaign.id && <input type="hidden" name="id" value={campaign.id} />}
          <Field label="Tên chiến dịch" wide>
            <Input name="name" defaultValue={campaign.name} maxLength={100} required placeholder="Vd: Khách sạn quận 1" />
          </Field>
          <Field label="Khách cần tìm" wide hint="Ghi rõ ai là khách, họ cần xe để làm gì, và loại nào thì bỏ qua.">
            <Textarea name="description" rows={4} defaultValue={campaign.description} maxLength={2000} required />
          </Field>
          <Field label="Từ khoá" wide hint="Cách nhau bằng dấu phẩy.">
            <Input name="keywords" defaultValue={campaign.keywords} maxLength={500} />
          </Field>
          <Field label="Khu vực" wide>
            <Input name="area" defaultValue={campaign.area} maxLength={200} placeholder="Vd: Quận 1, Quận 3, TP.HCM" />
          </Field>
          <Field label="Giờ chạy mỗi ngày">
            <NativeSelect name="runHour" defaultValue={campaign.runHour}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Số nơi tối đa mỗi lần">
            <Input name="maxPerRun" type="number" min={5} max={20} defaultValue={campaign.maxPerRun} required />
          </Field>
          <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
            <input type="checkbox" name="enabled" defaultChecked={campaign.enabled} className="size-4 accent-primary" />
            Chạy chiến dịch này mỗi ngày
          </label>
          {state && !state.ok && (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              {state.error}
            </p>
          )}
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} {campaign.id ? "Lưu" : "Tạo chiến dịch"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
