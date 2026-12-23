import { ChevronDown } from "lucide-react";

type Item = { q: string; a: string };

export function FaqList({ items }: { items: Item[] }) {
  return (
    <div className="mt-6 divide-y rounded-xl border bg-background">
      {items.map((f) => (
        <details key={f.q} className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 font-medium [&::-webkit-details-marker]:hidden">
            {f.q}
            <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <p className="px-4 pb-4 text-muted-foreground">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

/** Hỏi đáp dạng dữ liệu có cấu trúc cho Google. */
export const faqJsonLd = (items: Item[]) => ({
  "@type": "FAQPage",
  mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});
