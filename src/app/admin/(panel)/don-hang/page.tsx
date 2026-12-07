import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Đơn đặt xe" };

export default function OrdersPage() {
  return (
    <>
      <PageHeader title="Đơn đặt xe" description="Theo dõi và điều phối đơn theo trạng thái." />
      <div className="grid place-items-center rounded-xl border border-dashed bg-background p-12 text-center">
        <ClipboardList className="size-10 text-muted-foreground" />
        <p className="mt-3 font-medium">Chưa có đơn nào</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Trang đặt xe cho khách và luồng tài xế nhận đơn sẽ có ở giai đoạn 1. Trước mắt, hãy nhập
          tài xế, xe, bảng giá và thông tin công ty.
        </p>
      </div>
    </>
  );
}
