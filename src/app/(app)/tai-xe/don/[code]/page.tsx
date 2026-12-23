import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentDriver } from "@/lib/driver-auth";

/** Phần xem trước khi dán link vào nhóm chat không được lộ chuyến: chỉ tài xế đăng nhập mới xem đơn. */
export const metadata: Metadata = { title: "Đơn chờ tài xế", robots: { index: false, follow: false } };

/** Link từng đơn trong tin gửi tài xế: đăng nhập rồi thì tới đúng đơn trong danh sách. */
export default async function DriverOrderLink({ params }: PageProps<"/tai-xe/don/[code]">) {
  const code = (await params).code.toUpperCase();
  const valid = /^TX\d{9,}$/.test(code);
  if (!(await getCurrentDriver())) redirect(`/tai-xe/dang-nhap${valid ? `?don=${code}` : ""}`);
  redirect(valid ? `/tai-xe#${code}` : "/tai-xe");
}
