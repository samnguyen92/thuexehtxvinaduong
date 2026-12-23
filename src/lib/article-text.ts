/**
 * Cú pháp bài cẩm nang, đủ dùng mà không cho chèn HTML:
 *   ## Mục lớn   ### Mục nhỏ   - gạch đầu dòng   1. danh sách số   **chữ đậm**   [chữ](link)
 *   ![mô tả hình](/hinh/...)   đứng riêng một dòng, chỉ nhận hình có sẵn trên website
 * Dòng trống ngăn đoạn. Dùng chung cho trang khách và khung xem trước trong quản trị.
 */
export type Block = { type: "h2" | "h3" | "p"; text: string } | { type: "ul" | "ol"; items: string[] } | { type: "image"; src: string; alt: string };
export type Inline = { type: "text"; text: string } | { type: "bold"; text: string } | { type: "link"; text: string; href: string };

export function parseBlocks(body: string): Block[] {
  const blocks: Block[] = [];
  let open = false; // đoạn hoặc danh sách trước còn nối tiếp được
  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    const last = blocks.at(-1);
    if (!line) {
      open = false;
      continue;
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      blocks.push({ type: heading[1].length === 3 ? "h3" : "h2", text: heading[2] });
      open = false;
      continue;
    }
    const image = /^!\[([^\]]*)\]\((\/hinh\/[\w/-]+\.(?:webp|jpe?g|png))\)$/.exec(line);
    if (image) {
      blocks.push({ type: "image", alt: image[1], src: image[2] });
      open = false;
      continue;
    }
    const item = /^(?:([-*•])|\d+[.)])\s+(.+)$/.exec(line);
    if (item) {
      const type = item[1] ? "ul" : "ol";
      // Danh sách vẫn liền một mạch khi giữa các mục có dòng trống.
      if (last && last.type === type) last.items.push(item[2]);
      else blocks.push({ type, items: [item[2]] });
      open = true;
      continue;
    }
    if (open && last?.type === "p") last.text += `\n${line}`;
    else blocks.push({ type: "p", text: line });
    open = true;
  }
  return blocks;
}

/** Chỉ nhận trang trong website hoặc link https; còn lại (javascript:, //...) giữ nguyên thành chữ. */
export const isSafeHref = (href: string) => /^\/(?![/\\])/.test(href) || /^https:\/\/[^\s]+$/i.test(href) || /^#[\w-]+$/.test(href);

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const m of text.matchAll(/\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    if (m[3] && !isSafeHref(m[3])) continue;
    if (m.index > at) out.push({ type: "text", text: text.slice(at, m.index) });
    out.push(m[3] ? { type: "link", text: m[2], href: m[3] } : { type: "bold", text: m[1] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ type: "text", text: text.slice(at) });
  return out;
}

/** Số phút đọc, khoảng 200 chữ một phút. */
export const readingMinutes = (body: string) => Math.max(1, Math.round(body.replace(/^!\[.*$/gm, "").split(/\s+/).filter(Boolean).length / 200));
