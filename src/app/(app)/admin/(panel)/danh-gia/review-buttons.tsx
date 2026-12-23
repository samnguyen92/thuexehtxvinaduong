"use client";

import { useTransition } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ReviewStatus } from "@/db/schema";
import { moderateReview } from "./actions";

export function ReviewButtons({ id, status, seenAt }: { id: string; status: ReviewStatus; seenAt: string }) {
  const [pending, start] = useTransition();
  const set = (to: "PUBLISHED" | "HIDDEN") =>
    start(async () => {
      const res = await moderateReview(id, to, seenAt);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
    });
  return (
    <div className="flex flex-wrap gap-2">
      {status !== "PUBLISHED" && (
        <Button size="sm" disabled={pending} onClick={() => set("PUBLISHED")}>
          <Eye /> Đăng lên web
        </Button>
      )}
      {status !== "HIDDEN" && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => set("HIDDEN")}>
          <EyeOff /> {status === "PUBLISHED" ? "Gỡ khỏi web" : "Không đăng"}
        </Button>
      )}
    </div>
  );
}
