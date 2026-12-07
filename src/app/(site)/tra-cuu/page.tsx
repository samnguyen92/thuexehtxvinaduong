import type { Metadata } from "next";
import { LookupForm } from "./lookup-form";

export const metadata: Metadata = { title: "Tra cứu đơn" };

export default function LookupPage() {
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-2xl border bg-background p-6">
        <h1 className="font-heading text-2xl font-bold">Tra cứu đơn đặt xe</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">Nhập mã đơn và số điện thoại bạn dùng khi đặt xe.</p>
        <LookupForm />
      </div>
    </main>
  );
}
