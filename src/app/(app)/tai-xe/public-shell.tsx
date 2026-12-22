import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { LogIn } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Button } from "@/components/ui/button";

/** Khung trang tài xế khi chưa đăng nhập. */
export function PublicDriverShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh bg-muted/40">
      <AutoRefresh seconds={30} />
      <header className="sticky top-0 z-30 bg-brand-black text-white">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
          <Link href="/" aria-label="Trang chủ" className="grid size-9 place-items-center rounded-md bg-white">
            <Image src="/brand/logo-256.png" alt="" width={30} height={28} />
          </Link>
          <Link href="/tai-xe" className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-semibold">Đơn chờ tài xế</span>
            <span className="block text-xs text-white/60">HTX Vinaduong</span>
          </Link>
          <Button size="sm" nativeButton={false} render={<Link href="/tai-xe/dang-nhap" />}>
            <LogIn /> Đăng nhập
          </Button>
        </div>
      </header>
      <main className="mx-auto grid max-w-xl gap-3 px-4 py-4">{children}</main>
    </div>
  );
}
