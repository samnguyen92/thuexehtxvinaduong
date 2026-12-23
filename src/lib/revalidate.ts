import "server-only";
import { revalidatePath } from "next/cache";

/** Làm mới mọi trang khách (cả tiếng Việt và tiếng Anh) sau khi bảng giá, vùng hay chuyến tài xế đăng thay đổi. */
export function revalidateSite() {
  revalidatePath("/[lang]", "layout");
  revalidatePath("/sitemap.xml");
}
