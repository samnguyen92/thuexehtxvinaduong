import { ChevronDown, type LucideIcon } from "lucide-react";

type Item = { id?: string; q: string; a: string };

/** icons: icon theo id câu hỏi, không truyền thì chỉ có chữ. */
export function FaqList({ items, icons = {} }: { items: Item[]; icons?: Record<string, LucideIcon> }) {
  return (
    <div className="mt-6 divide-y rounded-xl border bg-background">
      {items.map((f) => {
        const Icon = f.id ? icons[f.id] : undefined;
        return (
          <details key={f.q} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-medium [&::-webkit-details-marker]:hidden">
              {Icon && (
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
              )}
              <span className="flex-1">{f.q}</span>
              <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <p className={`pr-4 pb-4 text-muted-foreground ${Icon ? "pl-16" : "pl-4"}`}>{f.a}</p>
          </details>
        );
      })}
    </div>
  );
}

/** Hỏi đáp dạng dữ liệu có cấu trúc cho Google. */
export const faqJsonLd = (items: Item[]) => ({
  "@type": "FAQPage",
  mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});
