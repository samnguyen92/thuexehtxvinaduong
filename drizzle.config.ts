import "./scripts/env";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  casing: "snake_case",
  dbCredentials: {
    // Supabase: dùng DIRECT_URL (cổng 5432) cho migration nếu có.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL!,
  },
});
