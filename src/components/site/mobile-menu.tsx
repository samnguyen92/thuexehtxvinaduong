"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { telHref } from "@/lib/phone";

/** Menu trên điện thoại, máy tính bảng và màn hình hẹp. */
export function MobileMenu({ links, hotline, label }: { links: { href: string; label: string }[]; hotline: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="size-11 hover:bg-white/10 hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white xl:hidden" aria-label={label} />}>
        <Menu className="size-6" />
      </SheetTrigger>
      <SheetContent side="right" className="p-4">
        <SheetTitle className="font-heading text-base font-bold tracking-wide">VINADUONG</SheetTitle>
        <nav className="grid">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="border-b py-3.5 text-base font-medium last:border-0">
              {l.label}
            </Link>
          ))}
        </nav>
        {hotline && (
          <a href={telHref(hotline)} className="mt-auto flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-base font-semibold text-primary-foreground">
            <Phone className="size-5" /> {hotline}
          </a>
        )}
      </SheetContent>
    </Sheet>
  );
}
