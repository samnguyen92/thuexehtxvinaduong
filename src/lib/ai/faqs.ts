import "server-only";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

/** Tổng độ dài câu mẫu đưa vào prompt, để mỗi tin nhắn không quá tốn token. */
const MAX_CHARS = 16_000;

/** Câu trả lời mẫu đang bật, dạng chữ cho prompt (câu sửa gần đây nhất được ưu tiên). */
export async function faqPrompt() {
  const rows = await db.query.faqs.findMany({ where: eq(schema.faqs.active, true), orderBy: [desc(schema.faqs.updatedAt)], limit: 200 });
  let used = 0;
  const lines: string[] = [];
  for (const f of rows) {
    const line = `Khách hỏi: ${f.question}\nTrả lời: ${f.answer}`;
    if (used + line.length > MAX_CHARS) break;
    used += line.length;
    lines.push(line);
  }
  if (!lines.length) return "";
  return `
Câu trả lời mẫu (nhân viên đã duyệt). Khách hỏi cùng ý, kể cả diễn đạt khác, thì trả lời đúng nội dung mẫu: được nói lại cho tự nhiên, không đổi số liệu. Riêng giá chuyến và chuyến có sẵn luôn lấy từ công cụ:
${lines.join("\n---\n")}
`;
}
