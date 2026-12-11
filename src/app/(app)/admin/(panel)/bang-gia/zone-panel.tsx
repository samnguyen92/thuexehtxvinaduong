"use client";

import { useState, useTransition } from "react";
import { Check, Eye, EyeOff, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";
import { useFormSubmit } from "@/lib/use-form-submit";
import { addZone, saveZoneInfo, toggleZone } from "./actions";

type Zone = {
  id: string;
  name: string;
  nameEn: string | null;
  province: string | null;
  active: boolean;
  defaultAddress: string | null;
};

function ZoneRow({ zone }: { zone: Zone }) {
  const [address, setAddress] = useState(zone.defaultAddress ?? "");
  const [nameEn, setNameEn] = useState(zone.nameEn ?? "");
  const [pending, start] = useTransition();
  const dirty = address.trim() !== (zone.defaultAddress ?? "") || nameEn.trim() !== (zone.nameEn ?? "");
  const save = () =>
    start(async () => {
      const res = await saveZoneInfo(zone.id, { nameEn, address });
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
    });
  return (
    <li className={cn("grid gap-2 py-2 sm:grid-cols-[10rem_1fr_auto] sm:items-center", !zone.active && "text-muted-foreground")}>
      <span className={cn("text-sm font-medium", !zone.active && "line-through")} title={zone.province ?? undefined}>
        {zone.name}
      </span>
      <form
        className="grid gap-2 sm:grid-cols-[11rem_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Input
          value={nameEn}
          onChange={(e) => setNameEn(e.target.value)}
          placeholder="Tên tiếng Anh"
          aria-label={`Tên tiếng Anh ${zone.name}`}
          className="h-8"
        />
        <Input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder={`Địa chỉ đón/trả mặc định ở ${zone.name}`}
          aria-label={`Địa chỉ mặc định ${zone.name}`}
          className="h-8"
        />
        <Button type="submit" size="sm" variant="outline" disabled={!dirty || pending} aria-label="Lưu địa chỉ">
          {pending ? <Loader2 className="animate-spin" /> : <Check />}
        </Button>
      </form>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await toggleZone(zone.id, !zone.active);
            if (res.ok) toast.success(res.message);
          })
        }
      >
        {zone.active ? <Eye /> : <EyeOff />}
        {zone.active ? "Đang mở" : "Đã ẩn"}
      </Button>
    </li>
  );
}

export function ZonePanel({ zones }: { zones: Zone[] }) {
  const [state, onSubmit, pending] = useFormSubmit<ActionResult>(addZone, (res) => {
    if (res.ok) toast.success(res.message);
  });

  return (
    <div className="rounded-xl border bg-background p-4">
      <h2 className="font-medium">Vùng đón / trả</h2>
      <p className="text-sm text-muted-foreground">
        Tên tiếng Anh hiện ở trang /en (trống thì dùng tên tiếng Việt). Địa chỉ mặc định được điền sẵn ở trang đặt xe, khách không muốn gõ thì giữ nguyên (tài xế gọi hẹn điểm cụ thể). Vùng bị ẩn
        không hiện trên trang đặt xe.
      </p>
      <ul className="mt-2 divide-y">
        {zones.map((z) => (
          <ZoneRow key={z.id} zone={z} />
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
