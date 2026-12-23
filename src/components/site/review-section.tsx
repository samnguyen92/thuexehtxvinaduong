import { dict, zoneName, type Locale } from "@/i18n";
import type { PublicReview } from "@/lib/reviews";
import { Stars } from "./stars";

/** Nhận xét của khách đã đi. Chưa có nhận xét nào thì không hiện gì. */
export function ReviewSection({ reviews, rating, lang }: { reviews: PublicReview[]; rating: { count: number; average: number } | null; lang: Locale }) {
  if (!reviews.length) return null;
  const t = dict(lang).reviews;
  const number = (n: number) => n.toLocaleString(lang === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: 1 });
  const month = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "vi-VN", { timeZone: "Asia/Ho_Chi_Minh", month: lang === "en" ? "short" : "numeric", year: "numeric" });
  return (
    <section className="mx-auto max-w-6xl px-4 pt-12 sm:pt-16">
      <h2 className="font-heading text-2xl font-bold text-balance sm:text-3xl">{t.title}</h2>
      {rating ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-muted-foreground">
          <Stars rating={rating.average} label={t.stars(number(rating.average))} />
          <span>{t.average(number(rating.average), rating.count)}</span>
        </p>
      ) : (
        <p className="mt-2 text-muted-foreground">{t.intro}</p>
      )}
      <ul className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {reviews.map((r) => (
          <li key={r.id} className="flex min-w-0 flex-col gap-3 rounded-xl border bg-background p-5">
            <Stars rating={r.rating} label={t.stars(String(r.rating))} />
            <blockquote className="flex-1 leading-relaxed break-words whitespace-pre-line">{r.comment}</blockquote>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{r.displayName}</span>
              <br />
              {zoneName(r.origin, lang)} → {zoneName(r.destination, lang)}
              {r.completedAt && ` · ${month.format(r.completedAt)}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
