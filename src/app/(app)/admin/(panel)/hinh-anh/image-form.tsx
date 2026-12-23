"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { createImage, deleteImage } from "./actions";
import { IMAGE_MODELS, MAX_PROMPT, PRESETS, RATIOS } from "./presets";

export function ImageForm({ disabled }: { disabled: boolean }) {
  const [prompt, setPrompt] = useState("");
  const [ratio, setRatio] = useState<string>("4:3");
  const [model, setModel] = useState<string>(IMAGE_MODELS[0].value);
  const [pending, start] = useTransition();

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    start(async () => {
      try {
        const res = await createImage({ prompt, ratio, model });
        if (res.ok) toast.success(res.message);
        else toast.error(res.error);
      } catch {
        toast.error("Mất kết nối khi đang tạo ảnh. Tải lại trang xem ảnh đã có chưa trước khi thử lại.");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 rounded-xl border bg-background p-4 sm:p-5">
      <div className="grid gap-2">
        <p className="text-sm font-medium">Chọn mẫu mô tả có sẵn</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button key={p.label} type="button" size="sm" variant={prompt === p.prompt ? "default" : "outline"} disabled={pending} onClick={() => { setPrompt(p.prompt); setRatio(p.ratio); }}>
              {p.label}
            </Button>
          ))}
        </div>
      </div>
      <Field label="Mô tả ảnh" hint="Viết tiếng Việt bình thường. Sửa mẫu có sẵn thoải mái.">
        <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={MAX_PROMPT} rows={6} required disabled={pending} />
      </Field>
      <Field label="Model vẽ ảnh">
        <NativeSelect value={model} onChange={(e) => setModel(e.target.value)} disabled={pending}>
          {IMAGE_MODELS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Khổ ảnh">
        <NativeSelect value={ratio} onChange={(e) => setRatio(e.target.value)} disabled={pending}>
          {RATIOS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={disabled || pending || !prompt.trim()}>
          {pending ? <Loader2 className="animate-spin" /> : <Sparkles />} {pending ? "Đang tạo, có thể mất 1–2 phút..." : "Tạo ảnh"}
        </Button>
        <p className="text-xs text-muted-foreground">Mỗi ảnh tốn khoảng {IMAGE_MODELS.find((m) => m.value === model)?.cost} USD trong tài khoản OpenRouter.</p>
      </div>
    </form>
  );
}

export function DeleteImage({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="destructive"
      disabled={pending}
      onClick={() => {
        if (!confirm("Xoá hẳn ảnh này? Không lấy lại được.")) return;
        start(async () => {
          const res = await deleteImage(id);
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        });
      }}
    >
      <Trash2 /> Xoá
    </Button>
  );
}
