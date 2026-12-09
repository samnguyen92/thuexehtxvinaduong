import Image from "next/image";
import Link from "next/link";
import { Phone, Route, Search } from "lucide-react";

export function SiteHeader({ hotline }: { hotline: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-brand-black/95 text-white backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-md bg-white">
            <Image src="/brand/logo-256.png" alt="" width={30} height={28} />
          </span>
          <span className="leading-tight">
            <span className="block text-[10px] font-medium tracking-wider text-white/60">HTX VẬN TẢI</span>
            <span className="block font-heading text-sm font-bold tracking-wide">VINADUONG</span>
          </span>
        </Link>
        <nav className="ml-auto flex items-center gap-1 text-sm">
          <Link href="/chuyen-xe" className="flex items-center gap-1.5 rounded-md px-3 py-2 text-white/80 hover:bg-white/10 hover:text-white">
            <Route className="size-4" />
            <span className="hidden sm:inline">Chuyến có sẵn</span>
          </Link>
          <Link href="/tra-cuu" className="flex items-center gap-1.5 rounded-md px-3 py-2 text-white/80 hover:bg-white/10 hover:text-white">
            <Search className="size-4" />
            <span className="hidden sm:inline">Tra cứu đơn</span>
          </Link>
          {hotline && (
            <a
              href={`tel:${hotline.replace(/\s/g, "")}`}
              className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 font-medium hover:bg-primary/90"
            >
              <Phone className="size-4" />
              {hotline}
            </a>
          )}
        </nav>
      </div>
    </header>
  );
}
