import type { Metadata } from "next";
import Link from "next/link";
import { desc } from "drizzle-orm";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { formatDateTime } from "@/lib/time";
import { DeleteImage, ImageForm } from "./image-form";

export const metadata: Metadata = { title: "Hình ảnh" };
// Model vẽ một ảnh có thể mất hơn một phút.
export const maxDuration = 180;

export default async function AdminImages() {
  await requireAdmin();
  const t = schema.siteImages;
  const [ai, rows] = await Promise.all([
    getSetting("ai"),
    db.select({ id: t.id, prompt: t.prompt, width: t.width, height: t.height, bytes: t.bytes, costUsd: t.costUsd, createdAt: t.createdAt }).from(t).orderBy(desc(t.createdAt)),
  ]);
  const total = rows.reduce((s, r) => s + Number(r.costUsd), 0);
  return (
    <>
      <PageHeader title="Hình ảnh" description="Tạo ảnh phong cảnh bằng AI cho website. Ảnh tạo ở đây chưa hiện cho khách. Xe, tài xế và giấy tờ của HTX nên dùng ảnh chụp thật." />
      <div className="grid gap-6">
        {!ai.apiKey && (
          <p className="rounded-xl border border-destructive/40 bg-background p-4 text-sm">
            Chưa có API key OpenRouter. Nhập ở mục{" "}
            <Link href="/admin/ai" className="text-primary underline">
              AI đặt xe
            </Link>{" "}
            rồi quay lại.
          </p>
        )}
        <ImageForm disabled={!ai.apiKey} />
        <section className="grid gap-3">
          <h2 className="font-semibold">
            Ảnh đã tạo ({rows.length}){total > 0 && <span className="font-normal text-muted-foreground"> · đang giữ, tốn {total.toFixed(2).replace(".", ",")} USD</span>}
          </h2>
          {rows.length === 0 && <p className="rounded-xl border bg-background p-10 text-center text-sm text-muted-foreground">Chưa có ảnh nào.</p>}
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((r) => (
              <li key={r.id} className="grid content-start gap-2 overflow-hidden rounded-xl border bg-background pb-3">
                <a href={`/api/anh/${r.id}`} target="_blank" rel="noopener" title="Mở ảnh cỡ đầy đủ">
                  {/* Ảnh đã nén sẵn và chỉ quản trị xem, không cần next/image. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/anh/${r.id}`} alt={r.prompt.slice(0, 150)} width={r.width} height={r.height} loading="lazy" className="aspect-[4/3] w-full bg-muted object-contain" />
                </a>
                <p className="line-clamp-2 px-3 text-sm">{r.prompt}</p>
                <p className="px-3 text-xs text-muted-foreground">
                  {formatDateTime(r.createdAt)} · {r.width}×{r.height} · {Math.round(r.bytes / 1024)} KB
                </p>
                <div className="flex gap-2 px-3">
                  <Button size="sm" variant="outline" nativeButton={false} render={<a href={`/api/anh/${r.id}`} download={`vinaduong-${r.id.slice(0, 8)}.webp`} />}>
                    <Download /> Tải về
                  </Button>
                  <DeleteImage id={r.id} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
