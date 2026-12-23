import Image from "next/image";
import Link from "next/link";
import { parseBlocks, parseInline } from "@/lib/article-text";

function Text({ text }: { text: string }) {
  return parseInline(text).map((x, i) => {
    if (x.type === "bold") return <strong key={i}>{x.text}</strong>;
    if (x.type === "text") return x.text;
    const cls = "font-medium text-primary underline underline-offset-4";
    return x.href.startsWith("https:") ? (
      <a key={i} href={x.href} target="_blank" rel="noopener" className={cls}>
        {x.text}
      </a>
    ) : (
      <Link key={i} href={x.href} className={cls}>
        {x.text}
      </Link>
    );
  });
}

/** Nội dung bài cẩm nang. Trang khách và khung xem trước trong quản trị dùng chung nên nhìn giống hệt. */
export function ArticleBody({ body }: { body: string }) {
  return (
    <div className="text-base leading-relaxed break-words sm:text-[17px] sm:leading-8">
      {parseBlocks(body).map((b, i) => {
        switch (b.type) {
          case "h2":
            return (
              <h2 key={i} className="mt-9 font-heading text-xl leading-snug font-semibold first:mt-0 sm:text-2xl">
                <Text text={b.text} />
              </h2>
            );
          case "h3":
            return (
              <h3 key={i} className="mt-6 font-heading text-lg font-semibold first:mt-0">
                <Text text={b.text} />
              </h3>
            );
          case "p":
            return (
              <p key={i} className="mt-4 whitespace-pre-line first:mt-0">
                <Text text={b.text} />
              </p>
            );
          case "image":
            return <Image key={i} src={b.src} alt={b.alt} width={1600} height={1000} sizes="(min-width: 768px) 736px, 100vw" className="mt-6 h-auto w-full rounded-xl border first:mt-0" />;
          default: {
            const List = b.type;
            return (
              <List key={i} className={`mt-4 grid gap-2 pl-6 first:mt-0 marker:text-primary ${b.type === "ul" ? "list-disc" : "list-decimal"}`}>
                {b.items.map((x, j) => (
                  <li key={j}>
                    <Text text={x} />
                  </li>
                ))}
              </List>
            );
          }
        }
      })}
    </div>
  );
}
