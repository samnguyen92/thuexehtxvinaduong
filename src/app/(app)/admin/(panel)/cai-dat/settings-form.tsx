"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";
import { useFormSubmit } from "@/lib/use-form-submit";

/** Khung một nhóm cài đặt: tiêu đề, các ô nhập và nút Lưu. */
export function SettingsForm({
  title,
  description,
  action,
  submitLabel = "Lưu",
  children,
}: {
  title: string;
  description?: string;
  action: (prev: ActionResult | undefined, fd: FormData) => Promise<ActionResult>;
  submitLabel?: string;
  children: ReactNode;
}) {
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(action, (res) => {
    if (res.ok) toast.success(res.message);
  });
  return (
    <form onSubmit={onSubmit} className="rounded-xl border bg-background">
      <div className="border-b p-4">
        <h2 className="font-medium">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="grid gap-4 p-4 sm:grid-cols-2">{children}</div>
      <div className="flex items-center justify-end gap-3 border-t p-4">
        {state && !state.ok && <p className="text-sm text-destructive">{state.error}</p>}
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
