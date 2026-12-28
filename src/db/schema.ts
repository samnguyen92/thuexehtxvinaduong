import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// ---------- Enums ----------

export const vehicleType = pgEnum("vehicle_type", ["4_SEAT", "7_SEAT", "9_LIMOUSINE"]);
export const activeStatus = pgEnum("active_status", ["ACTIVE", "SUSPENDED"]);

/**
 * PENDING_DRIVER: chờ tài xế nhận · DRIVER_ASSIGNED: đã có tài xế, chờ khách thanh toán
 * CONFIRMED: đã cọc/thanh toán, đã chia SĐT · IN_PROGRESS: đang chạy
 * COMPLETED: hoàn thành · CANCELLED: đã huỷ
 */
export const orderStatus = pgEnum("order_status", [
  "PENDING_DRIVER",
  "DRIVER_ASSIGNED",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);
/** DEPOSIT: cọc theo % phí nền tảng · FULL: thanh toán toàn bộ cho HTX · PAY_DRIVER: không cọc, trả tài xế cuối chuyến. */
export const paymentMode = pgEnum("payment_mode", ["DEPOSIT", "FULL", "PAY_DRIVER"]);
export const orderSource = pgEnum("order_source", ["WEB", "ZALO", "ADMIN"]);
export const actorType = pgEnum("actor_type", ["CUSTOMER", "DRIVER", "ADMIN", "SYSTEM"]);
export const paymentDirection = pgEnum("payment_direction", ["IN", "REFUND"]);
export const paymentMethod = pgEnum("payment_method", ["VIETQR", "CASH", "OTHER"]);
/**
 * Sổ công nợ tài xế. amount > 0: tài xế nợ HTX; amount < 0: HTX nợ tài xế.
 * PENALTY: phạt huỷ chuyến · FEE: phí nền tảng chưa thu · PAYOUT: HTX phải trả tài xế (khách trả toàn bộ cho HTX)
 * SETTLEMENT: đã thanh toán công nợ (bù trừ) · ADJUST: điều chỉnh tay.
 */
export const ledgerKind = pgEnum("ledger_kind", ["PENALTY", "FEE", "PAYOUT", "SETTLEMENT", "ADJUST"]);
/** OPEN: đang nhận khách · BOOKED: đã có khách đặt · CANCELLED: tài xế/admin huỷ · EXPIRED: quá giờ chạy. */
export const emptyTripStatus = pgEnum("empty_trip_status", ["OPEN", "BOOKED", "CANCELLED", "EXPIRED"]);
/** Nhận xét của khách · PENDING: chờ admin duyệt · PUBLISHED: hiện trên web · HIDDEN: không đăng. */
export const reviewStatus = pgEnum("review_status", ["PENDING", "PUBLISHED", "HIDDEN"]);
/** MATCHED: đã ghi vào đơn · UNMATCHED: chưa tìm được đơn · IGNORED: admin bỏ qua (không phải tiền đặt xe). */
export const bankTxStatus = pgEnum("bank_tx_status", ["MATCHED", "UNMATCHED", "IGNORED"]);

export type VehicleType = (typeof vehicleType.enumValues)[number];
export type OrderStatus = (typeof orderStatus.enumValues)[number];
export type PaymentMode = (typeof paymentMode.enumValues)[number];
export type LedgerKind = (typeof ledgerKind.enumValues)[number];
export type EmptyTripStatus = (typeof emptyTripStatus.enumValues)[number];
export type ReviewStatus = (typeof reviewStatus.enumValues)[number];
export type DriverRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CLOSED";
export type ChatStatus = "bot" | "waiting" | "human" | "closed";
export type ChatRole = "user" | "bot" | "staff" | "system";
export type DocumentSource = "file" | "url" | "text";
export type ZaloTarget = "ORDER" | "DRIVER" | "ADMIN";
export type TelegramEvent = "order_new" | "order_progress" | "no_driver" | "driver_request" | "chat" | "payment";
export type TelegramRef = "request" | "chat" | "order" | "lead";
/** STAFF: nhóm điều hành của nhân viên HTX · DRIVER: nhóm tài xế nhận đơn mới · LEAD: nhóm liên hệ khách tiềm năng. */
export type TelegramGroupKind = "STAFF" | "DRIVER" | "LEAD";
/** WEB: AI quét web · FACEBOOK: tiện ích Chrome · CHAT: khách để lại số ở khung chat website. */
export type LeadSource = "WEB" | "FACEBOOK" | "CSV" | "MANUAL" | "CHAT";
/** TRIP: người đang cần đi một chuyến · BUSINESS: nơi có thể thuê xe thường xuyên (công ty, khách sạn...). */
export type LeadKind = "TRIP" | "BUSINESS";
/** HOT: khớp · WARM: khớp một phần · DROP: không khớp. */
export type LeadTier = "HOT" | "WARM" | "DROP";
/** REFUSED: khách không muốn được liên hệ, mọi lần gặp lại đều bỏ qua. */
export type LeadStatus = "NEW" | "CONTACTING" | "WON" | "LOST" | "REFUSED";
export type RefundAccount = { bankBin: string; bankName: string; accountNumber: string; accountName: string };

// ---------- Quản trị ----------

export const users = pgTable("users", {
  id: id(),
  email: text().notNull().unique(),
  name: text().notNull(),
  passwordHash: text().notNull(),
  active: boolean().notNull().default(true),
  /** Zalo của admin (liên kết qua OA) để nhận báo đơn mới, đơn chờ lâu. */
  zaloUserId: text().unique(),
  /** Telegram của admin (liên kết qua bot) để bấm nút Duyệt, Tiếp nhận trong nhóm điều hành. */
  telegramUserId: text().unique(),
  telegramName: text(),
  lastLoginAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
});

/** Cấu hình dạng key → JSON (thông tin công ty, tài khoản nhận tiền, luật đặt xe...). */
export const settings = pgTable("settings", {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  updatedAt: updatedAt(),
});

// ---------- Vùng & bảng giá ----------

export const zones = pgTable("zones", {
  id: id(),
  code: text().notNull().unique(), // vd: HCM, VUNG_TAU
  name: text().notNull(), // vd: TP. Hồ Chí Minh
  /** Tên hiển thị ở trang tiếng Anh, vd "Ho Chi Minh City". Trống thì dùng tên tiếng Việt. */
  nameEn: text(),
  province: text(),
  /** Địa chỉ đón/trả điền sẵn cho khách ở trang đặt xe (khách vẫn sửa được). */
  defaultAddress: text(),
  sortOrder: integer().notNull().default(0),
  active: boolean().notNull().default(true),
  createdAt: createdAt(),
});

/** Giá trọn gói một chiều theo cặp vùng (có hướng) và hạng xe. */
export const routePrices = pgTable(
  "route_prices",
  {
    id: id(),
    originZoneId: uuid()
      .notNull()
      .references(() => zones.id, { onDelete: "cascade" }),
    destinationZoneId: uuid()
      .notNull()
      .references(() => zones.id, { onDelete: "cascade" }),
    vehicleType: vehicleType().notNull(),
    basePrice: integer().notNull(),
    distanceKm: integer(),
    durationMinutes: integer(),
    active: boolean().notNull().default(true),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("route_prices_route_vehicle").on(t.originZoneId, t.destinationZoneId, t.vehicleType)],
);

// ---------- Tài xế & xe ----------

export const drivers = pgTable("drivers", {
  id: id(),
  fullName: text().notNull(),
  phone: text().notNull().unique(),
  zaloUserId: text().unique(),
  /** Telegram của tài xế (chia sẻ số điện thoại với bot) để xin nhận đơn và nhận tin riêng. */
  telegramUserId: text().unique(),
  telegramName: text(),
  licenseNumber: text(), // số GPLX
  status: activeStatus().notNull().default("ACTIVE"),
  /** Mã đăng nhập trang tài xế (bcrypt). Admin cấp. */
  pinHash: text(),
  /** Số lần nhập sai mã liên tiếp; khoá tạm khi quá giới hạn. */
  pinFailures: integer().notNull().default(0),
  pinLockedUntil: timestamp({ withTimezone: true }),
  note: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Xe của HTX. Tài xế không gắn cố định với xe: chọn xe khi nhận đơn. */
export const vehicles = pgTable("vehicles", {
  id: id(),
  licensePlate: text().notNull().unique(),
  vehicleType: vehicleType().notNull(),
  model: text(), // vd: Toyota Innova
  color: text(),
  year: integer(),
  badgeNumber: text(), // số phù hiệu xe hợp đồng
  photos: jsonb().$type<string[]>().notNull().default([]),
  status: activeStatus().notNull().default("ACTIVE"),
  note: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------- Khách & đơn ----------

export const customers = pgTable("customers", {
  id: id(),
  fullName: text().notNull(),
  phone: text().notNull().unique(),
  zaloUserId: text().unique(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const orders = pgTable(
  "orders",
  {
    id: id(),
    code: text().notNull().unique(), // vd: TX261208001 (không dấu để dùng làm nội dung chuyển khoản)
    /** Khoá bí mật trong link theo dõi đơn /don/[code]?t=... */
    trackingToken: text().notNull(),
    source: orderSource().notNull().default("WEB"),
    status: orderStatus().notNull().default("PENDING_DRIVER"),
    /** Ngôn ngữ trang khách lúc đặt ("vi" | "en"): link theo dõi gửi khách mở đúng ngôn ngữ. */
    locale: text().notNull().default("vi"),

    customerId: uuid()
      .notNull()
      .references(() => customers.id),
    driverId: uuid().references(() => drivers.id),
    vehicleId: uuid().references(() => vehicles.id),

    originZoneId: uuid()
      .notNull()
      .references(() => zones.id),
    destinationZoneId: uuid()
      .notNull()
      .references(() => zones.id),
    pickupAddress: text().notNull(),
    dropoffAddress: text().notNull(),
    pickupTime: timestamp({ withTimezone: true }).notNull(),
    /** Giờ đón chiều về. Có giá trị = đơn khứ hồi: cùng tài xế, cùng xe, giá gồm cả hai chiều. */
    returnTime: timestamp({ withTimezone: true }),
    vehicleType: vehicleType().notNull(),
    passengerCount: integer().notNull().default(1),
    note: text(),

    /** Giá tham khảo từ bảng giá lúc đặt. */
    referencePrice: integer().notNull(),
    /** Giá khách chốt (có thể thấp hơn giá tham khảo khi trả giá). */
    totalPrice: integer().notNull(),
    feePercent: integer().notNull(),
    platformFee: integer().notNull(),
    driverNetIncome: integer().notNull(),
    paymentMode: paymentMode().notNull().default("DEPOSIT"),
    /** Số tiền khách cần chuyển cho HTX (cọc hoặc toàn bộ). */
    amountDue: integer().notNull(),
    amountPaid: integer().notNull().default(0),

    assignedAt: timestamp({ withTimezone: true }),
    paymentDeadline: timestamp({ withTimezone: true }),
    confirmedAt: timestamp({ withTimezone: true }),
    startedAt: timestamp({ withTimezone: true }),
    completedAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    cancelledBy: actorType(),
    cancelReason: text(),
    /** Số tiền HTX phải hoàn cho khách khi huỷ (tính theo luật huỷ lúc huỷ). */
    refundAmount: integer().notNull().default(0),
    /** Đã hoàn bao nhiêu (cộng dồn các lần hoàn). */
    refundedAmount: integer().notNull().default(0),
    refundedAt: timestamp({ withTimezone: true }),
    /** Khoản HTX giữ lại khi khách huỷ sát giờ (mất cọc). */
    forfeitAmount: integer().notNull().default(0),
    /** Tài khoản khách nhập để nhận hoàn tiền. */
    refundAccount: jsonb().$type<RefundAccount>(),
    /** Lần nhắc gần nhất (khách tăng giá / admin) khi chưa có tài xế. */
    remindedAt: timestamp({ withTimezone: true }),
    /** Zalo của khách đã liên kết với đơn này (gửi mã liên kết vào OA). */
    zaloUserId: text(),
    /** Đã nhắc khách/tài xế trước giờ đón. */
    tripRemindedAt: timestamp({ withTimezone: true }),
    /** Đã nhắc khách/tài xế trước giờ về (đơn khứ hồi). */
    returnRemindedAt: timestamp({ withTimezone: true }),
    contractNumber: text(),
    /** Băm IP người đặt, dùng chống spam. */
    ipHash: text(),
    /** Đơn đặt từ chuyến xe rỗng tài xế đăng. */
    emptyTripId: uuid(),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("orders_status_pickup").on(t.status, t.pickupTime),
    index("orders_customer").on(t.customerId),
    index("orders_driver").on(t.driverId),
  ],
);

/** Lịch sử đơn: đổi trạng thái, thanh toán, ghi chú. */
export const orderEvents = pgTable(
  "order_events",
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    type: text().notNull(), // vd: created, assigned, paid, cancelled, note
    fromStatus: orderStatus(),
    toStatus: orderStatus(),
    actor: actorType().notNull(),
    actorId: uuid(),
    data: jsonb().$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("order_events_order").on(t.orderId, t.createdAt)],
);

/** Tiền vào/ra của từng đơn (để đối soát và hoàn cọc). */
export const payments = pgTable(
  "payments",
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id),
    direction: paymentDirection().notNull().default("IN"),
    method: paymentMethod().notNull().default("VIETQR"),
    amount: integer().notNull(),
    /** Mã giao dịch ngân hàng / Sepay (chống ghi trùng). */
    reference: text().unique(),
    note: text(),
    confirmedBy: uuid().references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("payments_order").on(t.orderId)],
);

/** Công nợ tài xế ↔ HTX. */
export const driverLedger = pgTable(
  "driver_ledger",
  {
    id: id(),
    driverId: uuid()
      .notNull()
      .references(() => drivers.id),
    orderId: uuid().references(() => orders.id),
    kind: ledgerKind().notNull(),
    amount: integer().notNull(),
    note: text(),
    createdBy: uuid().references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("driver_ledger_driver").on(t.driverId, t.createdAt)],
);

/** Đánh giá của khách sau chuyến, mỗi đơn một đánh giá. */
export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: "cascade" }),
    driverId: uuid().references(() => drivers.id),
    rating: integer().notNull(),
    comment: text(),
    /** Khách đồng ý đăng nhận xét lên web (kèm tên rút gọn). */
    allowPublic: boolean().notNull().default(false),
    /** Tên rút gọn hiện trên web, vd "An N.". */
    displayName: text().notNull(),
    status: reviewStatus().notNull().default("PENDING"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("reviews_status").on(t.status, t.createdAt),
    index("reviews_driver").on(t.driverId),
    check("reviews_rating_range", sql`${t.rating} between 1 and 5`),
  ],
);

/** Bài cẩm nang trên website (chỉ tiếng Việt). Bài nháp không ai ngoài admin thấy. */
export const articles = pgTable(
  "articles",
  {
    id: id(),
    /** Phần cuối địa chỉ trang. Khoá lại sau lần đăng đầu để link đã gửi không hỏng. */
    slug: text().notNull().unique(),
    title: text().notNull(),
    /** Tóm tắt: hiện ở danh sách bài và kết quả Google. */
    excerpt: text().notNull().default(""),
    /** Nội dung theo cú pháp đơn giản, xem lib/article-text.ts. */
    body: text().notNull().default(""),
    /** Nơi đến bài nói tới: trang bài hiện giá và nút đặt xe, trang tuyến dẫn lại bài. */
    zoneId: uuid().references(() => zones.id, { onDelete: "set null" }),
    published: boolean().notNull().default(false),
    /** Lần đăng đầu tiên. */
    publishedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("articles_published").on(t.published, t.publishedAt)],
);

/** Chống xử lý trùng webhook (Zalo, Sepay...). */
export const webhookEvents = pgTable("webhook_events", {
  eventId: text().primaryKey(),
  source: text().notNull(),
  createdAt: createdAt(),
});

// ---------- Chuyến xe rỗng ----------

/** Tài xế đăng chiều chạy không có khách (thường là chiều về) với giá rẻ. Khách đặt là giữ chỗ ngay. */
export const emptyTrips = pgTable(
  "empty_trips",
  {
    id: id(),
    driverId: uuid()
      .notNull()
      .references(() => drivers.id),
    vehicleId: uuid()
      .notNull()
      .references(() => vehicles.id),
    originZoneId: uuid()
      .notNull()
      .references(() => zones.id),
    destinationZoneId: uuid()
      .notNull()
      .references(() => zones.id),
    /** Khung giờ đón tài xế nhận khách. */
    departFrom: timestamp({ withTimezone: true }).notNull(),
    departTo: timestamp({ withTimezone: true }).notNull(),
    price: integer().notNull(),
    /** Giá bảng giá lúc đăng, để khách thấy rẻ hơn bao nhiêu. */
    referencePrice: integer().notNull(),
    status: emptyTripStatus().notNull().default("OPEN"),
    orderId: uuid(),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("empty_trips_status_depart").on(t.status, t.departFrom), index("empty_trips_driver").on(t.driverId)],
);

// ---------- Sepay ----------

/** Giao dịch tiền vào tài khoản HTX do Sepay báo về. */
export const bankTransactions = pgTable(
  "bank_transactions",
  {
    id: id(),
    /** id giao dịch phía Sepay (chống ghi trùng khi Sepay gửi lại). */
    sepayId: text().notNull().unique(),
    gateway: text(),
    accountNumber: text(),
    amount: integer().notNull(),
    content: text().notNull().default(""),
    referenceCode: text(),
    transactionAt: timestamp({ withTimezone: true }).notNull(),
    status: bankTxStatus().notNull(),
    orderId: uuid().references(() => orders.id),
    /** Ghi chú xử lý: thiếu/thừa tiền, đơn đã huỷ... */
    note: text(),
    handledBy: uuid().references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("bank_transactions_status").on(t.status, t.createdAt)],
);

// ---------- AI đặt xe qua Zalo ----------

/** Hội thoại AI với một người dùng Zalo (đặt xe). Lưu dạng tin OpenAI-compatible. */
export const aiSessions = pgTable("ai_sessions", {
  zaloUserId: text().primaryKey(),
  messages: jsonb().$type<unknown[]>().notNull().default([]),
  /** Đơn AI đã tạo gần nhất trong hội thoại này. */
  lastOrderId: uuid(),
  inputTokens: integer().notNull().default(0),
  outputTokens: integer().notNull().default(0),
  /** Chi phí OpenRouter cộng dồn (USD). */
  costUsd: text().notNull().default("0"),
  updatedAt: updatedAt(),
  createdAt: createdAt(),
});

// ---------- Hình ảnh ----------

/** Ảnh tạo bằng AI trong quản trị. Đã nén (vài trăm KB) nên lưu thẳng trong cơ sở dữ liệu. */
export const siteImages = pgTable("site_images", {
  id: id(),
  prompt: text().notNull(),
  model: text().notNull(),
  data: bytea().notNull(),
  width: integer().notNull(),
  height: integer().notNull(),
  bytes: integer().notNull(),
  costUsd: text().notNull().default("0"),
  createdAt: createdAt(),
});

// ---------- Zalo OA ----------

/** Người dùng Zalo đã nhắn/quan tâm OA. Zalo chỉ cho OA nhắn lại trong 7 ngày kể từ lần tương tác cuối. */
export const zaloContacts = pgTable("zalo_contacts", {
  zaloUserId: text().primaryKey(),
  displayName: text(),
  followed: boolean().notNull().default(false),
  lastInteractionAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Mã liên kết Zalo: khách/tài xế/admin gửi mã này vào OA để nhận thông báo. */
export const zaloLinkCodes = pgTable(
  "zalo_link_codes",
  {
    code: text().primaryKey(),
    targetType: text().$type<ZaloTarget>().notNull(),
    targetId: uuid().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("zalo_link_codes_target").on(t.targetType, t.targetId)],
);

/** Nhật ký tin Zalo OA đã gửi (để admin kiểm tra ai đã nhận thông báo gì). */
export const zaloMessages = pgTable(
  "zalo_messages",
  {
    id: id(),
    orderId: uuid().references(() => orders.id, { onDelete: "cascade" }),
    recipientType: text().$type<ZaloTarget>().notNull(),
    recipientId: uuid(),
    zaloUserId: text().notNull(),
    kind: text().notNull(),
    text: text().notNull(),
    /** sent | failed | skipped */
    status: text().$type<"sent" | "failed" | "skipped">().notNull(),
    error: text(),
    createdAt: createdAt(),
  },
  (t) => [index("zalo_messages_order").on(t.orderId, t.createdAt), index("zalo_messages_created").on(t.createdAt)],
);

// ---------- Telegram ----------

/** Mã dùng một lần: GROUP để liên kết nhóm điều hành, DRIVER_GROUP: nhóm tài xế, ADMIN để gắn Telegram với tài khoản quản trị (targetId). */
export const telegramLinkCodes = pgTable("telegram_link_codes", {
  code: text().primaryKey(),
  kind: text().$type<"GROUP" | "DRIVER_GROUP" | "LEAD_GROUP" | "ADMIN">().notNull(),
  targetId: uuid(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/** Nhóm Telegram đã liên kết: nhóm điều hành của nhân viên hoặc nhóm tài xế. */
export const telegramGroups = pgTable(
  "telegram_groups",
  {
    id: id(),
    chatId: text().notNull(),
    /** Chủ đề trong nhóm dạng diễn đàn; chuỗi rỗng nếu không có. */
    threadId: text().notNull().default(""),
    title: text().notNull(),
    kind: text().$type<TelegramGroupKind>().notNull().default("STAFF"),
    /** Loại tin nhóm điều hành muốn nhận. Nhóm tài xế không dùng. */
    events: jsonb().$type<TelegramEvent[]>().notNull(),
    enabled: boolean().notNull().default(true),
    lastSentAt: timestamp({ withTimezone: true }),
    lastError: text(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("telegram_groups_chat").on(t.chatId, t.threadId)],
);

/** Tin có nút bấm đã gửi vào nhóm, lưu lại để sửa khi việc đã được xử lý. */
export const telegramMessages = pgTable(
  "telegram_messages",
  {
    id: id(),
    groupId: uuid()
      .notNull()
      .references(() => telegramGroups.id, { onDelete: "cascade" }),
    chatId: text().notNull(),
    messageId: integer().notNull(),
    /** Việc của tin: yêu cầu nhận đơn (driver_requests), hội thoại (chat_conversations), đơn (orders) hoặc khách tiềm năng (leads). */
    refType: text().$type<TelegramRef>().notNull(),
    refId: uuid().notNull(),
    html: text().notNull(),
    /** Đường dẫn trên website của nút mở. */
    path: text().notNull(),
    state: text().notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [index("telegram_messages_ref").on(t.refType, t.refId)],
);

// ---------- Tìm khách ----------

/** Chiến dịch quét web: AI tìm nơi có thể cần thuê xe theo mô tả, chạy mỗi ngày một lần. */
export const leadCampaigns = pgTable("lead_campaigns", {
  id: id(),
  name: text().notNull(),
  /** Ai là khách cần tìm, ai thì bỏ qua. */
  description: text().notNull(),
  keywords: text().notNull().default(""),
  area: text().notNull().default(""),
  enabled: boolean().notNull().default(true),
  /** Giờ chạy trong ngày, theo giờ Việt Nam (0–23). */
  runHour: integer().notNull().default(8),
  maxPerRun: integer().notNull().default(10),
  lastRunAt: timestamp({ withTimezone: true }),
  lastError: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const leads = pgTable(
  "leads",
  {
    id: id(),
    campaignId: uuid().references(() => leadCampaigns.id, { onDelete: "set null" }),
    conversationId: uuid().references(() => chatConversations.id, { onDelete: "set null" }),
    source: text().$type<LeadSource>().notNull(),
    kind: text().$type<LeadKind>().notNull(),
    tier: text().$type<LeadTier>().notNull(),
    /** Một câu AI giải thích vì sao xếp loại như vậy. */
    reason: text().notNull().default(""),
    status: text().$type<LeadStatus>().notNull().default("NEW"),
    name: text().notNull().default(""),
    phone: text(),
    email: text(),
    /** Trang có thông tin này: bài đăng, trang web của nơi cần thuê xe. */
    sourceUrl: text(),
    /** Tên nhóm hoặc trang nguồn, để người liên hệ biết khách từ đâu. */
    sourceName: text().notNull().default(""),
    content: text().notNull().default(""),
    /** Điểm đi, điểm đến như khách viết; mã vùng để tra bảng giá (null: ngoài bảng giá). */
    fromText: text().notNull().default(""),
    toText: text().notNull().default(""),
    fromZone: text(),
    toZone: text(),
    /** Ngày đi dạng YYYY-MM-DD. */
    travelDate: text(),
    passengers: integer(),
    vehicleType: vehicleType(),
    /** Người đang phụ trách: tài khoản quản trị, hoặc chỉ có tên khi bấm nút trong nhóm Telegram. */
    assigneeId: uuid().references(() => users.id, { onDelete: "set null" }),
    assigneeName: text(),
    assigneeTelegramId: text(),
    note: text().notNull().default(""),
    /** Chống trùng: xem dedupeKey() trong lib/leads. */
    dedupeKey: text().notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("leads_status").on(t.status, t.tier, t.createdAt), index("leads_phone").on(t.phone)],
);

/** Người đã từ chối: chỉ lưu bản băm của số điện thoại, email, trang web để không liên hệ lại, kể cả khi đã xoá dữ liệu khách. */
export const leadBlocks = pgTable("lead_blocks", {
  hash: text().primaryKey(),
  /** Khách tương ứng, để gỡ chặn khi bấm nhầm. Không khoá ngoại vì khách có thể đã bị xoá. */
  leadId: uuid(),
  createdAt: createdAt(),
});

/** Mỗi lần gọi AI để tìm hoặc lọc khách: theo dõi chi phí và chặn khi vượt mức trong ngày. */
export const leadRuns = pgTable(
  "lead_runs",
  {
    id: id(),
    kind: text().$type<"SCAN" | "FILTER">().notNull(),
    campaignId: uuid().references(() => leadCampaigns.id, { onDelete: "set null" }),
    found: integer().notNull().default(0),
    added: integer().notNull().default(0),
    searches: integer().notNull().default(0),
    costUsd: numeric().notNull().default("0"),
    error: text(),
    createdAt: createdAt(),
  },
  (t) => [index("lead_runs_created").on(t.createdAt)],
);

export const leadsRelations = relations(leads, ({ one }) => ({
  campaign: one(leadCampaigns, { fields: [leads.campaignId], references: [leadCampaigns.id] }),
  assignee: one(users, { fields: [leads.assigneeId], references: [users.id] }),
}));

// ---------- Chatbot trên website ----------

/** Hội thoại ở khung chat website. Mỗi trình duyệt của khách một hội thoại. */
export const chatConversations = pgTable(
  "chat_conversations",
  {
    id: id(),
    /** Băm mã bí mật lưu trong trình duyệt khách (không lưu mã gốc). */
    visitorHash: text().notNull().unique(),
    locale: text().$type<"vi" | "en">().notNull().default("vi"),
    /** bot: AI trả lời · waiting: đã báo nhân viên, AI vẫn trả lời · human: nhân viên tiếp nhận, AI im lặng · closed: đã xong. */
    status: text().$type<ChatStatus>().notNull().default("bot"),
    handoffReason: text(),
    assignedTo: uuid().references(() => users.id),
    unreadCount: integer().notNull().default(0),
    /** Đơn AI đã tạo cho khách trong hội thoại này. */
    orderIds: jsonb().$type<string[]>().notNull().default([]),
    ipHash: text(),
    /** AI đang soạn câu trả lời đến lúc này: chặn hai tin cùng hội thoại chạy song song. */
    busyUntil: timestamp({ withTimezone: true }),
    lastMessageAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("chat_conversations_status").on(t.status, t.lastMessageAt), index("chat_conversations_ip").on(t.ipHash)],
);

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: id(),
    conversationId: uuid()
      .notNull()
      .references(() => chatConversations.id, { onDelete: "cascade" }),
    role: text().$type<ChatRole>().notNull(),
    content: text().notNull(),
    /** Đã nằm trong ngữ cảnh của AI (ai_sessions). Tin lúc nhân viên tiếp nhận thì chưa. */
    inAi: boolean().notNull().default(false),
    userId: uuid().references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("chat_messages_conversation").on(t.conversationId, t.createdAt), index("chat_messages_created").on(t.createdAt)],
);

/** Câu trả lời mẫu nhân viên dạy AI (dùng cho cả chat website và Zalo). */
export const faqs = pgTable("faqs", {
  id: id(),
  question: text().notNull(),
  answer: text().notNull(),
  active: boolean().notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Tài liệu nạp cho AI tra cứu. Chỉ lưu phần chữ, không lưu file gốc. */
export const documents = pgTable("documents", {
  id: id(),
  title: text().notNull(),
  source: text().$type<DocumentSource>().notNull(),
  sourceUrl: text(),
  content: text().notNull(),
  charCount: integer().notNull(),
  active: boolean().notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const documentChunks = pgTable(
  "document_chunks",
  {
    id: id(),
    documentId: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    content: text().notNull(),
    /** Tiêu đề + nội dung đã bỏ dấu, để tìm kiếm. */
    searchText: text().notNull(),
  },
  (t) => [index("document_chunks_document").on(t.documentId)],
);

/** Tài xế xin nhận đơn: nhắn "NHAN <mã đơn>" vào Zalo OA hoặc bấm Nhận đơn trên Telegram; admin duyệt rồi đơn mới được gán. */
export const driverRequests = pgTable(
  "driver_requests",
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    /** Nơi gửi yêu cầu: đúng một trong hai kênh. */
    zaloUserId: text(),
    telegramUserId: text(),
    /** Tài xế HTX đã liên kết; trống nếu là người chưa có tài khoản. */
    driverId: uuid().references(() => drivers.id),
    /** Họ tên, SĐT, biển số, loại xe do người chưa có tài khoản gửi. Chưa được HTX kiểm tra. */
    info: text(),
    /** CLOSED: đơn đã giao tài xế khác hoặc đã huỷ. */
    status: text().$type<DriverRequestStatus>().notNull().default("PENDING"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("driver_requests_order_zalo").on(t.orderId, t.zaloUserId),
    index("driver_requests_zalo").on(t.zaloUserId, t.status),
    uniqueIndex("driver_requests_order_telegram").on(t.orderId, t.telegramUserId),
    index("driver_requests_telegram").on(t.telegramUserId, t.status),
  ],
);

// ---------- Quan hệ (cho db.query ... with) ----------

export const articlesRelations = relations(articles, ({ one }) => ({ zone: one(zones, { fields: [articles.zoneId], references: [zones.id] }) }));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  order: one(orders, { fields: [reviews.orderId], references: [orders.id] }),
  driver: one(drivers, { fields: [reviews.driverId], references: [drivers.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, { fields: [orders.customerId], references: [customers.id] }),
  driver: one(drivers, { fields: [orders.driverId], references: [drivers.id] }),
  vehicle: one(vehicles, { fields: [orders.vehicleId], references: [vehicles.id] }),
  originZone: one(zones, { fields: [orders.originZoneId], references: [zones.id], relationName: "origin" }),
  destinationZone: one(zones, {
    fields: [orders.destinationZoneId],
    references: [zones.id],
    relationName: "destination",
  }),
  events: many(orderEvents),
  payments: many(payments),
  driverRequests: many(driverRequests),
  emptyTrip: one(emptyTrips, { fields: [orders.emptyTripId], references: [emptyTrips.id] }),
}));

export const chatConversationsRelations = relations(chatConversations, ({ one, many }) => ({
  messages: many(chatMessages),
  assignee: one(users, { fields: [chatConversations.assignedTo], references: [users.id] }),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  conversation: one(chatConversations, { fields: [chatMessages.conversationId], references: [chatConversations.id] }),
  user: one(users, { fields: [chatMessages.userId], references: [users.id] }),
}));

export const driverRequestsRelations = relations(driverRequests, ({ one }) => ({
  order: one(orders, { fields: [driverRequests.orderId], references: [orders.id] }),
  driver: one(drivers, { fields: [driverRequests.driverId], references: [drivers.id] }),
}));

export const emptyTripsRelations = relations(emptyTrips, ({ one }) => ({
  driver: one(drivers, { fields: [emptyTrips.driverId], references: [drivers.id] }),
  vehicle: one(vehicles, { fields: [emptyTrips.vehicleId], references: [vehicles.id] }),
  originZone: one(zones, { fields: [emptyTrips.originZoneId], references: [zones.id], relationName: "tripOrigin" }),
  destinationZone: one(zones, {
    fields: [emptyTrips.destinationZoneId],
    references: [zones.id],
    relationName: "tripDestination",
  }),
}));

export const bankTransactionsRelations = relations(bankTransactions, ({ one }) => ({
  order: one(orders, { fields: [bankTransactions.orderId], references: [orders.id] }),
}));

export const zonesRelations = relations(zones, ({ many }) => ({
  originOrders: many(orders, { relationName: "origin" }),
  destinationOrders: many(orders, { relationName: "destination" }),
  tripOrigins: many(emptyTrips, { relationName: "tripOrigin" }),
  tripDestinations: many(emptyTrips, { relationName: "tripDestination" }),
}));

export const customersRelations = relations(customers, ({ many }) => ({ orders: many(orders) }));
export const driversRelations = relations(drivers, ({ many }) => ({ orders: many(orders), ledger: many(driverLedger) }));
export const vehiclesRelations = relations(vehicles, ({ many }) => ({ orders: many(orders) }));

export const orderEventsRelations = relations(orderEvents, ({ one }) => ({
  order: one(orders, { fields: [orderEvents.orderId], references: [orders.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
}));

export const driverLedgerRelations = relations(driverLedger, ({ one }) => ({
  driver: one(drivers, { fields: [driverLedger.driverId], references: [drivers.id] }),
  order: one(orders, { fields: [driverLedger.orderId], references: [orders.id] }),
}));
