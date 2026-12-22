"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ChatStatus } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { readChat, replyChat, setChatStatus, takeChat } from "../actions";

export function ChatControls({ id, status }: { id: string; status: ChatStatus }) {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await fn();
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
    });
  return (
    <div className="flex gap-2">
      {status !== "human" && (
        <Button size="sm" disabled={pending} onClick={() => run(() => takeChat(id))}>
          Tiếp nhận
        </Button>
      )}
      {(status === "human" || status === "waiting") && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setChatStatus(id, "bot"))}>
          Trả cho AI
        </Button>
      )}
      {status !== "closed" && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setChatStatus(id, "closed"))}>
          Đóng
        </Button>
      )}
    </div>
  );
}

export function ReplyBox({ id, status, unread, count }: { id: string; status: ChatStatus; unread: number; count: number }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (unread > 0) void readChat(id);
  }, [id, unread]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [count]);

  const send = () =>
    start(async () => {
      const res = await replyChat(id, text);
      if (res.ok) setText("");
      else toast.error(res.error);
    });
  return (
    <>
      <form
        className="sticky bottom-0 mt-3 grid gap-2 border-t bg-background p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="flex items-end gap-2">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (text.trim() && !pending) send();
              }
            }}
            rows={2}
            maxLength={2000}
            aria-label="Trả lời khách"
            placeholder="Trả lời khách..."
          />
          <Button type="submit" disabled={pending || !text.trim()} aria-label="Gửi">
            {pending ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        </div>
        {status !== "human" && <p className="text-xs text-muted-foreground">Gửi tin là bạn tiếp nhận hội thoại này, AI ngừng trả lời đến khi bạn bấm Trả cho AI.</p>}
      </form>
      {/* Ngoài form: form dính đáy màn hình nên luôn "trong tầm nhìn", cuộn tới nó thì trang không chạy. */}
      <div ref={bottom} />
    </>
  );
}
