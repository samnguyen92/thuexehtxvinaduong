import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db, schema } from "@/db";
import { LEDGER_KIND_LABELS, formatVnd } from "@/lib/labels";
import { driverLedger } from "@/lib/ledger";
import { formatPhone } from "@/lib/phone";
import { reviewStats } from "@/lib/reviews";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { LedgerForm } from "./ledger-form";

export const metadata: Metadata = { title: "Công nợ tài xế" };

export default async function DriverLedgerPage({ params }: PageProps<"/admin/tai-xe/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const driver = await db.query.drivers.findFirst({ where: eq(schema.drivers.id, id) });
  if (!driver) notFound();
  const [{ balance, entries }, rating] = await Promise.all([driverLedger(id, 200), reviewStats(id)]);

  return (
    <>
      <Link href="/admin/tai-xe" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Tài xế
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-2xl font-semibold">{driver.fullName}</h1>
        <span className="text-muted-foreground tabular-nums">{formatPhone(driver.phone)}</span>
        {driver.status === "ACTIVE" ? <Badge className="bg-emerald-600">Hoạt động</Badge> : <Badge variant="destructive">Tạm khoá</Badge>}
        {rating.count > 0 && (
          <span className="text-sm text-muted-foreground">
            Khách chấm {rating.average.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}/5 ({rating.count} chuyến)
          </span>
        )}
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-6">
        <section className="rounded-xl border bg-background p-4">
          <p className="text-sm text-muted-foreground">Số dư công nợ</p>
          <p
            className={cn(
              "font-heading text-3xl font-bold tabular-nums",
              balance > 0 ? "text-destructive" : balance < 0 ? "text-emerald-700" : undefined,
            )}
          >
            {formatVnd(Math.abs(balance))}
          </p>
          <p className="text-sm">
            {balance > 0
              ? "Tài xế cần nộp cho HTX."
              : balance < 0
                ? "HTX cần chuyển cho tài xế (tiền chuyến khách trả toàn bộ cho HTX)."
                : "Không có công nợ."}
          </p>
        </section>

        <section className="rounded-xl border bg-background p-4">
          <h2 className="mb-3 font-medium">Ghi công nợ</h2>
          <LedgerForm driverId={driver.id} />
        </section>

        <section className="min-w-0 rounded-xl border bg-background">
          <h2 className="border-b p-4 font-medium">Lịch sử</h2>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lúc</TableHead>
                  <TableHead>Loại</TableHead>
                  <TableHead>Đơn</TableHead>
                  <TableHead>Ghi chú</TableHead>
                  <TableHead className="text-right">Số tiền</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      Chưa có công nợ.
                    </TableCell>
                  </TableRow>
                )}
                {entries.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap text-xs">{formatDateTime(e.createdAt)}</TableCell>
                    <TableCell>{LEDGER_KIND_LABELS[e.kind]}</TableCell>
                    <TableCell>
                      {e.order && (
                        <Link href={`/admin/don-hang/${e.order.id}`} className="text-primary hover:underline">
                          {e.order.code}
                        </Link>
                      )}
                    </TableCell>
                    <TableCell className="max-w-80 whitespace-normal text-sm text-muted-foreground">{e.note}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", e.amount > 0 ? "text-destructive" : "text-emerald-700")}>
                      {e.amount > 0 ? "+" : "−"}
                      {formatVnd(Math.abs(e.amount))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="border-t p-3 text-xs text-muted-foreground">
            Dấu + : tài xế nợ thêm HTX. Dấu − : giảm nợ của tài xế / HTX nợ tài xế.
          </p>
        </section>
      </div>
    </>
  );
}
