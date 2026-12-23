import "./env";
import { readdirSync, readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";

/**
 * Nạp các bài trong scripts/guides/ thành bài NHÁP để admin đọc lại rồi đăng.
 * Bài có địa chỉ trùng thì bỏ qua, không ghi đè bài admin đã sửa.
 * Đầu mỗi file: tieu-de, tom-tat, vung (mã vùng, có thể trống), rồi "---" và nội dung.
 */
async function main() {
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("Thiếu DATABASE_URL");
  const client = postgres(url, { max: 1, prepare: false });
  const db = drizzle(client, { schema, casing: "snake_case" });
  const zones = await db.query.zones.findMany({ columns: { id: true, code: true } });
  const dir = new URL("./guides/", `file://${__filename}`);
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
    const [head, ...rest] = readFileSync(new URL(file, dir), "utf8").split(/^---$/m);
    const meta = Object.fromEntries(head.trim().split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
    if (!meta["tieu-de"] || !meta["tom-tat"]) throw new Error(`${file}: thiếu tieu-de hoặc tom-tat`);
    const slug = file.replace(/\.md$/, "");
    const rows = await db
      .insert(schema.articles)
      .values({ slug, title: meta["tieu-de"], excerpt: meta["tom-tat"], body: rest.join("---").trim(), zoneId: zones.find((z) => z.code === meta.vung)?.id ?? null })
      .onConflictDoNothing()
      .returning({ id: schema.articles.id });
    console.log(rows.length ? `✓ Thêm bài nháp: ${meta["tieu-de"]}` : `– Đã có, bỏ qua: ${slug}`);
  }
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
