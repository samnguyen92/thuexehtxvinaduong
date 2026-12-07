import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, Car, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { listOpenEmptyTrips } from "@/lib/empty-trips";
import { VEHICLE_LABELS, formatVnd } from "@/lib/labels";
import { getBookingData } from "@/lib/site";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = {
  title: "Chuyến xe rỗng giá rẻ",
  description: "Đi ghép chiều về của tài xế HTX Vinaduong: bao cả xe, giá rẻ hơn tới một nửa, đặt là giữ chỗ ngay.",
};

export default async function EmptyTripsPage({ searchParams }: PageProps<"/xe-rong">) {
  const sp = await searchParams;
  const from = typeof sp.di === "string" ? sp.di : "";
  const to = typeof sp.den === "string" ? sp.den : "";
  const [{ zones }, trips] = await Promise.all([
    getBookingData(),
    listOpenEmptyTrips({ originZoneId: from || undefined, destinationZoneId: to || undefined }),
  ]);

  return (
    <main className="mx-auto grid max-w-3xl gap-5 px-4 py-8">
      <div>
        <p className="text-sm font-medium tracking-wider text-primary">GIÁ RẺ HƠN TỚI MỘT NỬA</p>
        <h1 className="font-heading text-2xl font-bold sm:text-3xl">Chuyến xe rỗng</h1>
        <p className="mt-2 text-muted-foreground">
          Tài xế HTX chạy chiều về không có khách nên bán rẻ cả xe. Chọn giờ đón trong khung tài xế đưa ra, đặt là giữ chỗ
          ngay, cọc qua VietQR như đặt xe thường.
        </p>
      </div>

      <form className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 rounded-xl border bg-background p-3">
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">Từ</span>
          <NativeSelect name="di" defaultValue={from}>
            <option value="">Tất cả</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">Đến</span>
          <NativeSelect name="den" defaultValue={to}>
            <option value="">Tất cả</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <Button type="submit">Lọc</Button>
      </form>

      {trips.length === 0 ? (
        <div className="grid justify-items-center gap-3 rounded-xl border border-dashed bg-background p-8 text-center">
          <Route className="size-8 text-muted-foreground" />
          <p className="text-muted-foreground">Hiện chưa có chuyến xe rỗng{from || to ? " cho tuyến này" : ""}. Bạn vẫn có thể đặt xe và tự trả giá.</p>
          <Button render={<Link href="/#dat-xe" />} nativeButton={false}>
            Đặt xe, tự trả giá
          </Button>
        </div>
      ) : (
        <ul className="grid gap-3">
          {trips.map((t) => {
            const saving = t.referencePrice - t.price;
            return (
              <li key={t.id}>
                <Link
                  href={`/xe-rong/${t.id}`}
                  className="grid gap-2 rounded-xl border bg-background p-4 transition-colors hover:border-primary sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div className="grid gap-1">
                    <p className="flex items-center gap-2 font-heading text-lg font-semibold">
                      {t.originZone.name} <ArrowRight className="size-4 text-primary" /> {t.destinationZone.name}
                    </p>
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <CalendarClock className="size-4" /> Đón {formatDateTime(t.departFrom)} – {formatDateTime(t.departTo).slice(-5)}
                      {formatDateTime(t.departTo).slice(0, -6) !== formatDateTime(t.departFrom).slice(0, -6) &&
                        ` (${formatDateTime(t.departTo).slice(0, -6)})`}
                    </p>
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Car className="size-4" /> {VEHICLE_LABELS[t.vehicle.vehicleType]}
                      {t.vehicle.model ? ` · ${t.vehicle.model}` : ""}
                    </p>
                    {t.note && <p className="text-sm">{t.note}</p>}
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:grid sm:justify-items-end">
                    <div className="sm:text-right">
                      <p className="font-heading text-xl font-bold text-primary">{formatVnd(t.price)}</p>
                      {saving > 0 && (
                        <p className="text-xs text-muted-foreground">
                          <span className="line-through">{formatVnd(t.referencePrice)}</span> · rẻ hơn {formatVnd(saving)}
                        </p>
                      )}
                    </div>
                    <span className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">Đặt chuyến</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
