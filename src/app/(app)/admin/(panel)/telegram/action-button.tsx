"use client";

import { useTransition, type ComponentProps, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";

/** Nút chạy một server action rồi hiện kết quả. */
export function ActionButton({
  action,
  confirmText,
  children,
  ...props
}: { action: () => Promise<ActionResult>; confirmText?: string; children: ReactNode } & Pick<ComponentProps<typeof Button>, "variant" | "size">) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      {...props}
      disabled={pending}
      onClick={() => {
        if (confirmText && !confirm(confirmText)) return;
        start(async () => {
          const res = await action();
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        });
      }}
    >
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}
