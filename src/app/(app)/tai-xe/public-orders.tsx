"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, MessageCircle, Phone, Send, Users } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/copy-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { formatVnd } from "@/lib/labels";
import type { PublicOrder } from "@/lib/open-orders";

type Contact = { oaUrl: string; hotline: string; telegramUrl: string };

/** Danh sách đơn cho người chưa đăng nhập, lọc theo tuyến và hạng xe. */
export function PublicOrderList({ orders, contact }: { orders: PublicOrder[]; contact: Contact }) {
  const [route, setRoute] = useState("");
  const [vehicle, setVehicle] = useState("");
  const routeOf = (o: PublicOrder) => `${o.origin} → ${o.destination}`;
  const routes = [...new Set(orders.map(routeOf))].sort((a, b) => a.localeCompare(b, "vi"));
  const vehicles = [...new Map(orders.map((o) => [o.vehicleType, o.vehicle]))];
  // Tuyến đang lọc có thể hết đơn sau khi trang tự cập nhật: bỏ lọc thay vì hiện trống.
  const activeRoute = routes.includes(route) ? route : "";
  const activeVehicle = vehicles.some(([k]) => k === vehicle) ? vehicle : "";
  const list = orders.filter((o) => (!activeRoute || routeOf(o) === activeRoute) && (!activeVehicle || o.vehicleType === activeVehicle));

  if (!orders.length) {
    return (
      <p className="rounded-xl border border-dashed bg-background p-8 text-center text-sm text-muted-foreground">
        Hiện chưa có đơn nào đang chờ. Trang tự cập nhật.
      </p>
    );
  }
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <NativeSelect aria-label="Lọc theo tuyến" value={activeRoute} onChange={(e) => setRoute(e.target.value)}>
          <option value="">Tất cả tuyến</option>
          {routes.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Lọc theo loại xe" value={activeVehicle} onChange={(e) => setVehicle(e.target.value)}>
          <option value="">Tất cả loại xe</option>
          {vehicles.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </div>
      {list.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Không có đơn phù hợp bộ lọc.</p>}
      {list.map((o) => (
        <PublicOrderCard key={o.code} order={o} contact={contact} />
      ))}
    </>
  );
}

export function PublicOrderCard({ order: o, contact }: { order: PublicOrder; contact: Contact }) {
  return (
    <article className="grid gap-3 rounded-xl border bg-background p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex flex-wrap items-center gap-x-1.5 font-heading text-lg font-semibold">
            {o.origin} <ArrowRight className="size-4 text-muted-foreground" /> {o.destination}
          </p>
          <p className="text-xs text-muted-foreground" suppressHydrationWarning>
            <Link href={`/tai-xe/don/${o.code}`} className="underline">
              {o.code}
            </Link>{" "}
            · đăng {o.posted}
          </p>
        </div>
        <Badge variant="outline">{o.vehicle}</Badge>
      </div>
      <ul className="grid gap-1.5 text-sm">
        <li className="flex gap-2">
          <CalendarClock className="size-4 shrink-0 text-muted-foreground" /> {o.pickup}
        </li>
        <li className="flex gap-2">
          <Users className="size-4 shrink-0 text-muted-foreground" /> {o.passengerCount} khách
        </li>
      </ul>
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-3 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">Giá khách trả</p>
          <p className="font-semibold tabular-nums">{formatVnd(o.totalPrice)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Tài xế nhận (sau phí {o.feePercent}%)</p>
          <p className="font-semibold text-emerald-700 tabular-nums">{formatVnd(o.driverNetIncome)}</p>
        </div>
      </div>
      {contact.telegramUrl && (
        <Button
          size="lg"
          className="h-11 w-full"
          nativeButton={false}
          render={<a href={`${contact.telegramUrl}${o.code}`} target="_blank" rel="noopener" />}
        >
          <Send /> Nhận qua Telegram
        </Button>
      )}
      <ZaloClaimDialog order={o} contact={contact} />
    </article>
  );
}

function ZaloClaimDialog({ order: o, contact }: { order: PublicOrder; contact: Contact }) {
  const message = `NHAN ${o.code}`;
  return (
    <Dialog>
      <DialogTrigger render={<Button size="lg" variant={contact.telegramUrl ? "outline" : "default"} className="h-11 w-full" />}>
        <MessageCircle /> Nhận qua Zalo
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Nhận đơn {o.code} qua Zalo</DialogTitle>
          <DialogDescription>HTX xác nhận với bạn qua Zalo rồi mới giao đơn. Đơn chưa giữ cho bạn đến lúc đó.</DialogDescription>
        </DialogHeader>
        <ol className="grid list-decimal gap-2 pl-5 text-sm">
          <li>
            Sao chép tin:
            <span className="mt-1 flex items-center justify-between gap-2 rounded-lg bg-muted p-2 pl-3">
              <b className="font-mono">{message}</b>
              <CopyButton text={message} label="Sao chép" />
            </span>
          </li>
          <li>{contact.oaUrl ? "Mở Zalo của HTX, dán tin và gửi." : "Tìm Zalo OA của HTX, dán tin và gửi."}</li>
          <li>Trả lời họ tên, SĐT, biển số xe khi được hỏi.</li>
        </ol>
        {contact.oaUrl && (
          <Button
            size="lg"
            className="h-11 bg-sky-600 hover:bg-sky-700"
            nativeButton={false}
            render={
              <a
                href={contact.oaUrl}
                target="_blank"
                rel="noopener"
                onClick={() => {
                  // Không chờ: chờ xong mới mở thì trình duyệt chặn cửa sổ mới.
                  navigator.clipboard?.writeText(message).then(
                    () => toast.success("Đã sao chép tin, dán vào Zalo để gửi"),
                    () => toast.error("Không sao chép được, hãy gõ tin trên"),
                  );
                }}
              />
            }
          >
            <MessageCircle /> Sao chép & mở Zalo
          </Button>
        )}
        {contact.hotline && (
          <Button variant="outline" nativeButton={false} render={<a href={`tel:${contact.hotline.replace(/\s/g, "")}`} />}>
            <Phone /> Gọi HTX {contact.hotline}
          </Button>
        )}
        <p className="text-center text-sm text-muted-foreground">
          Đã có tài khoản tài xế?{" "}
          <Link href="/tai-xe/dang-nhap" className="text-primary underline">
            Đăng nhập để nhận ngay
          </Link>
        </p>
      </DialogContent>
    </Dialog>
  );
}
