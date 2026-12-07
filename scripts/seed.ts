import "./env";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "../src/db/schema";

/**
 * Dữ liệu khởi tạo: tài khoản admin, các vùng, bảng giá ƯỚC TÍNH (admin chỉnh lại trong /admin/bang-gia)
 * và cấu hình mặc định. Chạy lại an toàn: chỉ thêm phần còn thiếu, không ghi đè giá đã sửa.
 *
 * `npm run db:seed -- --demo` thêm 3 tài xế + 3 xe mẫu để thử trên máy (không dùng trên production).
 */

const ZONES = [
  { code: "HCM", name: "TP. Hồ Chí Minh", province: "TP. Hồ Chí Minh" },
  { code: "CAN_GIO", name: "Cần Giờ", province: "TP. Hồ Chí Minh" },
  { code: "VUNG_TAU", name: "Vũng Tàu", province: "TP. Hồ Chí Minh" },
  { code: "PHAN_THIET", name: "Phan Thiết – Mũi Né", province: "Lâm Đồng" },
  { code: "DA_LAT", name: "Đà Lạt", province: "Lâm Đồng" },
  { code: "CAN_THO", name: "Cần Thơ", province: "TP. Cần Thơ" },
  { code: "TRA_VINH", name: "Trà Vinh", province: "Vĩnh Long" },
];

/**
 * Giá một chiều HCM ↔ vùng (đồng), đặt hơi thấp hơn mặt bằng xe hợp đồng/tiện chuyến
 * để định vị "giá rẻ". Hai chiều cùng giá. [4 chỗ, 7 chỗ, Limousine 9 chỗ]
 */
const PRICES: Record<string, { km: number; minutes: number; price: [number, number, number] }> = {
  CAN_GIO: { km: 60, minutes: 90, price: [550_000, 650_000, 1_000_000] },
  VUNG_TAU: { km: 100, minutes: 120, price: [850_000, 1_000_000, 1_500_000] },
  PHAN_THIET: { km: 200, minutes: 210, price: [1_500_000, 1_750_000, 2_500_000] },
  DA_LAT: { km: 300, minutes: 360, price: [2_300_000, 2_700_000, 3_800_000] },
  CAN_THO: { km: 170, minutes: 180, price: [1_400_000, 1_650_000, 2_400_000] },
  TRA_VINH: { km: 200, minutes: 210, price: [1_500_000, 1_750_000, 2_500_000] },
};

const VEHICLES = ["4_SEAT", "7_SEAT", "9_LIMOUSINE"] as const;

async function main() {
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("Thiếu DATABASE_URL");
  const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  const db = drizzle(client, { schema, casing: "snake_case" });

  // Admin
  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || password.length < 8) {
    throw new Error("Cần ADMIN_EMAIL và ADMIN_PASSWORD (tối thiểu 8 ký tự)");
  }
  const existing = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (existing) {
    console.log(`• Tài khoản ${email} đã có, bỏ qua`);
  } else {
    await db.insert(schema.users).values({
      email,
      name: process.env.ADMIN_NAME || "Quản trị viên",
      passwordHash: await bcrypt.hash(password, 10),
    });
    console.log(`✓ Đã tạo admin ${email}`);
  }

  // Vùng
  await db
    .insert(schema.zones)
    .values(ZONES.map((z, i) => ({ ...z, sortOrder: i })))
    .onConflictDoNothing({ target: schema.zones.code });
  const zones = await db.select().from(schema.zones);
  const byCode = new Map(zones.map((z) => [z.code, z.id]));
  console.log(`✓ ${zones.length} vùng`);

  // Bảng giá (hai chiều)
  const hcm = byCode.get("HCM")!;
  const rows: (typeof schema.routePrices.$inferInsert)[] = [];
  for (const [code, p] of Object.entries(PRICES)) {
    const other = byCode.get(code);
    if (!other) continue;
    VEHICLES.forEach((vehicleType, i) => {
      for (const [o, d] of [
        [hcm, other],
        [other, hcm],
      ]) {
        rows.push({
          originZoneId: o,
          destinationZoneId: d,
          vehicleType,
          basePrice: p.price[i],
          distanceKm: p.km,
          durationMinutes: p.minutes,
        });
      }
    });
  }
  const inserted = await db.insert(schema.routePrices).values(rows).onConflictDoNothing().returning();
  console.log(`✓ Bảng giá: thêm ${inserted.length}/${rows.length} dòng (dòng đã có giữ nguyên)`);

  // Cấu hình mặc định (để trống thông tin công ty, admin điền sau)
  await db
    .insert(schema.settings)
    .values([
      { key: "booking_rules", value: {} },
      { key: "company", value: {} },
      { key: "bank", value: {} },
    ])
    .onConflictDoNothing();

  if (process.argv.includes("--demo")) {
    await db
      .insert(schema.drivers)
      .values([
        { fullName: "Nguyễn Văn An (mẫu)", phone: "0900000001", pinHash: await bcrypt.hash("123456", 10) },
        { fullName: "Trần Văn Bình (mẫu)", phone: "0900000002", pinHash: await bcrypt.hash("123456", 10) },
        { fullName: "Lê Văn Cường (mẫu)", phone: "0900000003", pinHash: await bcrypt.hash("123456", 10) },
      ])
      .onConflictDoNothing();
    await db
      .insert(schema.vehicles)
      .values([
        { licensePlate: "51A-000.01", vehicleType: "4_SEAT", model: "Toyota Vios", badgeNumber: "MẪU-01" },
        { licensePlate: "51A-000.02", vehicleType: "7_SEAT", model: "Toyota Innova", badgeNumber: "MẪU-02" },
        { licensePlate: "51B-000.03", vehicleType: "9_LIMOUSINE", model: "Ford Transit Limousine", badgeNumber: "MẪU-03" },
      ])
      .onConflictDoNothing();
    console.log("✓ Dữ liệu mẫu: 3 tài xế (mã đăng nhập 123456), 3 xe");
  }

  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
