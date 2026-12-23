/** Mọi giờ hiển thị và nhập liệu theo giờ Việt Nam (UTC+7, không có giờ mùa hè). */
export const VN_TZ = "Asia/Ho_Chi_Minh";

/** "2026-12-24T07:30" (ô datetime-local, giờ VN) → Date. */
export function parseVnLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date → "2026-12-24T07:30" theo giờ VN (giá trị cho ô datetime-local). */
export function toVnLocal(d: Date): string {
  return new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 16);
}

const dateTimeFmt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: VN_TZ,
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const timeFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: VN_TZ, hour: "2-digit", minute: "2-digit" });

const dateTimeFmtEn = new Intl.DateTimeFormat("en-GB", {
  timeZone: VN_TZ,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "T5, 24/12/2026 07:30"; tiếng Anh: "Thu, 24 Dec 2026 07:30". */
export function formatDateTime(d: Date, lang: "vi" | "en" = "vi") {
  if (lang === "en") {
    const p = Object.fromEntries(dateTimeFmtEn.formatToParts(d).map((x) => [x.type, x.value]));
    return `${p.weekday}, ${p.day} ${p.month} ${p.year} ${p.hour}:${p.minute}`;
  }
  const parts = Object.fromEntries(dateTimeFmt.formatToParts(d).map((p) => [p.type, p.value]));
  return `${parts.weekday}, ${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

/** Giờ đi của một đơn (tiếng Việt), kèm giờ về nếu là khứ hồi. Dùng cho mọi tin nhắn và danh sách đơn. */
export function formatTripTime(o: { pickupTime: Date; returnTime: Date | null }) {
  return `${formatDateTime(o.pickupTime)}${o.returnTime ? ` · khứ hồi, về ${formatDateTime(o.returnTime)}` : ""}`;
}

export function formatTime(d: Date) {
  return timeFmt.format(d);
}

/** "5 phút trước", "2 giờ trước"... */
export function timeAgo(d: Date, now = Date.now()) {
  const m = Math.round((now - d.getTime()) / 60_000);
  if (m < 1) return "vừa xong";
  if (m < 60) return `${m} phút trước`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} giờ trước`;
  return `${Math.floor(h / 24)} ngày trước`;
}

export function formatDuration(minutes: number, lang: "vi" | "en" = "vi") {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (lang === "en") return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
  return h ? `${h} giờ${m ? ` ${m} phút` : ""}` : `${m} phút`;
}

/** Thời điểm hiện tại (ms). Dùng trong Server Component thay cho Date.now() trực tiếp. */
export function nowMs() {
  return Date.now();
}
