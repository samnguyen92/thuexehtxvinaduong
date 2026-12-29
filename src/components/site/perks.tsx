import { BadgeCheck, CarFront, Repeat, Tag } from "lucide-react";
import { dict, type Locale } from "@/i18n";

/** Ba ý chính kèm icon dưới tiêu đề, đặt trên nền tối. Có khứ hồi giảm giá thì thêm ý thứ tư. */
export function Perks({ lang, returnPercent = 0, className = "" }: { lang: Locale; returnPercent?: number; className?: string }) {
  const h = dict(lang).home;
  const perks = [
    { icon: CarFront, text: h.perks.whole },
    { icon: Tag, text: h.perks.allIn },
    { icon: BadgeCheck, text: h.perks.badge },
    ...(returnPercent > 0 ? [{ icon: Repeat, text: h.perkReturn(returnPercent) }] : []),
  ];
  return (
    <ul className={`mt-5 gap-2 sm:mt-8 sm:max-w-xl sm:gap-4 ${perks.length > 3 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"} ${className || "grid"}`}>
      {perks.map(({ icon: Icon, text }) => (
        <li key={text} className="flex flex-col items-center gap-2 text-center text-xs leading-snug font-medium sm:items-start sm:text-left sm:text-base">
          <span className="grid size-11 place-items-center rounded-xl bg-primary sm:size-14">
            <Icon className="size-6 sm:size-7" />
          </span>
          {text}
        </li>
      ))}
    </ul>
  );
}
