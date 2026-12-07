"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { aiTestChat, aiTestReset } from "./actions";

type Msg = { role: "user" | "ai"; text: string };

export function TestChat({ disabled }: { disabled: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();

  function send(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setMsgs((m) => [...m, { role: "user", text: t }]);
    setText("");
    start(async () => {
      const res = await aiTestChat(t);
      if (res.ok) setMsgs((m) => [...m, { role: "ai", text: res.reply }]);
      else toast.error(res.error);
    });
  }

  return (
    <div className="grid gap-3">
      <div className="grid max-h-[28rem] min-h-40 content-start gap-2 overflow-y-auto rounded-lg bg-muted p-3">
        {msgs.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Thử nhắn như khách, vd “Mai mình đi Vũng Tàu 4 người, giá bao nhiêu?”. Chạy thử không tạo đơn thật.
          </p>
        )}
        {msgs.map((m, i) => (
          <p
            key={i}
            className={cn(
              "max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap",
              m.role === "user" ? "justify-self-end bg-primary text-primary-foreground" : "bg-background",
            )}
          >
            {m.text}
          </p>
        ))}
        {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      </div>
      <form onSubmit={send} className="flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nhắn như khách..." disabled={disabled || pending} />
        <Button type="submit" disabled={disabled || pending || !text.trim()} aria-label="Gửi">
          <Send />
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          aria-label="Hội thoại mới"
          onClick={() =>
            start(async () => {
              await aiTestReset();
              setMsgs([]);
            })
          }
        >
          <RotateCcw />
        </Button>
      </form>
    </div>
  );
}
