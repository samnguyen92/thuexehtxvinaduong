/** Chuẩn hoá SĐT Việt Nam về dạng 0xxxxxxxxx. Trả null nếu không hợp lệ. */
export function normalizePhone(input: string): string | null {
  let p = input.replace(/[\s.\-()]/g, "");
  if (p.startsWith("+84")) p = `0${p.slice(3)}`;
  else if (p.startsWith("84") && p.length === 11) p = `0${p.slice(2)}`;
  return /^0[35789]\d{8}$/.test(p) ? p : null;
}

export function formatPhone(p: string) {
  return p.length === 10 ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}` : p;
}

/** Link gọi điện: bỏ dấu cách, chấm, gạch trong số. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
