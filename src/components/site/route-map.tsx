import { Building2, Flag, Home, Lightbulb, MapPin, Milestone, Mountain, Ship, SignpostBig, Waves, type LucideIcon } from "lucide-react";
import type { LegKind } from "@/i18n/zone-guides";

const LEG_ICONS: Record<LegKind, LucideIcon> = { expressway: Milestone, road: SignpostBig, ferry: Ship, bridge: Waves, pass: Mountain, town: Building2 };

type End = { name: string; title: string; places: string[] };

/** Sơ đồ đường đi: điểm đón, các chặng chính, điểm trả. Điện thoại xếp dọc, máy tính xếp ngang. */
export function RouteMap({ from, to, via, tip, note }: { from: End; to: End; via: [LegKind, string][]; tip?: string; note: string }) {
  const stops = [
    { icon: Home, name: from.name, end: true },
    ...via.map(([kind, name]) => ({ icon: LEG_ICONS[kind], name, end: false })),
    { icon: Flag, name: to.name, end: true },
  ];
  return (
    <div className="mt-6 overflow-hidden rounded-2xl border bg-background">
      <ol className="flex flex-col bg-[#fbe9e2] p-5 sm:flex-row sm:px-6 sm:py-8">
        {stops.map(({ icon: Icon, name, end }, i) => (
          <li key={i} className="relative flex flex-1 items-center gap-4 pb-5 last:pb-0 sm:flex-col sm:gap-3 sm:pb-0 sm:text-center">
            {/* Nét đứt nối sang chặng sau. */}
            {i < stops.length - 1 && <span aria-hidden className="absolute top-12 bottom-0 left-6 border-l-2 border-dashed border-primary/50 sm:top-6 sm:right-[calc(-50%+1.75rem)] sm:bottom-auto sm:left-[calc(50%+1.75rem)] sm:border-t-2 sm:border-l-0" />}
            <span className={`grid size-12 shrink-0 place-items-center rounded-full ${end ? "bg-primary text-primary-foreground" : "border-2 border-primary/30 bg-background text-primary"}`}>
              <Icon className="size-6" />
            </span>
            <span className={`text-brand-black sm:px-2 ${end ? "font-heading text-lg leading-tight font-bold" : "text-sm font-medium text-balance"}`}>{name}</span>
          </li>
        ))}
      </ol>
      <div className="grid gap-6 p-5 sm:grid-cols-2 sm:p-6">
        {[from, to].map((x) => x.places.length > 0 && (
          <div key={x.title}>
            <h3 className="font-heading font-semibold">{x.title}</h3>
            <ul className="mt-3 flex flex-wrap gap-2 text-sm">
              {x.places.map((p) => (
                <li key={p} className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5">
                  <MapPin className="size-3.5 shrink-0 text-primary" /> {p}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <ul className="grid gap-2 text-sm text-muted-foreground sm:col-span-2">
          {tip && (
            <li className="flex gap-2">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-primary" /> {tip}
            </li>
          )}
          <li className="flex gap-2">
            <Home className="mt-0.5 size-4 shrink-0 text-primary" /> {note}
          </li>
        </ul>
      </div>
    </div>
  );
}
