"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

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
  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={className}
      aria-label={label ?? "Sao chép"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          toast.success("Đã sao chép");
          setTimeout(() => setDone(false), 1500);
        } catch {
          toast.error("Không sao chép được, hãy chọn và sao chép tay");
        }
      }}
    >
      {done ? <Check /> : <Copy />}
      {label && size !== "icon-sm" && label}
    </Button>
  );
}
