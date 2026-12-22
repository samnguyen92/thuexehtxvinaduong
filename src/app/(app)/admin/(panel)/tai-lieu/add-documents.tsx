"use client";

import { useState, useTransition } from "react";
import { FileUp, Link2, Loader2, Type } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { useFormSubmit } from "@/lib/use-form-submit";
import { addFile, addUrl, saveText } from "./actions";
import { FILE_TYPES, MAX_DOC_CHARS, MAX_FILE_BYTES } from "./limits";

/** Form chỉ xoá nội dung đã nhập khi lưu thành công; lỗi thì giữ để sửa. */
function useAddForm(fn: (prev: ActionResult | undefined, fd: FormData) => Promise<ActionResult>) {
  const [version, setVersion] = useState(0);
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(fn, (res) => {
    if (!res.ok) return;
    toast.success(res.message);
    setVersion((v) => v + 1);
  });
  return { version, onSubmit, pending, error: state && !state.ok ? state.error : null };
}

export function AddDocuments({ files }: { files: { id: string; title: string }[] }) {
  const url = useAddForm(addUrl);
  const text = useAddForm(saveText);
  return (
    <section className="rounded-xl border bg-background p-4">
      <h2 className="mb-3 font-medium">Thêm tài liệu</h2>
      <Tabs defaultValue="file">
        <TabsList className="w-full">
          <TabsTrigger value="file">
            <FileUp /> File
          </TabsTrigger>
          <TabsTrigger value="url">
            <Link2 /> Link web
          </TabsTrigger>
          <TabsTrigger value="text">
            <Type /> Văn bản
          </TabsTrigger>
        </TabsList>
        <TabsContent value="file" className="pt-3">
          <Upload files={files} />
        </TabsContent>
        <TabsContent value="url" className="pt-3">
          <form key={url.version} onSubmit={url.onSubmit} className="grid gap-3">
            <Field label="Địa chỉ trang web" hint="Chỉ đọc đúng trang này, không đọc các trang con.">
              <Input name="url" type="url" placeholder="https://..." required />
            </Field>
            <Submit pending={url.pending} error={url.error} label="Thêm link" />
          </form>
        </TabsContent>
        <TabsContent value="text" className="pt-3">
          <form key={text.version} onSubmit={text.onSubmit} className="grid gap-3">
            <Field label="Tiêu đề">
              <Input name="title" maxLength={200} placeholder="Vd: Quy định hành lý" required />
            </Field>
            <Field label="Nội dung">
              <Textarea name="content" rows={8} maxLength={MAX_DOC_CHARS} className="max-h-80" required />
            </Field>
            <Submit pending={text.pending} error={text.error} label="Lưu văn bản" />
          </form>
        </TabsContent>
      </Tabs>
    </section>
  );
}

function Submit({ pending, error, label }: { pending: boolean; error: string | null; label: string }) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {label}
      </Button>
    </>
  );
}

function Upload({ files }: { files: { id: string; title: string }[] }) {
  const [pending, start] = useTransition();
  const [current, setCurrent] = useState("");
  const [errors, setErrors] = useState<string[]>([]);

  const upload = (picked: File[]) =>
    start(async () => {
      const failed: string[] = [];
      let added = 0;
      for (const file of picked) {
        if (file.size > MAX_FILE_BYTES) {
          failed.push(`${file.name}: vượt quá 4 MB`);
          continue;
        }
        const title = file.name.replace(/\.[^.]+$/, "").normalize("NFC");
        const old = files.find((f) => f.title === title);
        if (old && !confirm(`Đã có tài liệu “${title}”. Thay nội dung cũ bằng file mới?`)) continue;
        setCurrent(file.name);
        const fd = new FormData();
        fd.set("file", file);
        if (old) fd.set("replaceId", old.id);
        try {
          const res = await addFile(fd);
          if (res.ok) added++;
          else failed.push(`${file.name}: ${res.error}`);
        } catch {
          failed.push(`${file.name}: không tải lên được, thử lại`);
        }
      }
      setCurrent("");
      setErrors(failed);
      if (added) toast.success(`Đã nạp ${added} file`);
    });

  return (
    <div className="grid gap-3">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center focus-within:border-primary hover:border-primary/50 has-disabled:cursor-default has-disabled:opacity-60">
        {pending ? <Loader2 className="size-6 animate-spin text-muted-foreground" /> : <FileUp className="size-6 text-muted-foreground" />}
        <span className="text-sm font-medium break-all">{current ? `Đang đọc ${current}` : "Bấm để chọn file"}</span>
        <span className="text-xs text-muted-foreground">PDF, DOCX, TXT, MD, CSV · tối đa 4 MB mỗi file</span>
        <input
          type="file"
          multiple
          accept={FILE_TYPES}
          disabled={pending}
          className="sr-only"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (picked.length) upload(picked);
          }}
        />
      </label>
      {errors.length > 0 && (
        <ul role="alert" className="grid gap-1 text-sm break-words text-destructive">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
