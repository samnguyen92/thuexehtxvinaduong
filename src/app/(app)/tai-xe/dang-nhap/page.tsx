import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentDriver } from "@/lib/driver-auth";
import { DriverLoginForm } from "./login-form";

export const metadata: Metadata = { title: "Tài xế đăng nhập", robots: { index: false, follow: false } };

export default async function DriverLoginPage() {
  if (await getCurrentDriver()) redirect("/tai-xe");
  return (
    <main className="grid min-h-svh place-items-center bg-brand-black p-4">
      <div className="w-full max-w-sm rounded-2xl bg-background p-6">
        <div className="mb-6 flex flex-col items-center text-center">
          <Image src="/brand/logo-256.png" alt="HTX Vận tải Vinaduong" width={72} height={67} priority />
          <h1 className="mt-3 font-heading text-xl font-semibold">Tài xế HTX Vinaduong</h1>
          <p className="text-sm text-muted-foreground">Đăng nhập bằng số điện thoại và mã 6 số admin cấp</p>
        </div>
        <DriverLoginForm />
        <p className="mt-4 text-center text-sm">
          <Link href="/tai-xe" className="text-muted-foreground underline">
            Xem đơn đang chờ, không cần đăng nhập
          </Link>
        </p>
      </div>
    </main>
  );
}
