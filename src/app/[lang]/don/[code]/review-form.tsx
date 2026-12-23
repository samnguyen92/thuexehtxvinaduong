"use client";

import { useState, useTransition } from "react";
import { CircleCheck, Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLang, useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { customerReview } from "./actions";

type Current = { rating: number; comment: string | null; allowPublic: boolean };

export function ReviewForm({ code, token, current }: { code: string; token: string; current: Current | null }) {
  const t = useT().reviews;
  const lang = useLang();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(!current);
  const [rating, setRating] = useState(current?.rating ?? 0);
  const [comment, setComment] = useState(current?.comment ?? "");
  const [allow, setAllow] = useState(current?.allowPublic ?? false);

  if (current && !editing) {
    return (
      <div className="grid gap-2 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <CircleCheck className="size-5 text-emerald-600" /> {t.thanks}
        </p>
        <p>{t.yours(current.rating)}</p>
        {current.comment && <p className="break-words whitespace-pre-line text-muted-foreground">{current.comment}</p>}
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setEditing(true)}>
          {t.edit}
        </Button>
      </div>
    );
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!rating) {
          toast.error(t.chooseStars);
          return;
        }
        start(async () => {
          const res = await customerReview(code, token, { rating, comment, allowPublic: allow }, lang);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          setEditing(false);
        });
      }}
    >
      <fieldset>
        <legend className="font-medium">{t.ask}</legend>
        <div className="mt-2 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded-md p-1 has-focus-visible:ring-2 has-focus-visible:ring-primary">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" aria-label={t.stars(String(n))} />
              <Star className={cn("size-9", n <= rating ? "fill-amber-400 text-amber-500" : "text-muted-foreground/50")} />
            </label>
          ))}
          {rating > 0 && <span className="ml-2 text-sm text-muted-foreground">{t.levels[rating - 1]}</span>}
        </div>
      </fieldset>
      <div className="grid gap-1.5">
        <Label htmlFor="review-comment">{t.comment}</Label>
        <Textarea
          id="review-comment"
          rows={3}
          maxLength={600}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t.placeholder}
          className="text-base"
        />
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 text-sm">
        <input type="checkbox" checked={allow} onChange={(e) => setAllow(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-primary" />
        <span>{t.allow}</span>
      </label>
      <Button type="submit" size="lg" className="h-11" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {t.submit}
      </Button>
    </form>
  );
}
