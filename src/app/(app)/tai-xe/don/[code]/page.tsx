import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getCurrentDriver } from "@/lib/driver-auth";
import { formatVnd } from "@/lib/labels";
import { claimContact, getPublicOrder } from "@/lib/open-orders";
import { PublicOrderCard } from "../../public-orders";
import { PublicDriverShell } from "../../public-shell";

const load = cache((code: string) => getPublicOrder(code.toUpperCase()));

/** Link từng đơn để gửi vào nhóm Zalo tài xế: phần xem trước hiện tuyến, giờ và tiền tài xế nhận. */
export async function generateMetadata({ params }: PageProps<"/tai-xe/don/[code]">): Promise<Metadata> {
  const o = await load((await params).code);
  const title = o ? `${o.origin} → ${o.destination}, ${o.pickup}` : "Đơn chờ tài xế";
  const description = o
    ? `${o.vehicle} · ${o.passengerCount} khách · tài xế nhận ${formatVnd(o.driverNetIncome)}`
    : "Xem các đơn đang chờ tài xế của HTX Vinaduong.";
  return { title, description, openGraph: { title, description, images: ["/brand/og.png"] }, robots: { index: false, follow: false } };
}

export default async function PublicOrderPage({ params }: PageProps<"/tai-xe/don/[code]">) {
  const { code } = await params;
  const [order, driver, contact] = await Promise.all([load(code), getCurrentDriver(), claimContact()]);
  // Tài xế đã đăng nhập nhận đơn ngay trong danh sách.
  if (order && driver) redirect(`/tai-xe#${order.code}`);
  return (
    <PublicDriverShell>
      {order ? (
        <PublicOrderCard order={order} contact={contact} />
      ) : (
        <p className="rounded-xl border border-dashed bg-background p-8 text-center text-sm text-muted-foreground">
          Đơn này không còn chờ tài xế.
        </p>
      )}
      <Button variant="outline" nativeButton={false} render={<Link href="/tai-xe" />}>
        Xem tất cả đơn đang chờ
      </Button>
    </PublicDriverShell>
  );
}
