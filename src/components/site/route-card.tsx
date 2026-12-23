import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { dict, lp, zoneName, type Locale } from "@/i18n";
import { formatVnd } from "@/lib/labels";
import { HUB_CODE, routePath, type RoutePage } from "@/lib/routes";
import { placePhoto } from "@/lib/site-photos";
import { formatDuration } from "@/lib/time";

/** Một tuyến trong danh sách, bấm vào mở trang tuyến. */
export function RouteCard({ route, lang }: { route: RoutePage; lang: Locale }) {
  const facts = [route.distanceKm && `${route.distanceKm} km`, route.durationMinutes && formatDuration(route.durationMinutes, lang)].filter(Boolean);
  // Tuyến về TP.HCM dùng ảnh của tỉnh xuất phát.
  const place = route.destination.code === HUB_CODE ? route.origin.code : route.destination.code;
  return (
    <Link href={lp(lang, routePath(route))} className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-background transition-colors hover:border-primary">
      <span className="relative block aspect-[16/9] overflow-hidden bg-muted">
        <Image src={placePhoto(place)} alt="" fill sizes="(min-width: 1024px) 368px, (min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
      </span>
      <span className="flex flex-1 flex-col gap-1 p-4">
        <span className="flex flex-wrap items-center gap-x-1.5 font-heading font-semibold">
          {zoneName(route.origin, lang)} <ArrowRight className="size-4 text-primary" /> {zoneName(route.destination, lang)}
        </span>
        {facts.length > 0 && <span className="text-sm text-muted-foreground">{facts.join(" · ")}</span>}
        <span className="mt-auto pt-1 text-sm">
          {dict(lang).home.from} <b className="font-heading text-lg text-primary tabular-nums">{formatVnd(route.from)}</b>
        </span>
      </span>
    </Link>
  );
}
