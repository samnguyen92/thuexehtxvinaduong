import type { LeadSource, LeadStatus, LeadTier } from "@/db/schema";

export const LEAD_TIER_LABELS: Record<LeadTier, string> = { HOT: "Nóng", WARM: "Ấm", DROP: "Loại" };
export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  WEB: "Quét web",
  FACEBOOK: "Tiện ích Chrome",
  CSV: "File CSV",
  MANUAL: "Nhập tay",
  CHAT: "Chat website",
};
export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: "Mới",
  CONTACTING: "Đang liên hệ",
  WON: "Đã chốt",
  LOST: "Không chốt",
  REFUSED: "Khách từ chối",
};
