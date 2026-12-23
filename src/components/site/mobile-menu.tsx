"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Menu, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { telHref } from "@/lib/phone";

type NavLink = { href: string; label: string };

/** Menu trên điện thoại, máy tính bảng và màn hình hẹp. */
export function MobileMenu({
  book,
  groups,
  links,
  driver,
  hotline,
  label,
}: {
  book: NavLink;
  groups: { title: string; links: NavLink[] }[];
  links: NavLink[];
  driver: NavLink;
  hotline: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="size-11 hover:bg-white/10 hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white xl:hidden" aria-label={label} />}>
        <Menu className="size-6" />
      </SheetTrigger>
      <SheetContent side="right" className="gap-3 overflow-y-auto p-4 whitespace-normal">
        <SheetTitle className="font-heading text-base font-bold tracking-wide">VINADUONG</SheetTitle>
        <Link href={book.href} onClick={close} className="flex h-12 shrink-0 items-center justify-center rounded-full bg-primary text-base font-semibold text-primary-foreground">
          {book.label}
        </Link>
        <nav className="text-base font-medium">
          {groups.map((g, i) => (
            <details key={g.title} open={i === 0} className="group border-b">
              <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 [&::-webkit-details-marker]:hidden">
                {g.title} <ChevronDown className="size-5 text-muted-foreground group-open:rotate-180" />
              </summary>
              <ul className="grid grid-cols-2 gap-x-3 pb-3 text-sm font-normal">
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} onClick={close} className="flex min-h-11 items-center text-muted-foreground hover:text-primary">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={close} className="block border-b py-3.5">
              {l.label}
            </Link>
          ))}
          <Link href={driver.href} onClick={close} className="block py-3.5 text-sm font-normal text-muted-foreground">
            {driver.label}
          </Link>
        </nav>
        {hotline && (
          <a href={telHref(hotline)} className="mt-auto flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border border-primary text-base font-semibold text-primary">
            <Phone className="size-5" /> {hotline}
          </a>
        )}
      </SheetContent>
    </Sheet>
  );
}
