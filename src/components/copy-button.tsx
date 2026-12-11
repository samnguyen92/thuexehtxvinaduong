"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";

export function CopyButton({
  text,
  label,
  size = "sm",
  variant = "outline",
  className,
}: {
  text: string;
  label?: string;
  size?: "sm" | "default" | "icon-sm" | "xs";
  variant?: "outline" | "ghost" | "secondary" | "default";
  className?: string;
}) {
  const [done, setDone] = useState(false);
  const t = useT().common;
  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={className}
      aria-label={label ?? t.copy}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          toast.success(t.copied);
          setTimeout(() => setDone(false), 1500);
        } catch {
          toast.error(t.copyFailed);
        }
      }}
    >
      {done ? <Check /> : <Copy />}
      {label && size !== "icon-sm" && label}
    </Button>
  );
}
