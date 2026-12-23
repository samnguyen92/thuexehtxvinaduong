"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsUpDown, KeyRound, LogOut, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { logout } from "@/app/(app)/admin/login/actions";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav-items";

type ShellUser = { name: string; email: string };
/** Số việc chờ hiện cạnh mục menu, theo href. */
type Badges = Record<string, number>;

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-3 px-5">
      <span className="grid size-10 place-items-center overflow-hidden rounded-lg bg-white">
        <Image src="/brand/logo-256.png" alt="" width={36} height={33} />
      </span>
      <span className="leading-tight">
        <span className="block text-[11px] font-medium tracking-wide text-sidebar-foreground/55">
          THUÊ XE
        </span>
        <span className="block font-heading text-base font-bold tracking-wide text-white">VINADUONG</span>
      </span>
    </Link>
  );
}

function Nav({ badges, onNavigate }: { badges: Badges; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-0.5 px-3">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
            )}
          >
            {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-sidebar-primary" />}
            <Icon className={cn("size-4 shrink-0", active ? "text-sidebar-primary" : "text-sidebar-foreground/50")} />
            {item.label}
            {badges[item.href] > 0 && (
              <span className="ml-auto rounded-full bg-primary px-1.5 text-xs font-medium text-white">{badges[item.href]}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function UserMenu({ name, email, onNavigate }: ShellUser & { onNavigate?: () => void }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sidebar-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar-primary text-xs font-semibold text-sidebar-primary-foreground">
          {initials || "?"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="block truncate text-xs text-sidebar-foreground/55">Quản trị viên</span>
        </span>
        <ChevronsUpDown className="size-4 text-sidebar-foreground/50" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-60">
        {/* Base UI: GroupLabel phải nằm trong Group. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block truncate font-medium text-foreground">{name}</span>
            <span className="block truncate text-xs font-normal">{email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/admin/cai-dat#mat-khau" onClick={onNavigate} />}>
          <KeyRound />
          Đổi mật khẩu
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => logout()}>
          <LogOut />
          Đăng xuất
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarBody({ user, badges, onNavigate }: { user: ShellUser; badges: Badges; onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-sidebar py-5">
      <Brand />
      <div className="mt-7 flex-1 overflow-y-auto">
        <Nav badges={badges} onNavigate={onNavigate} />
      </div>
      <div className="border-t border-sidebar-border px-3 pt-3">
        <UserMenu {...user} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

export function AdminShell({ user, badges, children }: { user: ShellUser; badges: Badges; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-svh bg-muted/40">
      <aside className="fixed inset-y-0 left-0 hidden w-64 lg:block">
        <SidebarBody user={user} badges={badges} />
      </aside>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-sidebar px-4 lg:hidden">
        <Button
          variant="ghost"
          size="icon"
          className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-white"
          onClick={() => setOpen(true)}
          aria-label="Mở menu"
        >
          <Menu className="size-5" />
        </Button>
        <span className="font-heading font-bold tracking-wide text-white">VINADUONG</span>
      </header>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 border-none p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Menu điều hướng</SheetTitle>
          <SidebarBody user={user} badges={badges} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <main className="lg:pl-64">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </div>
  );
}
