import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";

/** Trả ảnh đã tạo trong quản trị. Mỗi ảnh có mã riêng và không bao giờ đổi nên cho lưu đệm lâu. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new Response("Không tìm thấy", { status: 404 });
  const [img] = await db.select({ data: schema.siteImages.data }).from(schema.siteImages).where(eq(schema.siteImages.id, id.data));
  if (!img) return new Response("Không tìm thấy", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
