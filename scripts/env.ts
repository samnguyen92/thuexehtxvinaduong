import { config } from "dotenv";

// Mặc định đọc .env.local (dev) rồi .env. Đặt ENV_FILE (ví dụ .env.supabase) để CHỈ đọc file đó,
// dùng khi chạy migration/seed lên Supabase mà không lẫn cấu hình dev.
// Biến đã có sẵn trong môi trường không bị ghi đè.
config({ path: process.env.ENV_FILE ? [process.env.ENV_FILE] : [".env.local", ".env"], quiet: true });

if (process.env.ENV_FILE) {
  const host = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").replace(/^.*@/, "").replace(/\/.*$/, "");
  console.log(`→ Dùng cấu hình ${process.env.ENV_FILE} (máy chủ CSDL: ${host || "chưa đặt"})`);
}
