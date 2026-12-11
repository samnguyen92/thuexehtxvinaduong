"use client";

import { useTransition } from "react";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { adminCancelEmptyTrip } from "./actions";

export function AdminCancelTrip({ tripId }: { tripId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() =>
        start(async () => {
          if (!confirm("Huỷ chuyến tài xế đăng này? Khách sẽ không thấy chuyến nữa.")) return;
          const res = await adminCancelEmptyTrip(tripId);
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <X />} Huỷ
    </Button>
  );
}
