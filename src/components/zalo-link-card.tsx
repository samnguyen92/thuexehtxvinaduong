import type { ReactNode } from "react";
import { MessageCircle } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { dict, type Locale } from "@/i18n";
import { cn } from "@/lib/utils";

/** Hướng dẫn gửi mã liên kết vào Zalo OA để nhận thông báo. */
export function ZaloLinkCard({
  code,
  oaUrl,
  title,
  children,
  className,
  lang = "vi",
}: {
  lang?: Locale;
  code: string;
  oaUrl: string;
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  const t = dict(lang).zalo;
  return (
    <div className={cn("rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm", className)}>
      <p className="flex items-center gap-2 font-medium text-sky-950">
        <MessageCircle className="size-4" />
        {title}
      </p>
      {children && <div className="mt-1 text-sky-900/80">{children}</div>}
      <ol className="mt-3 grid gap-1 text-sky-950">
        <li>
          {t.step1(Boolean(oaUrl))} <b>{t.follow}</b>.
        </li>
        <li>
          {t.step2} <b className="font-mono text-base tracking-widest">{code}</b>
        </li>
      </ol>
      <div className="mt-3 flex flex-wrap gap-2">
        <CopyButton text={code} label={t.copyCode} />
        {oaUrl && (
          <Button
            size="sm"
            className="bg-sky-600 hover:bg-sky-700"
            nativeButton={false}
            render={<a href={oaUrl} target="_blank" rel="noopener" />}
          >
            {t.openOa}
          </Button>
        )}
      </div>
    </div>
  );
}
