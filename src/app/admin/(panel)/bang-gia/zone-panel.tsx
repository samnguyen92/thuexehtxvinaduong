"use client";

import { useTransition } from "react";
import { Eye, EyeOff, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";
import { useFormSubmit } from "@/lib/use-form-submit";
import { addZone, toggleZone } from "./actions";

type Zone = { id: string; name: string; province: string | null; active: boolean };

export function ZonePanel({ zones }: { zones: Zone[] }) {
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(addZone, (res) => {
    if (res.ok) toast.success(res.message);
  });
  const [toggling, start] = useTransition();

  return (
    <div className="rounded-xl border bg-background p-4">
      <h2 className="font-medium">Vùng đón / trả</h2>
      <p className="text-sm text-muted-foreground">Vùng bị ẩn không hiện trên trang đặt xe.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {zones.map((z) => (
          <li
            key={z.id}
            className={cn(
              "flex items-center gap-1 rounded-full border py-1 pr-1 pl-3 text-sm",
              !z.active && "border-dashed text-muted-foreground",
            )}
          >
            <span title={z.province ?? undefined}>{z.name}</span>
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={toggling}
              aria-label={z.active ? `Ẩn ${z.name}` : `Mở ${z.name}`}
              onClick={() =>
                start(async () => {
                  const res = await toggleZone(z.id, !z.active);
                  if (res.ok) toast.success(res.message);
                })
              }
            >
              {z.active ? <Eye /> : <EyeOff />}
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={onSubmit} className="mt-4 flex flex-wrap gap-2">
        <Input name="name" placeholder="Tên vùng, vd Sân bay Long Thành" className="min-w-48 flex-1" required />
        <Input name="province" placeholder="Tỉnh/thành" className="w-40" />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Plus />}
          Thêm vùng
        </Button>
      </form>
      {state && !state.ok && <p className="mt-2 text-sm text-destructive">{state.error}</p>}
    </div>
  );
}
