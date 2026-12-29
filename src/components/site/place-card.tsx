import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { dict, lp, zoneName, type Locale } from "@/i18n";
import { formatVnd } from "@/lib/labels";
import { routePath, type RoutePage } from "@/lib/routes";
import { placePhoto } from "@/lib/site-photos";
import { formatDuration } from "@/lib/time";

/** Thẻ điểm đến có ảnh và giá từng hạng xe trên trang chủ, bấm vào mở trang tuyến. */
export function PlaceCard({ route, lang }: { route: RoutePage; lang: Locale }) {
  const h = dict(lang).home;
  const facts = [route.distanceKm && `${route.distanceKm} km`, route.durationMinutes && formatDuration(route.durationMinutes, lang)].filter(Boolean);
  return (
    <Link href={lp(lang, routePath(route))} className="group relative isolate flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-2xl bg-brand-black p-4 text-white shadow-md transition-shadow hover:shadow-xl sm:aspect-[4/3] sm:p-5">
      <Image src={placePhoto(route.destination.code)} alt="" fill sizes="(min-width: 1024px) 368px, 50vw" className="-z-10 object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
      <span className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/45 to-black/10" />
      <span className="font-heading text-lg leading-tight font-bold sm:text-2xl">{zoneName(route.destination, lang)}</span>
      {facts.length > 0 && <span className="mt-1 text-xs text-white/80 sm:text-sm">{facts.join(" · ")}</span>}
      <span className="mt-2 flex items-end justify-between gap-2">
        <span className="grid grow gap-0.5 text-xs sm:grow-0 sm:text-sm">
          {route.prices.map((p) => (
            <span key={p.vehicleType} className="flex items-baseline justify-between gap-2 sm:gap-4">
              <span className="text-white/85">{h.seats[p.vehicleType as keyof typeof h.seats]}</span>
              <b className="font-heading text-sm tabular-nums sm:text-lg">{formatVnd(p.price)}</b>
            </span>
          ))}
        </span>
        <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-primary sm:grid">
          <ArrowRight className="size-4" />
        </span>
      </span>
    </Link>
  );
}
