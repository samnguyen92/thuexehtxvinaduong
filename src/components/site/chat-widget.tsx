"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, Phone, RotateCcw, SendHorizontal, X } from "lucide-react";
import { useLang, useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

type Msg = { id: string; role: "user" | "bot" | "staff"; content: string };
type Status = "bot" | "waiting" | "human" | "closed";

const STORAGE_KEY = "vd_chat";

/** Mã bí mật của khách, giữ trong trình duyệt để mở lại đúng đoạn chat. */
function visitorId(renew = false) {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!renew && saved && /^[A-Za-z0-9_-]{20,64}$/.test(saved)) return saved;
  } catch {
    /* trình duyệt chặn bộ nhớ: mã chỉ sống tới khi tải lại trang */
  }
  const id = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, "-").replace(/\//g, "_");
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* bỏ qua */
  }
  return id;
}

/** Chữ thường, riêng link http(s) bấm được. Link đơn hiện gọn bằng mã đơn. */
function Linkified({ text, orderLabel }: { text: string; orderLabel: string }) {
  return text.split(/(https?:\/\/[^\s<>"]+)/g).map((part, i) => {
    if (i % 2 === 0) return part;
    const url = part.replace(/[).,;:!?]+$/, "");
    const code = url.match(/\/don\/(TX\d+)/)?.[1];
    return (
      <span key={i}>
        <a href={url} target="_blank" rel="noopener" className="font-medium break-all text-primary underline">
          {code ? `${orderLabel} ${code}` : url.replace(/^https?:\/\//, "")}
        </a>
        {part.slice(url.length)}
      </span>
    );
  });
}

/** Khung chat AI trên trang khách: báo giá, đặt xe, chuyển nhân viên. */
export function ChatWidget({ welcome, hotline, oaUrl }: { welcome: string; hotline: string; oaUrl: string }) {
  const t = useT().chat;
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [status, setStatus] = useState<Status>("bot");
  const [pending, setPending] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const visitor = useRef<string | null>(null);
  const sending = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);

  const refresh = useCallback(async () => {
    const id = (visitor.current ??= visitorId());
    try {
      const res = await fetch("/api/chat", { headers: { "x-chat-visitor": id }, cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { status: Status; messages: Msg[] };
      // Đang gửi tin, hoặc khách vừa bắt đầu đoạn mới: kết quả này đã cũ.
      if (sending.current || visitor.current !== id) return;
      setMessages(data.messages);
      setStatus(data.status);
    } catch {
      /* mất mạng tạm thời: lần sau tải lại */
    }
  }, []);

  // Mở khung thì tải lịch sử; chờ nhân viên thì tải dày hơn.
  useEffect(() => {
    if (!open) return;
    const first = setTimeout(() => void refresh(), 0);
    inputRef.current?.focus();
    const timer = setInterval(
      () => document.visibilityState === "visible" && void refresh(),
      status === "waiting" || status === "human" ? 5000 : 20_000,
    );
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [open, status, refresh]);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ block: "end" });
  }, [open, messages.length, pending]);

  function close() {
    setOpen(false);
    requestAnimationFrame(() => openRef.current?.focus());
  }

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || sending.current) return;
    sending.current = true;
    setInput("");
    setError(null);
    setPending(text);
    const id = (visitor.current ??= visitorId());
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-chat-visitor": id },
        body: JSON.stringify({ text, lang }),
      });
      if (res.ok) {
        const data = (await res.json()) as { status: Status; messages: Msg[] };
        setMessages(data.messages);
        setStatus(data.status);
      } else {
        setError(res.status === 429 ? t.tooFast : res.status === 409 ? t.stillReplying : res.status === 404 ? t.off : t.failed);
        setInput(text);
      }
    } catch {
      setError(t.failed);
      setInput(text);
    } finally {
      sending.current = false;
      setPending(null);
      inputRef.current?.focus();
    }
  }

  if (!open) {
    return (
      <button
        ref={openRef}
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-4 z-40 flex h-12 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-white shadow-lg hover:bg-primary/90"
      >
        <MessageCircle className="size-5" /> {t.open}
      </button>
    );
  }

  const empty = messages.length === 0 && !pending;
  return (
    <section
      role="dialog"
      aria-label={t.title}
      onKeyDown={(e) => e.key === "Escape" && close()}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-background text-sm shadow-2xl sm:inset-auto sm:right-4 sm:bottom-4 sm:h-[min(36rem,calc(100svh-2rem))] sm:w-96 sm:rounded-2xl sm:border"
    >
      <header className="flex items-center gap-1 bg-brand-black px-3 py-2.5 text-white">
        <div className="min-w-0 flex-1 pl-1">
          <p className="truncate font-semibold">{t.title}</p>
          <p className="text-xs text-white/60">{status === "human" ? t.withStaff : status === "waiting" ? t.waitingStaff : t.subtitle}</p>
        </div>
        {hotline && (
          <a href={`tel:${hotline.replace(/\s/g, "")}`} aria-label={`${t.call} ${hotline}`} className="rounded-full p-2 hover:bg-white/15">
            <Phone className="size-4" />
          </a>
        )}
        {messages.length > 0 && (
          <button
            type="button"
            aria-label={t.restart}
            title={t.restart}
            disabled={Boolean(pending)}
            className="rounded-full p-2 hover:bg-white/15 disabled:opacity-40"
            onClick={() => {
              if (!confirm(t.restartConfirm)) return;
              visitor.current = visitorId(true);
              setMessages([]);
              setStatus("bot");
              setError(null);
            }}
          >
            <RotateCcw className="size-4" />
          </button>
        )}
        <button type="button" aria-label={t.close} onClick={close} className="rounded-full p-2 hover:bg-white/15">
          <X className="size-5" />
        </button>
      </header>

      <div className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain bg-muted/50 px-3 py-4" aria-live="polite">
        <Bubble>{welcome}</Bubble>
        {empty && (
          <div className="flex flex-wrap gap-2 pt-1">
            {t.suggestions.map((s) => (
              <button key={s} type="button" onClick={() => void send(s)} className="rounded-full border bg-background px-3 py-1.5 text-left hover:border-primary">
                {s}
              </button>
            ))}
            {oaUrl && (
              <a href={oaUrl} target="_blank" rel="noopener" className="rounded-full border border-sky-300 bg-sky-50 px-3 py-1.5 text-sky-900">
                {t.zalo}
              </a>
            )}
          </div>
        )}
        {messages.map((m) => (
          <Bubble key={m.id} mine={m.role === "user"} label={m.role === "staff" ? t.staff : undefined}>
            {m.role === "user" ? m.content : <Linkified text={m.content} orderLabel={t.viewOrder} />}
          </Bubble>
        ))}
        {pending && (
          <>
            <Bubble mine>{pending}</Bubble>
            {status !== "human" && (
              <div className="inline-flex gap-1 rounded-2xl bg-background px-4 py-3 shadow-sm" role="status" aria-label={t.typing}>
                {[0, 150, 300].map((d) => (
                  <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted-foreground/50" style={{ animationDelay: `${d}ms` }} />
                ))}
              </div>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-center text-xs text-destructive">
            {error}
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        className="flex items-end gap-2 border-t p-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            // isComposing: đang gõ dấu tiếng Việt thì Enter chưa phải là gửi.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={input.length > 40 ? 3 : 1}
          maxLength={1000}
          aria-label={t.placeholder}
          placeholder={t.placeholder}
          // 16px: nhỏ hơn thì iPhone tự phóng to trang khi bấm vào ô.
          className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border px-3 py-2 text-base outline-none focus:border-primary sm:text-sm"
        />
        <button
          type="submit"
          disabled={!input.trim() || Boolean(pending)}
          aria-label={t.send}
          className="grid size-10 place-items-center rounded-xl bg-primary text-white disabled:opacity-40"
        >
          <SendHorizontal className="size-5" />
        </button>
      </form>
      <p className="px-3 pb-2 text-center text-[11px] text-muted-foreground">{t.notice}</p>
    </section>
  );
}

function Bubble({ mine, label, children }: { mine?: boolean; label?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex", mine && "justify-end")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 break-words whitespace-pre-wrap shadow-sm",
          mine ? "rounded-br-sm bg-primary text-white" : "rounded-tl-sm bg-background",
        )}
      >
        {label && <span className="block text-xs font-medium text-emerald-700">{label}</span>}
        {children}
      </div>
    </div>
  );
}
