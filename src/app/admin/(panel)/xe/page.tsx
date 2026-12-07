import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db, schema } from "@/db";
import { VEHICLE_LABELS } from "@/lib/labels";
import { VehicleDialog } from "./vehicle-dialog";

export const metadata: Metadata = { title: "Xe" };

export default async function VehiclesPage() {
  const vehicles = await db.query.vehicles.findMany({
    orderBy: [asc(schema.vehicles.status), asc(schema.vehicles.vehicleType), asc(schema.vehicles.licensePlate)],
  });

  return (
    <>
      <PageHeader
        title="Xe"
        description="Xe của HTX. Tài xế chọn xe sẽ chạy khi nhận đơn."
        actions={
          <VehicleDialog
            trigger={
              <Button>
                <Plus />
                Thêm xe
              </Button>
            }
          />
        }
      />
      <div className="rounded-xl border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Biển số</TableHead>
              <TableHead>Hạng xe</TableHead>
              <TableHead className="hidden md:table-cell">Dòng xe</TableHead>
              <TableHead className="hidden md:table-cell">Phù hiệu</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {vehicles.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  Chưa có xe nào.
                </TableCell>
              </TableRow>
            )}
            {vehicles.map((v) => (
              <TableRow key={v.id}>
                <TableCell className="font-medium tabular-nums">{v.licensePlate}</TableCell>
                <TableCell>{VEHICLE_LABELS[v.vehicleType]}</TableCell>
                <TableCell className="hidden md:table-cell">
                  {[v.model, v.color, v.year].filter(Boolean).join(" · ") || "—"}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {v.badgeNumber ?? <span className="text-xs text-destructive">Thiếu phù hiệu</span>}
                </TableCell>
                <TableCell>
                  {v.status === "ACTIVE" ? (
                    <Badge className="bg-emerald-600">Hoạt động</Badge>
                  ) : (
                    <Badge variant="secondary">Ngưng</Badge>
                  )}
                </TableCell>
                <TableCell>
                  <VehicleDialog
                    vehicle={v}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label={`Sửa xe ${v.licensePlate}`}>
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
    </>
  );
}
