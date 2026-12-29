import { Luggage, Users } from "lucide-react";
import { dict, type Locale } from "@/i18n";

/** Số khách và hành lý hợp nhất của một hạng xe, kèm icon. */
export function CarFacts({ vehicle, lang, className = "mt-3" }: { vehicle: string; lang: Locale; className?: string }) {
  const all = dict(lang).home.fleetFacts;
  if (!(vehicle in all)) return null;
  const [people, bags] = all[vehicle as keyof typeof all];
  return (
    <ul className={`grid gap-2 text-sm font-medium sm:flex sm:gap-6 sm:text-base ${className}`}>
      <li className="flex items-center gap-2">
        <Users className="size-5 shrink-0 text-primary" /> {people}
      </li>
      <li className="flex items-center gap-2">
        <Luggage className="size-5 shrink-0 text-primary" /> {bags}
      </li>
    </ul>
  );
}
