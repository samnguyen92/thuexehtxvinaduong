import type { LeadTier } from "@/db/schema";

export const TIER_STYLE: Record<LeadTier, string> = {
  HOT: "bg-red-600 text-white",
  WARM: "bg-amber-500 text-white",
  DROP: "bg-zinc-500 text-white",
};
