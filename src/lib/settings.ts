import "server-only";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";

/** Thông tin pháp lý hiển thị trên website, trang đơn và chứng từ PDF. */
export const CompanySchema = z.object({
  name: z.string().trim().default("Hợp tác xã Vận tải Vinaduong"),
  shortName: z.string().trim().default("HTX Vinaduong"),
  taxCode: z.string().trim().default(""),
  transportLicense: z.string().trim().default(""), // số giấy phép kinh doanh vận tải
  /** Năm bắt đầu hoạt động, để trang chủ tính số năm kinh nghiệm. */
  foundedYear: z
    .string()
    .trim()
    .default("")
    .refine((v) => !v || (/^\d{4}$/.test(v) && Number(v) >= 1950 && Number(v) <= new Date().getFullYear()), "Năm bắt đầu hoạt động không hợp lệ"),
  address: z.string().trim().default(""),
  hotline: z.string().trim().default(""),
  email: z.string().trim().default(""),
  zaloOaUrl: z.string().trim().default(""),
});

/** Tài khoản nhận cọc/thanh toán qua VietQR. */
export const BankSchema = z.object({
  bankBin: z.string().trim().default(""), // mã BIN ngân hàng theo Napas, vd 970436 (Vietcombank)
  bankName: z.string().trim().default(""),
  accountNumber: z.string().trim().default(""),
  accountName: z.string().trim().default(""),
});

/** Luật đặt xe. Tiền tính bằng đồng. */
export const BookingRulesSchema = z.object({
  /** Bật: khách cọc (hoặc trả hết) mới chốt chuyến. Tắt: có tài xế là chốt, khách trả tài xế, phí HTX ghi vào công nợ. */
  depositRequired: z.boolean().default(true),
  feePercent: z.number().int().min(0).max(50).default(10),
  /** Cho khách trả giá. Tắt: khách đặt đúng giá bảng. Đọc qua maxDiscountOf(). */
  bargaining: z.boolean().default(true),
  /** Khách được trả giá thấp hơn giá tham khảo tối đa bao nhiêu. */
  maxDiscount: z.number().int().min(0).default(100_000),
  /** Cho đặt khứ hồi trên web: một đơn, một tài xế, chiều về được giảm. Đọc qua returnOfferOf(). Mặc định tắt vì dễ kẹt xe chờ khách: khách liên hệ HTX. */
  roundTrip: z.boolean().default(false),
  /** Giảm bao nhiêu % giá bảng của chiều về. */
  returnDiscountPercent: z.number().int().min(0, "Mức giảm chiều về không hợp lệ").max(80, "Giảm chiều về tối đa 80%").default(20),
  /** Giờ về cách giờ đi tối đa bao nhiêu ngày (xe và tài xế chờ khách). */
  maxReturnDays: z.number().int().min(1, "Số ngày chờ khứ hồi từ 1 đến 30").max(30, "Số ngày chờ khứ hồi từ 1 đến 30").default(3),
  /** Hạn thanh toán sau khi tài xế nhận đơn (phút). */
  paymentTimeoutMinutes: z.number().int().min(5).default(30),
  /** Sau bao lâu chưa có tài xế thì nhắc khách tăng giá (phút). */
  noDriverRemindMinutes: z.number().int().min(5).default(30),
  /** Huỷ trước giờ đón ít nhất bao nhiêu giờ thì được hoàn cọc. */
  freeCancelHours: z.number().int().min(0).default(24),
  /** Đặt trước giờ đón tối thiểu (giờ). */
  minLeadHours: z.number().min(0).default(2),
  /** Giá chuyến xe rỗng thấp nhất, tính theo % giá bảng giá cùng tuyến và hạng xe. */
  emptyTripMinPercent: z.number().int().min(10).max(100).default(50),
});

/** Sepay báo tiền vào tài khoản ngân hàng → tự xác nhận thanh toán. */
export const SepaySchema = z.object({
  /** API key cấu hình ở mục Webhook của Sepay (header "Authorization: Apikey ..."). */
  apiKey: z.string().default(""),
  lastWebhookAt: z.number().default(0),
});

/** AI đặt xe qua Zalo OA và khung chat website (OpenRouter). Có khoá bí mật: KHÔNG truyền nguyên object ra client. */
export const AiSchema = z.object({
  /** AI trả lời trên Zalo OA. */
  enabled: z.boolean().default(false),
  /** Khung chat AI trên website. */
  webEnabled: z.boolean().default(false),
  /** Tổng số tin khách web AI trả lời trong 24 giờ; quá thì chuyển nhân viên (chặn tốn tiền khi bị spam). */
  webDailyLimit: z.number().int().min(10).default(500),
  apiKey: z.string().default(""),
  /** Câu chào ở khung chat website. Để trống thì dùng câu mặc định. */
  welcomeVi: z.string().trim().default(""),
  welcomeEn: z.string().trim().default(""),
  model: z.string().trim().default("anthropic/claude-haiku-5.5"),
  /** Hội thoại im lặng quá bao nhiêu giờ thì bắt đầu lại từ đầu. */
  resetHours: z.number().int().min(1).default(12),
  lastError: z.string().default(""),
  lastErrorAt: z.number().default(0),
});

/**
 * Kết nối Zalo OA (ứng dụng trên developers.zalo.me). Có khoá bí mật: KHÔNG truyền nguyên object ra client.
 */
export const ZaloSchema = z.object({
  appId: z.string().default(""),
  appSecret: z.string().default(""),
  /** "OA Secret Key" ở mục Webhook của ứng dụng, dùng kiểm tra chữ ký webhook. */
  oaSecretKey: z.string().default(""),
  /** Mã xác thực tên miền của Zalo (thẻ meta zalo-platform-site-verification). */
  siteVerification: z.string().default(""),
  oaId: z.string().default(""),
  oaName: z.string().default(""),
  accessToken: z.string().default(""),
  refreshToken: z.string().default(""),
  /** Thời điểm access token hết hạn (ms). */
  accessTokenExpiresAt: z.number().default(0),
  /** PKCE code_verifier trong lúc chờ admin cấp quyền. */
  pendingCodeVerifier: z.string().default(""),
  lastError: z.string().default(""),
  lastErrorAt: z.number().default(0),
  lastWebhookAt: z.number().default(0),
});

/** Bot Telegram. Có khoá bí mật: KHÔNG truyền nguyên object ra client. */
export const TelegramSchema = z.object({
  botToken: z.string().default(""),
  botUsername: z.string().default(""),
  botName: z.string().default(""),
  /** Telegram gửi kèm mỗi webhook để chứng minh đúng là Telegram. */
  secretToken: z.string().default(""),
  lastWebhookAt: z.number().default(0),
});

/** Tìm khách tiềm năng. Có mã bí mật: KHÔNG truyền nguyên object ra client. */
export const LeadsSchema = z.object({
  /** Tự chạy các chiến dịch quét web theo giờ. */
  autoScan: z.boolean().default(false),
  /** Mỗi ngày dùng tối đa bao nhiêu USD cho việc tìm và lọc khách. */
  dailyUsd: z.number().min(0.05, "Mức chi mỗi ngày từ 0,05 đến 5 USD").max(5, "Mức chi mỗi ngày từ 0,05 đến 5 USD").default(0.2),
  /** Để trống: dùng chung model với AI đặt xe. */
  model: z.string().trim().default(""),
  /** Xoá khách chưa chốt sau bao nhiêu ngày. */
  retentionDays: z.number().int().min(7, "Số ngày giữ khách từ 7 đến 90").max(90, "Số ngày giữ khách từ 7 đến 90").default(30),
  /** Bài đăng nào là khách cần lọc (tiện ích Chrome, CSV, nhập tay). */
  postFilter: z
    .string()
    .trim()
    .min(20, "Mô tả khách cần lọc quá ngắn")
    .max(2000)
    .default(
      "Người đang cần thuê xe 4 hoặc 7 chỗ có tài xế, đi từ TP.HCM đến tỉnh khác hoặc từ tỉnh về TP.HCM. Không lấy bài của nhà xe, tài xế rao dịch vụ, tuyển dụng, thuê xe tự lái, xe tải chở hàng hoặc xe ghép.",
    ),
  /** Băm mã kết nối của tiện ích Chrome (mã gốc chỉ hiện một lần). */
  extTokenHash: z.string().default(""),
  extTokenAt: z.number().default(0),
  /** Khoá băm danh sách từ chối. Tạo một lần, mất là danh sách từ chối hết tác dụng. */
  blockSalt: z.string().default(""),
});

const SETTINGS = {
  company: CompanySchema,
  bank: BankSchema,
  booking_rules: BookingRulesSchema,
  zalo: ZaloSchema,
  sepay: SepaySchema,
  ai: AiSchema,
  telegram: TelegramSchema,
  leads: LeadsSchema,
} as const;

type SettingKey = keyof typeof SETTINGS;
type SettingValue<K extends SettingKey> = z.infer<(typeof SETTINGS)[K]>;

export type Company = SettingValue<"company">;
export type Bank = SettingValue<"bank">;
export type BookingRules = SettingValue<"booking_rules">;
export type ZaloSettings = SettingValue<"zalo">;
export type SepaySettings = SettingValue<"sepay">;
export type TelegramSettings = SettingValue<"telegram">;
export type LeadsSettings = SettingValue<"leads">;
export type AiSettings = SettingValue<"ai">;

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, key) });
  const parsed = SETTINGS[key].safeParse(row?.value ?? {});
  // Dữ liệu hỏng: quay về mặc định thay vì làm sập trang.
  return (parsed.success ? parsed.data : SETTINGS[key].parse({})) as SettingValue<K>;
}

export async function saveSetting<K extends SettingKey>(key: K, value: SettingValue<K>) {
  const data = SETTINGS[key].parse(value);
  await db
    .insert(schema.settings)
    .values({ key, value: data })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: data } });
}

/** Gộp một phần cấu hình vào JSON đang lưu (nguyên tử, không ghi đè thay đổi đồng thời ở trường khác). */
export async function patchSetting<K extends SettingKey>(key: K, patch: Partial<SettingValue<K>>) {
  const json = JSON.stringify(patch);
  await db.execute(sql`
    insert into settings (key, value) values (${key}, ${json}::jsonb)
    on conflict (key) do update set value = settings.value || ${json}::jsonb, updated_at = now()`);
}
