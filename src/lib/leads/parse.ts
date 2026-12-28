import { plain } from "@/lib/ai/plain";
import { normalizePhone } from "@/lib/phone";

/** Xử lý chữ thuần tuý cho phần Tìm khách: dùng được ở cả máy chủ và trình duyệt. */

/** Số bàn, 1800, 1900 của doanh nghiệp; số di động dùng normalizePhone. */
function normalizeAnyPhone(raw: string) {
  const mobile = normalizePhone(raw);
  if (mobile) return mobile;
  const d = raw.replace(/\D/g, "").replace(/^84(?=2)/, "0");
  return /^02\d{9}$/.test(d) || /^1[89]00\d{4,6}$/.test(d) ? d : null;
}

/** Các số điện thoại trong một đoạn chữ, theo thứ tự xuất hiện. */
export function findPhones(text: string, landline = false): string[] {
  const found = text.match(/(?<!\d)(?:\(?\+?84\)?|\(?0|1[89]00)(?:[\s.\-()]{0,2}\d){4,10}(?!\d)/g) ?? [];
  return [...new Set(found.flatMap((x) => (landline ? normalizeAnyPhone(x) : normalizePhone(x)) ?? []))];
}

export const findEmails = (text: string) => [
  ...new Set((text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []).map((x) => x.toLowerCase().replace(/\.$/, "")).filter((x) => !/\.(png|jpe?g|webp|gif|svg|js|css)$/.test(x))),
];

/** Bỏ phần theo dõi trong link để lưu gọn; chỉ nhận http(s). */
export function cleanUrl(raw: string | null | undefined): string | null {
  if (!raw || !URL.canParse(raw)) return null;
  const u = new URL(raw);
  if (!["http:", "https:"].includes(u.protocol)) return null;
  const keep = /(^|\.)facebook\.com$/.test(u.hostname) ? ["story_fbid", "id", "multi_permalinks", "v", "fbid"] : null;
  for (const k of [...u.searchParams.keys()]) if (keep ? !keep.includes(k) : /^(utm_|fbclid|gclid|zarsrc)/.test(k)) u.searchParams.delete(k);
  u.hash = "";
  return u.toString().slice(0, 1000);
}

// ---------- CSV ----------

/** Tách file CSV (dấu phẩy, chấm phẩy hoặc tab; ô có ngoặc kép được chứa xuống dòng). */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  // Dấu ngăn cách: dấu xuất hiện nhiều nhất ở dòng tiêu đề, không tính trong ngoặc kép.
  const head = text.slice(0, text.indexOf("\n") >= 0 ? text.indexOf("\n") : undefined).replace(/"[^"]*"/g, "");
  const sep = [",", ";", "\t"].reduce((a, b) => (head.split(b).length > head.split(a).length ? b : a));
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (ch === '"' && !cell) quoted = true;
    else if (ch === sep || ch === "\n") {
      row.push(cell);
      cell = "";
      if (ch === "\n") {
        rows.push(row);
        row = [];
      }
    } else cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

export const CSV_FIELDS = { content: "Nội dung cần mua", name: "Tên khách", phone: "Số điện thoại", url: "Link", source: "Nguồn, nhóm" } as const;
export type CsvField = keyof typeof CSV_FIELDS;
export type CsvMapping = Partial<Record<CsvField, number>>;

/** Tên cột thường gặp, đã bỏ dấu. Xét theo thứ tự: khớp cả tên trước, chứa trong tên sau. */
const HEADERS: Record<CsvField, string[]> = {
  content: ["noi dung can mua", "noi dung", "bai viet", "bai dang", "content", "post", "message", "text"],
  phone: ["sdt", "so dien thoai", "dien thoai", "phone", "tel", "mobile"],
  url: ["link bai viet", "link bai", "link fb", "link facebook", "link", "url"],
  source: ["nguon nhom", "ten nhom", "nhom", "group", "nguon", "source"],
  name: ["ten khach", "ten khach hang", "ho ten", "nguoi dang", "ten", "name", "author"],
};

/** Đoán cột nào là gì theo dòng tiêu đề. Mỗi cột chỉ dùng cho một mục. */
export function guessMapping(header: string[]): CsvMapping {
  const names = header.map(plain);
  const used = new Set<number>();
  const map: CsvMapping = {};
  for (const exact of [true, false]) {
    for (const field of Object.keys(HEADERS) as CsvField[]) {
      if (map[field] !== undefined) continue;
      for (const h of HEADERS[field]) {
        const i = names.findIndex((n, k) => !used.has(k) && (exact ? n === h : ` ${n} `.includes(` ${h} `)));
        if (i < 0) continue;
        map[field] = i;
        used.add(i);
        break;
      }
    }
  }
  return map;
}

export type CsvLead = { content: string; name: string; phone: string; url: string; source: string };

export function csvToLeads(rows: string[][], map: CsvMapping): CsvLead[] {
  const get = (r: string[], f: CsvField) => (map[f] === undefined ? "" : (r[map[f]] ?? ""));
  return rows.flatMap((r) => {
    const lead = { content: get(r, "content").slice(0, 3000), name: get(r, "name").slice(0, 120), phone: get(r, "phone").slice(0, 40), url: get(r, "url").slice(0, 1000), source: get(r, "source").slice(0, 200) };
    return lead.content.length >= 5 ? [lead] : [];
  });
}
