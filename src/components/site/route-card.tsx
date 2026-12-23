import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { dict, lp, zoneName, type Locale } from "@/i18n";
import { formatVnd } from "@/lib/labels";
import { routePath, type RoutePage } from "@/lib/routes";
import { formatDuration } from "@/lib/time";

/** Một tuyến trong danh sách, bấm vào mở trang tuyến. */
export function RouteCard({ route, lang }: { route: RoutePage; lang: Locale }) {
  const facts = [route.distanceKm && `${route.distanceKm} km`, route.durationMinutes && formatDuration(route.durationMinutes, lang)].filter(Boolean);
  return (
    <Link href={lp(lang, routePath(route))} className="flex h-full flex-col gap-1 rounded-xl border bg-background p-4 transition-colors hover:border-primary">
      <span className="flex flex-wrap items-center gap-x-1.5 font-heading font-semibold">
        {zoneName(route.origin, lang)} <ArrowRight className="size-4 text-primary" /> {zoneName(route.destination, lang)}
      </span>
      {facts.length > 0 && <span className="text-sm text-muted-foreground">{facts.join(" · ")}</span>}
      <span className="mt-auto pt-1 text-sm">
        {dict(lang).home.from} <b className="font-heading text-lg text-primary tabular-nums">{formatVnd(route.from)}</b>
      </span>
    </Link>
  );
}
