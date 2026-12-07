import type { ReactNode } from "react";

/** Nhãn + ô nhập + gợi ý, dùng trong các form cài đặt. */
export function Field({
  label,
  hint,
  wide,
  children,
}: {
  label: string;
  hint?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={wide ? "grid gap-1.5 sm:col-span-2" : "grid gap-1.5"}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
