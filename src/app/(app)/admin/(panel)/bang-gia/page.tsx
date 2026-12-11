import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { ArrowRight, Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db, schema } from "@/db";
import { VEHICLE_LABELS, VEHICLE_TYPES, formatVnd } from "@/lib/labels";
import { DeleteRouteButton } from "./delete-route-button";
import { RouteDialog, type RouteValues } from "./route-dialog";
import { ZonePanel } from "./zone-panel";

export const metadata: Metadata = { title: "Vùng & bảng giá" };

export default async function PricingPage() {
  const [zones, prices] = await Promise.all([
    db.query.zones.findMany({ orderBy: [asc(schema.zones.sortOrder), asc(schema.zones.name)] }),
    db.query.routePrices.findMany(),
  ]);
  const zoneById = new Map(zones.map((z) => [z.id, z]));

  // Gom 3 hạng xe của cùng một tuyến (có hướng) thành một dòng.
  const routes = new Map<string, RouteValues>();
  for (const p of prices) {
    const key = `${p.originZoneId}>${p.destinationZoneId}`;
    const r = routes.get(key) ?? {
      originZoneId: p.originZoneId,
      destinationZoneId: p.destinationZoneId,
      distanceKm: p.distanceKm,
      durationMinutes: p.durationMinutes,
      prices: {},
    };
    if (p.active) r.prices[p.vehicleType] = p.basePrice;
    routes.set(key, r);
  }
  const order = (id: string) => zoneById.get(id)?.sortOrder ?? 999;
  const rows = [...routes.values()].sort(
    (a, b) => order(a.originZoneId) - order(b.originZoneId) || order(a.destinationZoneId) - order(b.destinationZoneId),
  );
  const zoneOptions = zones.map((z) => ({ id: z.id, name: z.name }));
  const name = (id: string) => zoneById.get(id)?.name ?? "?";

  return (
    <>
      <PageHeader
        title="Vùng & bảng giá"
        description="Giá tham khảo trọn gói một chiều. Khách được trả giá thấp hơn trong giới hạn ở mục Cài đặt."
        actions={
          <RouteDialog
            zones={zoneOptions}
            trigger={
              <Button>
                <Plus />
                Thêm tuyến
              </Button>
            }
          />
        }
      />
      <div className="grid min-w-0 grid-cols-1 gap-6">
        <ZonePanel zones={zones} />
        <div className="rounded-xl border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tuyến</TableHead>
                <TableHead className="hidden sm:table-cell">Quãng đường</TableHead>
                {VEHICLE_TYPES.map((t) => (
                  <TableHead key={t} className="text-right">
                    {VEHICLE_LABELS[t]}
                  </TableHead>
                ))}
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                    Chưa có tuyến nào.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((r) => {
                const label = `${name(r.originZoneId)} → ${name(r.destinationZoneId)}`;
                return (
                  <TableRow key={`${r.originZoneId}>${r.destinationZoneId}`}>
                    <TableCell className="font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        {name(r.originZoneId)}
                        <ArrowRight className="size-3.5 text-muted-foreground" />
                        {name(r.destinationZoneId)}
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                      {[
                        r.distanceKm && `${r.distanceKm} km`,
                        r.durationMinutes &&
                          `~${Math.floor(r.durationMinutes / 60)}g${r.durationMinutes % 60 ? `${r.durationMinutes % 60}p` : ""}`,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </TableCell>
                    {VEHICLE_TYPES.map((t) => (
                      <TableCell key={t} className="text-right tabular-nums">
                        {r.prices[t] ? formatVnd(r.prices[t]) : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                    ))}
                    <TableCell className="text-right">
                      <RouteDialog
                        zones={zoneOptions}
                        route={r}
                        trigger={
                          <Button variant="ghost" size="icon" aria-label={`Sửa giá ${label}`}>
                            <Pencil />
                          </Button>
                        }
                      />
                      <DeleteRouteButton
                        originZoneId={r.originZoneId}
                        destinationZoneId={r.destinationZoneId}
                        label={label}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </>
  );
}
