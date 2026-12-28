"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CopyButton } from "@/components/copy-button";
import { Field } from "@/components/form-field";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { assign } from "../actions";

/** Câu trả lời soạn sẵn: sửa tại chỗ rồi chép, bản sửa không được lưu. */
export function ReplyDraft({ text }: { text: string }) {
  const [edited, setEdited] = useState<{ base: string; value: string } | null>(null);
  // Thông tin khách đổi thì câu trả lời mới thay bản đang sửa.
  const value = edited?.base === text ? edited.value : text;
  return (
    <section className="grid gap-2 rounded-xl border bg-background p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">Câu trả lời soạn sẵn</h2>
        <CopyButton text={value} size="icon-sm" label="Sao chép câu trả lời" />
      </div>
      <Textarea value={value} onChange={(e) => setEdited({ base: text, value: e.target.value })} rows={5} aria-label="Câu trả lời soạn sẵn" />
      <p className="text-xs text-muted-foreground">Đọc lại rồi tự gửi cho khách. Hệ thống không tự nhắn cho ai.</p>
    </section>
  );
}

export function AssignSelect({ id, users, assigneeId, assigneeName }: { id: string; users: { id: string; name: string }[]; assigneeId: string | null; assigneeName: string | null }) {
  const [pending, start] = useTransition();
  // Người nhận trong nhóm Telegram có thể không có tài khoản quản trị.
  const outside = !assigneeId && assigneeName;
  return (
    <section className="rounded-xl border bg-background p-4">
      <Field label="Người phụ trách">
        <NativeSelect
          defaultValue={assigneeId ?? (outside ? "tg" : "")}
          disabled={pending}
          onChange={(e) => {
            const to = e.target.value;
            if (to === "tg") return;
            start(async () => {
              const res = await assign(id, to);
              if (res.ok) toast.success(res.message);
              else toast.error(res.error);
            });
          }}
        >
          <option value="">Chưa ai nhận</option>
          {outside && <option value="tg">{assigneeName} (nhận trong Telegram)</option>}
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </section>
  );
}
