"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/form-field";
import { ArticleBody } from "@/components/site/article-body";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { coverOf, GUIDE_IMAGES } from "@/lib/guide-images";
import { deleteArticle, saveArticleForm } from "../actions";
import { MAX_BODY, MAX_EXCERPT, MAX_TITLE } from "../limits";

type Article = { id: string; slug: string; title: string; excerpt: string; body: string; zoneId: string | null; published: boolean; slugLocked: boolean };

export function ArticleForm({ article, zones }: { article?: Article; zones: { id: string; name: string; code: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [title, setTitle] = useState(article?.title ?? "");
  const [excerpt, setExcerpt] = useState(article?.excerpt ?? "");
  const [body, setBody] = useState(article?.body ?? "");
  const [zoneId, setZoneId] = useState(article?.zoneId ?? "");
  const cover = coverOf(zones.find((z) => z.id === zoneId)?.code);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);

  // Đóng tab hay tải lại khi chưa lưu thì trình duyệt hỏi lại.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    start(async () => {
      const res = await saveArticleForm(fd);
      if (!res.ok) {
        setError(res.error);
        toast.error(res.error);
        return;
      }
      setError("");
      setDirty(false);
      toast.success(res.message);
      if (!article) router.replace(`/admin/cam-nang/${res.id}`);
    });
  }

  /** Chèn hình thành một dòng riêng, ngay sau dòng đang đặt con trỏ. */
  function insertImage(img: { src: string; alt: string }) {
    const at = bodyRef.current?.selectionEnd ?? body.length;
    const end = body.indexOf("\n", at) < 0 ? body.length : body.indexOf("\n", at);
    const before = body.slice(0, end).trimEnd();
    const after = body.slice(end).trimStart();
    const next = [before, `![${img.alt}](${img.src})`, after].filter(Boolean).join("\n\n");
    if (next.length > MAX_BODY) return void toast.error("Bài đã dài tối đa, không chèn thêm được");
    setBody(next);
    setDirty(true);
    toast.success("Đã chèn hình, xem ở khung xem trước");
  }

  function remove() {
    if (!article || !confirm(`Xoá hẳn bài “${article.title}”? Không lấy lại được.`)) return;
    start(async () => {
      const res = await deleteArticle(article.id);
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.message);
      router.replace("/admin/cam-nang");
    });
  }

  return (
    <form onSubmit={onSubmit} onChange={() => setDirty(true)} className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-2">
      <div className="grid min-w-0 gap-4 rounded-xl border bg-background p-4 sm:p-5">
        {article && <input type="hidden" name="id" value={article.id} />}
        <Field label="Tiêu đề" hint={`${title.length}/${MAX_TITLE} ký tự, nên dưới 60 để Google hiện đủ`}>
          <Input name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={MAX_TITLE} required />
        </Field>
        <Field label="Tóm tắt" hint={`${excerpt.length}/${MAX_EXCERPT} ký tự, hiện ở danh sách bài và kết quả Google`}>
          <Textarea name="excerpt" value={excerpt} onChange={(e) => setExcerpt(e.target.value)} maxLength={MAX_EXCERPT} rows={2} />
        </Field>
        <Field label="Bài nói về nơi nào" hint="Quyết định hình bìa và giá xe ở cuối bài; trang tuyến của nơi này cũng dẫn lại bài">
          <NativeSelect name="zoneId" value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
            <option value="">Không gắn tuyến</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Địa chỉ trang" hint={article?.slugLocked ? "Bài đã từng đăng nên địa chỉ được giữ cố định" : "Để trống thì tự lấy theo tiêu đề"}>
          <Input name="slug" key={article?.slug} defaultValue={article?.slug} placeholder="di-vung-tau-may-gio" readOnly={article?.slugLocked} className={article?.slugLocked ? "bg-muted" : ""} />
        </Field>
        <Field label="Nội dung" hint="## Mục lớn · ### Mục nhỏ · - gạch đầu dòng · **chữ đậm** · [chữ hiện ra](/thue-xe). Cách một dòng trống để sang đoạn mới.">
          <Textarea ref={bodyRef} name="body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={MAX_BODY} className="field-sizing-fixed h-[55svh] font-mono text-sm leading-relaxed" />
        </Field>
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer text-sm font-medium">Chèn hình vào bài</summary>
          <p className="mt-2 text-xs text-muted-foreground">Đặt con trỏ trong ô nội dung ở chỗ muốn chèn, rồi bấm vào hình.</p>
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {GUIDE_IMAGES.map((img) => (
              <li key={img.src}>
                <button type="button" title={img.alt} onClick={() => insertImage(img)} className="block w-full overflow-hidden rounded-md border hover:border-primary focus-visible:outline-2 focus-visible:outline-primary">
                  <Image src={img.src} alt={img.alt} width={320} height={200} className="aspect-[8/5] w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        </details>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {/* Nút đầu tiên cũng là nút chạy khi bấm Enter: chỉ lưu, không đăng. */}
          <Button type="submit" name="intent" value="save" variant={article?.published ? "default" : "outline"} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />} {article?.published ? "Lưu và cập nhật web" : "Lưu nháp"}
          </Button>
          {article?.published ? (
            <Button type="submit" name="intent" value="unpublish" variant="outline" disabled={pending}>
              Gỡ khỏi web
            </Button>
          ) : (
            <Button type="submit" name="intent" value="publish" disabled={pending}>
              Đăng lên web
            </Button>
          )}
          {article?.published && (
            <a href={`/cam-nang/${article.slug}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 px-2 text-sm text-primary underline">
              Xem trên web <ExternalLink className="size-3.5" />
            </a>
          )}
          {article && (
            <Button type="button" variant="destructive" disabled={pending} onClick={remove} className="ml-auto">
              Xoá bài
            </Button>
          )}
        </div>
      </div>
      <section aria-label="Xem trước" className="min-w-0 rounded-xl border bg-background p-4 sm:p-6">
        <p className="mb-4 text-xs font-medium text-muted-foreground">Xem trước</p>
        <p className="font-heading text-2xl leading-tight font-bold text-balance break-words sm:text-3xl">{title || "Tiêu đề bài"}</p>
        {excerpt && <p className="mt-3 text-muted-foreground">{excerpt}</p>}
        <Image src={cover.src} alt={cover.alt} width={1200} height={630} className="mt-5 h-auto w-full rounded-2xl" />
        <div className="mt-6">
          <ArticleBody body={body} />
        </div>
      </section>
    </form>
  );
}
