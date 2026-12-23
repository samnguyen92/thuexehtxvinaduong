"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Mục menu có bảng thả xuống (máy tính). Bảng luôn nằm trong HTML để Google thấy link bên trong. */
export function NavMenu({ href, label, children, className }: { href: string; label: string; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <div className={cn("flex items-center rounded-md text-white/80 hover:bg-white/10 hover:text-white", open && "bg-white/10 text-white")}>
        <Link href={href} onClick={() => setOpen(false)} className="py-2 pl-3">
          {label}
        </Link>
        <button type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen(true)} className="py-2.5 pr-2.5 pl-1">
          <ChevronDown className={cn("size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
        </button>
      </div>
      <div className={cn("absolute top-full left-0 pt-3", !open && "invisible opacity-0")} onClick={() => setOpen(false)}>
        <div className={cn("rounded-2xl border bg-background p-3 font-normal text-foreground shadow-2xl", className)}>{children}</div>
      </div>
    </div>
  );
}
