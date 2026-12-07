import Link from "next/link";
import type { Company } from "@/lib/settings";

export function SiteFooter({ company }: { company: Company }) {
  const lines = [
    company.taxCode && `Mã số thuế: ${company.taxCode}`,
    company.transportLicense && `Giấy phép kinh doanh vận tải: ${company.transportLicense}`,
    company.address && `Địa chỉ: ${company.address}`,
    company.hotline && `Hotline: ${company.hotline}`,
    company.email && `Email: ${company.email}`,
  ].filter(Boolean);
  return (
    <footer className="bg-brand-black text-white/70">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm sm:grid-cols-[2fr_1fr]">
        <div>
          <p className="font-heading text-base font-semibold text-white">{company.name}</p>
          <ul className="mt-2 space-y-1">
            {lines.map((l) => (
              <li key={l as string}>{l}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <Link href="/chinh-sach" className="hover:text-white">
            Chính sách đặt xe & huỷ chuyến
          </Link>
          <Link href="/tra-cuu" className="hover:text-white">
            Tra cứu đơn
          </Link>
          <Link href="/tai-xe" className="hover:text-white">
            Dành cho tài xế HTX
          </Link>
        </div>
      </div>
      <p className="border-t border-white/10 py-4 text-center text-xs text-white/40">
        © {new Date().getFullYear()} {company.shortName}. Xe hợp đồng có phù hiệu, hợp đồng vận chuyển điện tử cho mọi chuyến.
      </p>
    </footer>
  );
}
