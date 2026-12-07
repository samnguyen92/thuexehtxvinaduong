"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteRoute } from "./actions";

export function DeleteRouteButton({ originZoneId, destinationZoneId, label }: { originZoneId: string; destinationZoneId: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon"
      disabled={pending}
      aria-label={`Xoá tuyến ${label}`}
      onClick={() => {
        if (!confirm(`Xoá giá tuyến ${label}? Khách sẽ không đặt được tuyến này.`)) return;
        start(async () => {
          const res = await deleteRoute(originZoneId, destinationZoneId);
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        });
      }}
    >
      <Trash2 />
    </Button>
  );
}
