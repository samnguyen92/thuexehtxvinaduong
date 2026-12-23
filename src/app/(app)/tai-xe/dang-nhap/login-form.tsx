"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { driverLogin } from "./actions";

export function DriverLoginForm({ order }: { order: string }) {
  const [state, action, pending] = useActionState(driverLogin, undefined);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="order" value={order} />
      <div className="grid gap-1.5">
        <Label htmlFor="phone">Số điện thoại</Label>
        <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={state?.phone} required className="h-11 text-base" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="pin">Mã đăng nhập</Label>
        <Input
          id="pin"
          name="pin"
          type="password"
          inputMode="numeric"
          pattern="\d{6}"
          maxLength={6}
          autoComplete="current-password"
          required
          className="h-11 text-base tracking-[0.5em]"
        />
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="h-11" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Đăng nhập
      </Button>
    </form>
  );
}
