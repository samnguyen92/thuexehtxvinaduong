import type { Metadata } from "next";
import Link from "next/link";
import { Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { listOpenEmptyTrips } from "@/lib/empty-trips";
import { TripCard } from "@/components/site/trip-card";
import { getBookingData } from "@/lib/site";

export const metadata: Metadata = {
  title: "Chuyến có sẵn",
  description: "Chuyến tài xế HTX Vinaduong đã lên lịch: chọn tuyến, giờ chạy hợp với bạn, đặt là giữ chỗ ngay.",
};

export default async function TripsPage({ searchParams }: PageProps<"/chuyen-xe">) {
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
        <p className="text-sm font-medium tracking-wider text-primary">ĐẶT LÀ CÓ XE</p>
        <h1 className="font-heading text-2xl font-bold sm:text-3xl">Chuyến có sẵn</h1>
        <p className="mt-2 text-muted-foreground">
          Tài xế HTX đã lên lịch các chuyến dưới đây. Chọn chuyến hợp tuyến và giờ, đặt là giữ chỗ ngay, không cần chờ tài
          xế nhận. Cọc qua VietQR như đặt xe thường.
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
          <p className="text-muted-foreground">Hiện chưa có chuyến{from || to ? " cho tuyến này" : ""}. Bạn vẫn có thể đặt xe theo giờ mình chọn và tự trả giá.</p>
          <Button render={<Link href="/#dat-xe" />} nativeButton={false}>
            Đặt xe, tự trả giá
          </Button>
        </div>
      ) : (
        <ul className="grid gap-3">
          {trips.map((t) => (
            <li key={t.id}>
              <TripCard trip={t} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
