import type { LeadStatus } from "@/db/schema";
import type { Keyboard } from "./client";

/**
 * Nút trong nhóm điều hành và nút Nhận đơn của tài xế. callback_data của Telegram tối đa 64 byte nên hai mã UUID được rút gọn.
 * Duyệt và Từ chối đều cần bấm hai lần để tránh bấm nhầm.
 */
const pack = (uuid: string) => Buffer.from(uuid.replace(/-/g, ""), "hex").toString("base64url");
function unpack(s: string) {
  const h = Buffer.from(s, "base64url").toString("hex");
  return h.length === 32 ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` : null;
}

/** approve/reject: bước hỏi lại · assign/rejected: thực hiện · back: quay lại · take: tiếp nhận chat · claim: tài xế xin nhận đơn · lead*: khách tiềm năng. */
const CODES = {
  approve: "ra",
  assign: "rv",
  reject: "rj",
  rejected: "rx",
  back: "rb",
  take: "ct",
  claim: "dn",
  leadTake: "lt",
  leadSkip: "ls",
  leadWon: "lw",
  leadLost: "lo",
  leadRefused: "lx",
  leadRelease: "lr",
} as const;
type Action = keyof typeof CODES;

const data = (a: Action, ...ids: string[]) => [CODES[a], ...ids.map(pack)].join(":");

export function parseButton(raw: string) {
  const [code, a, b] = raw.split(":");
  const action = (Object.keys(CODES) as Action[]).find((k) => CODES[k] === code);
  const id = a ? unpack(a) : null;
  const second = b ? unpack(b) : null;
  return action && id && (action !== "assign" || second) ? { action, id, vehicleId: second } : null;
}

const back = (requestId: string) => ({ text: "↩️ Quay lại", data: data("back", requestId) });

/** `known`: người xin là tài xế HTX đã có tài khoản. Người lạ phải được thêm tài khoản trong trang quản trị trước. */
export const requestButtons = (requestId: string, known: boolean): Keyboard => [
  [...(known ? [{ text: "✅ Duyệt", data: data("approve", requestId) }] : []), { text: "❌ Từ chối", data: data("reject", requestId) }],
];

export const vehicleButtons = (requestId: string, vehicles: { id: string; label: string }[]): Keyboard => [
  ...vehicles.map((v) => [{ text: `🚗 Giao xe ${v.label}`, data: data("assign", requestId, v.id) }]),
  [back(requestId)],
];

export const rejectButtons = (requestId: string): Keyboard => [[{ text: "❌ Chắc chắn từ chối", data: data("rejected", requestId) }, back(requestId)]];

export const chatButtons = (conversationId: string): Keyboard => [[{ text: "✋ Tiếp nhận", data: data("take", conversationId) }]];

export const claimButton = (orderId: string, text = "🙋 Nhận đơn") => ({ text, data: data("claim", orderId) });

/** Nút dưới tin khách tiềm năng, theo trạng thái. Khách đã đóng thì không còn nút. */
export const leadButtons = (id: string, status: LeadStatus): Keyboard =>
  status === "NEW"
    ? [[{ text: "🙋 Tôi liên hệ", data: data("leadTake", id) }, { text: "Bỏ qua", data: data("leadSkip", id) }]]
    : status === "CONTACTING"
      ? [
          [{ text: "✅ Đã chốt", data: data("leadWon", id) }, { text: "Không chốt", data: data("leadLost", id) }],
          [{ text: "🚫 Khách từ chối", data: data("leadRefused", id) }, { text: "↩️ Nhường người khác", data: data("leadRelease", id) }],
        ]
      : [];
