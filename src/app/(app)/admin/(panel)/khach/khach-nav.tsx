import Link from "next/link";
import { cn } from "@/lib/utils";

const PAGES = [
  { href: "/admin/khach", label: "Hộp thư khách" },
  { href: "/admin/khach/chien-dich", label: "Chiến dịch quét web" },
  { href: "/admin/khach/cai-dat", label: "Cài đặt, tiện ích Chrome" },
];

/** Chuyển giữa ba trang của mục Tìm khách. */
export function KhachNav({ current }: { current: string }) {
  return (
    <nav className="mb-4 flex flex-wrap gap-2">
      {PAGES.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={p.href === current ? "page" : undefined}
          className={cn("rounded-full border px-3 py-1.5 text-sm", p.href === current ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:text-foreground")}
        >
          {p.label}
        </Link>
      ))}
    </nav>
  );
}
