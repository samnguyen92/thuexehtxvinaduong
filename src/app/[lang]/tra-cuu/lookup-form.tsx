"use client";

import { useActionState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLang, useT } from "@/i18n/client";
import { lookupOrder } from "./actions";

export function LookupForm() {
  const [state, action, pending] = useActionState(lookupOrder, undefined);
  const lang = useLang();
  const t = useT().lookup;
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="lang" value={lang} />
      <div className="grid gap-1.5">
        <Label htmlFor="code">{t.code}</Label>
        <Input id="code" name="code" placeholder="TX261208001" className="h-11 text-base uppercase" required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="phone">{t.phone}</Label>
        <Input id="phone" name="phone" type="tel" inputMode="tel" className="h-11 text-base" required />
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="h-11" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Search />}
        {t.submit}
      </Button>
    </form>
  );
}
