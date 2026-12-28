import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { parse } from "node-html-parser";

export { plain } from "./plain";

/** Chuẩn hoá khoảng trắng nhưng giữ ngắt đoạn. Bỏ ký tự NUL vì Postgres không lưu được. */
export function normalizeText(s: string) {
  return s
    .normalize("NFC")
    .replace(/\0/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Cắt văn bản thành đoạn ~size ký tự ở ranh giới đoạn/câu, chồng lấn một ít để không mất ngữ cảnh. */
export function chunkText(text: string, size = 1000, overlap = 150): string[] {
  const clean = normalizeText(text);
  if (clean.length <= size) return clean ? [clean] : [];
  const pieces = clean
    .split(/\n\n+/)
    .flatMap((p) => (p.length > size ? p.split(/(?<=[.!?…])\s+|\n/) : [p]))
    .flatMap((p) => Array.from({ length: Math.ceil(p.length / size) }, (_, i) => p.slice(i * size, (i + 1) * size)));
  const chunks: string[] = [];
  let cur = "";
  for (const piece of pieces) {
    if (cur && cur.length + piece.length + 1 > size) {
      chunks.push(cur.trim());
      const tail = cur.slice(-overlap);
      const cut = tail.search(/\s/);
      cur = cut >= 0 ? tail.slice(cut + 1) : "";
    }
    cur += (cur ? "\n" : "") + piece;
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

/** Lỗi có lời giải thích cho người dùng (khác lỗi kỹ thuật của thư viện đọc file). */
export class DocumentError extends Error {}

export async function extractFromFile(name: string, buf: Buffer): Promise<string> {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  let text: string;
  try {
    if (ext === "pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      text = (await extractText(await getDocumentProxy(new Uint8Array(buf)), { mergePages: true })).text;
    } else if (ext === "docx") {
      const mammoth = await import("mammoth");
      text = (await mammoth.extractRawText({ buffer: buf })).value;
    } else if (["txt", "md", "csv"].includes(ext)) {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } else {
      throw new DocumentError("Định dạng chưa hỗ trợ. Dùng PDF, DOCX, TXT, MD hoặc CSV (file Word .doc cũ: lưu lại thành .docx)");
    }
  } catch (e) {
    if (e instanceof DocumentError) throw e;
    console.error("[tài liệu] Không đọc được file:", e);
    throw new DocumentError(
      ["txt", "md", "csv"].includes(ext) ? "File không phải mã UTF-8. Lưu lại dạng UTF-8 rồi thử lại" : "Không đọc được file (hỏng hoặc có mật khẩu)",
    );
  }
  const clean = normalizeText(text);
  if (clean.length < 20) throw new DocumentError("File gần như không có chữ (bản scan hoặc ảnh). Hãy gõ hoặc dán nội dung ở mục Văn bản");
  return clean;
}

const MAX_PAGE_BYTES = 5 * 1024 * 1024;

/**
 * Địa chỉ nội bộ: không cho máy chủ tải hộ.
 * Đừng thêm ::ffff:0:0/96: Node sẽ khớp nó với mọi địa chỉ IPv4. Dạng ::ffff:127.0.0.1 đã bị các dải IPv4 chặn.
 */
const PRIVATE = new BlockList();
for (const [ip, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const)
  PRIVATE.addSubnet(ip, bits, "ipv4");
for (const [ip, bits] of [["::", 96], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) PRIVATE.addSubnet(ip, bits, "ipv6");

async function assertPublic(u: URL) {
  if (!["http:", "https:"].includes(u.protocol)) throw new DocumentError("Chỉ hỗ trợ link http hoặc https");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const ips = isIP(host) ? [host] : await lookup(host, { all: true }).then((r) => r.map((x) => x.address), () => []);
  if (!ips.length) throw new DocumentError("Không tìm thấy trang web này");
  if (ips.some((ip) => PRIVATE.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4"))) throw new DocumentError("Không hỗ trợ địa chỉ nội bộ");
}

/** Tải một trang công khai (chặn địa chỉ nội bộ, giới hạn dung lượng). */
export async function fetchPublic(url: string, timeoutMs = 20_000): Promise<{ url: URL; type: string; buf: Buffer }> {
  if (!URL.canParse(url)) throw new DocumentError("Link không hợp lệ");
  let u = new URL(url);
  const signal = AbortSignal.timeout(timeoutMs);
  let res: Response;
  try {
    // Tự đi theo chuyển hướng để kiểm tra từng địa chỉ.
    for (let hop = 0; ; hop++) {
      await assertPublic(u);
      res = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (compatible; DocumentReader/1.0)" }, redirect: "manual", signal, cache: "no-store" });
      const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (!next) break;
      if (hop >= 5) throw new DocumentError("Trang chuyển hướng quá nhiều lần");
      u = new URL(next, u);
    }
    if (!res.ok) throw new DocumentError(`Không tải được trang (HTTP ${res.status})`);
    const parts: Uint8Array[] = [];
    let size = 0;
    const reader = res.body?.getReader();
    for (let part; reader && (part = (await reader.read()).value); ) {
      size += part.length;
      if (size > MAX_PAGE_BYTES) throw new DocumentError("Trang quá lớn (trên 5 MB)");
      parts.push(part);
    }
    return { url: u, type: res.headers.get("content-type") ?? "", buf: Buffer.concat(parts) };
  } catch (e) {
    if (e instanceof DocumentError) throw e;
    console.error("[tài liệu] Không tải được trang:", e);
    throw new DocumentError("Không tải được trang, kiểm tra lại link");
  }
}

export async function extractFromUrl(url: string): Promise<{ title: string; text: string }> {
  const { url: u, type, buf } = await fetchPublic(url);
  try {
    if (type.includes("application/pdf")) {
      return { title: decodeURIComponent(u.pathname.split("/").pop() || u.hostname), text: await extractFromFile("x.pdf", buf) };
    }
    if (!/text\/|html/.test(type)) throw new DocumentError("Link này không phải trang web hay PDF");
    return extractFromHtml(buf.toString("utf8"), u.hostname);
  } catch (e) {
    if (e instanceof DocumentError) throw e;
    console.error("[tài liệu] Không đọc được trang:", e);
    throw new DocumentError("Không đọc được nội dung trang này");
  }
}

function extractFromHtml(html: string, fallbackTitle: string) {
  const root = parse(html);
  const title = root.querySelector("title")?.text.trim() || fallbackTitle;
  root.querySelectorAll("script,style,noscript,svg,nav,footer,header,iframe,form").forEach((n) => n.remove());
  const main = root.querySelector("main") ?? root.querySelector("article") ?? root.querySelector("body") ?? root;
  // Giữ cấu trúc: ô bảng cách nhau bằng |, khối cách nhau bằng xuống dòng.
  main.querySelectorAll("td,th").forEach((n) => n.insertAdjacentHTML("afterend", " | "));
  main.querySelectorAll("p,div,li,h1,h2,h3,h4,h5,h6,tr,br,section").forEach((n) => n.insertAdjacentHTML("afterend", "\n"));
  const text = normalizeText(main.text);
  if (text.length < 50) throw new DocumentError("Trang này gần như không có chữ (có thể nội dung chỉ hiện khi chạy JavaScript). Hãy dán nội dung ở mục Văn bản");
  return { title, text };
}
