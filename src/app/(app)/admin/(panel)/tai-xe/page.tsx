import type { Metadata } from "next";
import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db, schema } from "@/db";
import { formatVnd } from "@/lib/labels";
import { formatPhone } from "@/lib/phone";
import { DriverDialog } from "./driver-dialog";

export const metadata: Metadata = { title: "Tài xế" };

export default async function DriversPage() {
  const ledger = db
    .select({
      driverId: schema.driverLedger.driverId,
      balance: sql<number>`coalesce(sum(${schema.driverLedger.amount}), 0)::int`.as("balance"),
    })
    .from(schema.driverLedger)
    .groupBy(schema.driverLedger.driverId)
    .as("ledger");

  const drivers = await db
    .select({
      id: schema.drivers.id,
      fullName: schema.drivers.fullName,
      phone: schema.drivers.phone,
      licenseNumber: schema.drivers.licenseNumber,
      status: schema.drivers.status,
      note: schema.drivers.note,
      zaloUserId: schema.drivers.zaloUserId,
      telegramUserId: schema.drivers.telegramUserId,
      balance: sql<number>`coalesce(${ledger.balance}, 0)`,
    })
    .from(schema.drivers)
    .leftJoin(ledger, sql`${ledger.driverId} = ${schema.drivers.id}`)
    .orderBy(asc(schema.drivers.status), asc(schema.drivers.fullName));

  return (
    <>
      <PageHeader
        title="Tài xế"
        description="Chỉ tài xế đang hoạt động mới thấy và nhận được đơn."
        actions={
          <DriverDialog
            trigger={
              <Button>
                <Plus />
                Thêm tài xế
              </Button>
            }
          />
        }
      />
      <div className="rounded-xl border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Họ tên</TableHead>
              <TableHead>Số điện thoại</TableHead>
              <TableHead className="hidden md:table-cell">Liên kết</TableHead>
              <TableHead className="text-right">Công nợ</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {drivers.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  Chưa có tài xế nào.
                </TableCell>
              </TableRow>
            )}
            {drivers.map((d) => (
              <TableRow key={d.id}>
                <TableCell>
                  <Link href={`/admin/tai-xe/${d.id}`} className="font-medium text-primary hover:underline">
                    {d.fullName}
                  </Link>
                  {d.licenseNumber && <p className="text-xs text-muted-foreground">GPLX {d.licenseNumber}</p>}
                </TableCell>
                <TableCell className="tabular-nums">{formatPhone(d.phone)}</TableCell>
                <TableCell className="hidden md:table-cell">
                  <span className="flex flex-wrap gap-1">
                    {d.telegramUserId && <Badge variant="secondary">Telegram</Badge>}
                    {d.zaloUserId && <Badge variant="secondary">Zalo</Badge>}
                    {!d.telegramUserId && !d.zaloUserId && <span className="text-xs text-muted-foreground">Chưa liên kết</span>}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <Link href={`/admin/tai-xe/${d.id}`} className="hover:underline">
                  {d.balance === 0 ? (
                    <span className="text-muted-foreground">0đ</span>
                  ) : d.balance > 0 ? (
                    <span className="text-destructive" title="Tài xế nợ HTX">
                      {formatVnd(d.balance)}
                    </span>
                  ) : (
                    <span className="text-emerald-700" title="HTX nợ tài xế">
                      −{formatVnd(-d.balance)}
                    </span>
                  )}
                  </Link>
                </TableCell>
                <TableCell>
                  {d.status === "ACTIVE" ? (
                    <Badge className="bg-emerald-600">Hoạt động</Badge>
                  ) : (
                    <Badge variant="destructive">Tạm khoá</Badge>
                  )}
                </TableCell>
                <TableCell>
                  <DriverDialog
                    driver={d}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label={`Sửa ${d.fullName}`}>
                        <Pencil />
                      </Button>
                    }
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Công nợ dương: tài xế nợ HTX (phí, phạt huỷ chuyến). Âm: HTX nợ tài xế (khách đã trả toàn bộ cho HTX).
      </p>
    </>
  );
}
