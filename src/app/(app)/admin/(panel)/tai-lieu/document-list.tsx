"use client";

import { useState, useTransition } from "react";
import { FileText, Globe, Loader2, Type } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { DocumentSource } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { useFormSubmit } from "@/lib/use-form-submit";
import { deleteDocument, getDocumentContent, reloadUrl, saveText, setDocumentActive } from "./actions";
import { MAX_DOC_CHARS } from "./limits";

type Doc = { id: string; title: string; source: DocumentSource; sourceUrl: string | null; charCount: number; active: boolean; updatedAt: string };

const ICON = { file: FileText, url: Globe, text: Type };

export function DocumentList({ docs }: { docs: Doc[] }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<{ id: string; title: string; content: string } | null>(null);
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await fn();
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
    });
  const open = (doc: Doc) =>
    start(async () => {
      const content = await getDocumentContent(doc.id);
      if (content === null) toast.error("Tài liệu này đã bị xoá");
      else setEditing({ id: doc.id, title: doc.title, content });
    });

  return (
    <section className="min-w-0 rounded-xl border bg-background">
      <h2 className="border-b p-4 font-medium">Đã nạp ({docs.length})</h2>
      <ul className="divide-y">
        {docs.length === 0 && <li className="p-10 text-center text-sm text-muted-foreground">Chưa có tài liệu nào.</li>}
        {docs.map((doc) => {
          const Icon = ICON[doc.source];
          return (
            <li key={doc.id} className="flex gap-3 p-4 text-sm">
              <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="grid min-w-0 flex-1 gap-1">
                <p className="font-medium break-words">
                  {doc.title} {!doc.active && <Badge variant="secondary">Đang tắt</Badge>}
                </p>
                {doc.sourceUrl && (
                  <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer" className="truncate text-xs text-primary underline">
                    {doc.sourceUrl}
                  </a>
                )}
                <p className="text-xs text-muted-foreground">
                  {doc.charCount.toLocaleString("vi-VN")} ký tự · cập nhật {doc.updatedAt}
                </p>
                <div className="mt-1 flex flex-wrap gap-2">
                  <Button size="xs" variant="outline" disabled={pending} onClick={() => open(doc)}>
                    Xem / sửa
                  </Button>
                  {doc.source === "url" && (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={pending}
                      onClick={() => confirm("Tải lại nội dung từ trang web? Những chỗ bạn đã sửa tay sẽ mất.") && run(() => reloadUrl(doc.id))}
                    >
                      Tải lại
                    </Button>
                  )}
                  <Button size="xs" variant="outline" disabled={pending} onClick={() => run(() => setDocumentActive(doc.id, !doc.active))}>
                    {doc.active ? "Tắt" : "Bật"}
                  </Button>
                  <Button
                    size="xs"
                    variant="destructive"
                    disabled={pending}
                    onClick={() => confirm(`Xoá hẳn tài liệu “${doc.title}”?`) && run(() => deleteDocument(doc.id))}
                  >
                    Xoá
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-3xl">{editing && <EditForm doc={editing} onDone={() => setEditing(null)} />}</DialogContent>
      </Dialog>
    </section>
  );
}

function EditForm({ doc, onDone }: { doc: { id: string; title: string; content: string }; onDone: () => void }) {
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(saveText, (res) => {
    if (!res.ok) return;
    toast.success(res.message);
    onDone();
  });
  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <DialogHeader>
        <DialogTitle>Xem / sửa tài liệu</DialogTitle>
        <DialogDescription>Đây là phần chữ AI đọc được. Sửa chỗ sai hoặc bỏ phần không muốn khách biết.</DialogDescription>
      </DialogHeader>
      <input type="hidden" name="id" value={doc.id} />
      <Field label="Tiêu đề">
        <Input name="title" defaultValue={doc.title} maxLength={200} required />
      </Field>
      <Field label="Nội dung">
        <Textarea name="content" defaultValue={doc.content} maxLength={MAX_DOC_CHARS} className="field-sizing-fixed h-[50svh]" required />
      </Field>
      {state && !state.ok && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Lưu
        </Button>
      </DialogFooter>
    </form>
  );
}
