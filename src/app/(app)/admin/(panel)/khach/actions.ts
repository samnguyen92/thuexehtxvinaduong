"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { firstIssue, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { MAX_BATCH } from "@/lib/leads/ai";
import { LEAD_TIER_LABELS } from "@/lib/leads/labels";
import { findPhones } from "@/lib/leads/parse";
import { runCampaignNow } from "@/lib/leads/scan";
import { assignLead, deleteLeads, ingestPosts, setLeadStatus, type PostInput } from "@/lib/leads/store";
import { LeadsSchema, getSetting, patchSetting } from "@/lib/settings";

function done(message: string): ActionResult {
  revalidatePath("/admin", "layout");
  return { ok: true, message };
}
const uuid = (v: string) => z.uuid().parse(v);

// ---------- Nhập khách ----------

export async function addLead(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const get = (k: string) => String(fd.get(k) ?? "").trim();
  const content = get("content");
  if (content.length < 5) return { ok: false, error: "Dán nội dung bài đăng hoặc ghi khách cần gì" };
  if (get("phone") && !findPhones(get("phone")).length) return { ok: false, error: "Số điện thoại không hợp lệ" };
  const { results, warning } = await ingestPosts("MANUAL", [{ content, name: get("name"), phone: get("phone"), sourceUrl: get("url"), sourceName: get("source") }]);
  const [r] = results;
  if (r.result === "duplicate") return { ok: false, error: "Khách này đã có trong hộp thư" };
  if (r.result === "blocked") return { ok: false, error: "Người này đã từ chối được liên hệ nên không thêm" };
  return done(warning ? `Đã lưu ở mục Ấm. ${warning}` : r.tier === "DROP" ? `Đã lưu ở mục AI loại. ${r.reason}` : `Đã lưu ở mục ${LEAD_TIER_LABELS[r.tier!]}`);
}

const CsvRow = z.object({ content: z.string().max(3000), name: z.string().max(120), phone: z.string().max(40), url: z.string().max(1000), source: z.string().max(200) });

export type ImportResult = { ok: true; added: number; hot: number; duplicate: number; blocked: number; warning: string | null } | { ok: false; error: string };

/** Nhập một phần file CSV; trình duyệt gửi lần lượt từng phần. */
export async function importCsvBatch(rows: unknown): Promise<ImportResult> {
  await requireAdmin();
  const parsed = z.array(CsvRow).min(1).max(MAX_BATCH).safeParse(rows);
  if (!parsed.success) return { ok: false, error: "File có dòng không hợp lệ" };
  const posts: PostInput[] = parsed.data.map((r) => ({ content: r.content, name: r.name, phone: r.phone, sourceUrl: r.url, sourceName: r.source }));
  const { results, warning } = await ingestPosts("CSV", posts);
  const n = (k: string) => results.filter((r) => r.result === k).length;
  revalidatePath("/admin", "layout");
  return { ok: true, added: n("added"), hot: results.filter((r) => r.tier === "HOT").length, duplicate: n("duplicate"), blocked: n("blocked"), warning };
}

// ---------- Chi tiết khách ----------

export async function changeStatus(id: string, status: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const to = z.enum(["NEW", "CONTACTING", "WON", "LOST", "REFUSED"]).parse(status);
  const lead = await setLeadStatus(uuid(id), to, admin);
  return lead ? done("Đã cập nhật") : { ok: false, error: "Khách đã ở trạng thái này, tải lại trang để xem" };
}

export async function assign(id: string, userId: string): Promise<ActionResult> {
  await requireAdmin();
  const user = userId ? await db.query.users.findFirst({ where: and(eq(schema.users.id, uuid(userId)), eq(schema.users.active, true)), columns: { id: true, name: true } }) : null;
  if (userId && !user) return { ok: false, error: "Không tìm thấy nhân viên này" };
  await assignLead(uuid(id), user ?? null);
  return done(user ? `Đã giao cho ${user.name}` : "Đã bỏ phân công");
}

const optional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" ? null : v), schema.nullable());
const DetailSchema = z.object({
  name: z.string().trim().max(120),
  phone: z.string().trim(),
  fromZone: optional(z.string().max(40)),
  toZone: optional(z.string().max(40)),
  travelDate: optional(z.iso.date("Ngày đi không hợp lệ")),
  passengers: optional(z.coerce.number("Số người không hợp lệ").int("Số người không hợp lệ").min(1, "Số người không hợp lệ").max(100, "Số người không hợp lệ")),
  vehicleType: optional(z.enum(schema.vehicleType.enumValues)),
  tier: z.enum(["HOT", "WARM", "DROP"]),
  note: z.string().trim().max(2000, "Ghi chú quá dài"),
});

export async function saveLead(id: string, _prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const lead = await db.query.leads.findFirst({ where: eq(schema.leads.id, uuid(id)) });
  if (!lead) return { ok: false, error: "Khách này không còn trong hộp thư" };
  // Khách doanh nghiệp không có ô chuyến đi: giữ giá trị đang lưu.
  const parsed = DetailSchema.safeParse(Object.fromEntries(Object.keys(DetailSchema.shape).map((k) => [k, fd.has(k) ? String(fd.get(k)) : (lead[k as keyof typeof lead] ?? "")])));
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const d = parsed.data;
  const phone = d.phone ? findPhones(d.phone, lead.kind === "BUSINESS")[0] : null;
  if (phone === undefined) return { ok: false, error: "Số điện thoại không hợp lệ" };
  await db
    .update(schema.leads)
    .set({
      ...d,
      phone,
      // Đổi vùng thì chữ khách viết không còn đúng nữa.
      ...(d.fromZone !== lead.fromZone ? { fromText: "" } : {}),
      ...(d.toZone !== lead.toZone ? { toText: "" } : {}),
    })
    .where(eq(schema.leads.id, lead.id));
  return done("Đã lưu");
}

export async function removeLead(id: string): Promise<ActionResult> {
  await requireAdmin();
  await deleteLeads([uuid(id)]);
  revalidatePath("/admin", "layout");
  redirect("/admin/khach");
}

// ---------- Chiến dịch ----------

const CampaignSchema = z.object({
  name: z.string().trim().min(2, "Nhập tên chiến dịch").max(100),
  description: z.string().trim().min(20, "Mô tả khách cần tìm rõ hơn một chút").max(2000),
  keywords: z.string().trim().max(500),
  area: z.string().trim().max(200),
  runHour: z.coerce.number().int().min(0).max(23),
  maxPerRun: z.coerce.number().int().min(5, "Mỗi lần tìm từ 5 đến 20 nơi").max(20, "Mỗi lần tìm từ 5 đến 20 nơi"),
  enabled: z.boolean(),
});

export async function saveCampaign(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = CampaignSchema.safeParse({ ...Object.fromEntries(fd), enabled: fd.get("enabled") === "on" });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const id = String(fd.get("id") ?? "");
  if (id) await db.update(schema.leadCampaigns).set(parsed.data).where(eq(schema.leadCampaigns.id, uuid(id)));
  else await db.insert(schema.leadCampaigns).values(parsed.data);
  return done(id ? "Đã lưu chiến dịch" : "Đã tạo chiến dịch");
}

export async function scanNow(id: string): Promise<ActionResult> {
  await requireAdmin();
  const res = await runCampaignNow(uuid(id));
  revalidatePath("/admin", "layout");
  return res.ok ? { ok: true, message: res.added ? `Tìm được ${res.found} nơi, thêm ${res.added} khách mới` : "Không có khách mới lần này" } : res;
}

export async function deleteCampaign(id: string): Promise<ActionResult> {
  await requireAdmin();
  await db.delete(schema.leadCampaigns).where(eq(schema.leadCampaigns.id, uuid(id)));
  return done("Đã xoá chiến dịch. Khách đã tìm được vẫn còn trong hộp thư.");
}

// ---------- Cài đặt ----------

export async function saveLeadSettings(_prev: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const cur = await getSetting("leads");
  const get = (k: string) => String(fd.get(k) ?? "").trim();
  const patch = {
    autoScan: fd.get("autoScan") === "on",
    dailyUsd: Number(get("dailyUsd").replace(",", ".")),
    model: get("model"),
    retentionDays: Number(get("retentionDays")),
    postFilter: get("postFilter"),
  };
  const parsed = LeadsSchema.safeParse({ ...cur, ...patch });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  await patchSetting("leads", patch);
  return done("Đã lưu cài đặt");
}

/** Tạo mã kết nối cho tiện ích Chrome. Chỉ lưu bản băm nên mã gốc chỉ trả về một lần. */
export async function newExtensionToken(): Promise<{ token: string }> {
  await requireAdmin();
  const token = `khach_${randomBytes(24).toString("base64url")}`;
  await patchSetting("leads", { extTokenHash: createHash("sha256").update(token).digest("base64url"), extTokenAt: Date.now() });
  revalidatePath("/admin/khach/cai-dat");
  return { token };
}

export async function revokeExtensionToken(): Promise<ActionResult> {
  await requireAdmin();
  await patchSetting("leads", { extTokenHash: "", extTokenAt: 0 });
  return done("Đã ngắt tiện ích, mã cũ không dùng được nữa");
}
