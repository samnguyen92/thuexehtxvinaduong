import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Thiếu biến môi trường DATABASE_URL");

// Giữ một kết nối duy nhất khi dev hot-reload.
const globalForDb = globalThis as unknown as {
  pgClient?: ReturnType<typeof postgres>;
};

// Tương thích Supabase connection pooler (Supavisor, transaction mode):
// - prepare: false: pooler không giữ prepared statement giữa các giao dịch.
// - max_pipeline: 1: không dồn nhiều truy vấn lên cùng một kết nối. Khi số truy vấn chạy song song
//   (Promise.all) nhiều hơn số kết nối, postgres.js mặc định pipeline chúng và Supavisor treo vĩnh viễn
//   (trang Tổng quan 504 trên Vercel). Truy vấn dư sẽ chờ kết nối rảnh thay vì bị pipeline.
const client =
  globalForDb.pgClient ?? postgres(url, { prepare: false, max: 5, max_pipeline: 1 });
if (process.env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle(client, { schema, casing: "snake_case" });
export { schema };
