import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { ZaloSchema, getSetting, type ZaloSettings } from "@/lib/settings";

const OAUTH = "https://oauth.zaloapp.com/v4/oa";
const OPENAPI = "https://openapi.zalo.me";

/** ZALO_DRY_RUN=1: không gọi Zalo, chỉ ghi log (chạy thử trên máy). */
export const DRY_RUN = process.env.ZALO_DRY_RUN === "1";

export async function getZalo() {
  return getSetting("zalo");
}

/**
 * Ghi đè từng trường (gộp JSONB trong một câu lệnh) để hai yêu cầu cùng lúc không ghi đè token của nhau.
 */
export async function updateZalo(patch: Partial<ZaloSettings>, tx: Pick<typeof db, "execute"> = db) {
  const json = JSON.stringify(patch);
  await tx.execute(sql`
    insert into settings (key, value) values ('zalo', ${json}::jsonb)
    on conflict (key) do update set value = settings.value || ${json}::jsonb, updated_at = now()`);
}

/** Đã kết nối OA (có token) hoặc đang chạy thử. */
export function zaloReady(z: ZaloSettings) {
  return DRY_RUN || Boolean(z.appId && z.refreshToken);
}

/** Link mở khung chat OA (ưu tiên link nhập ở Thông tin công ty). */
export function oaChatUrl(z: ZaloSettings, companyZaloUrl: string) {
  return companyZaloUrl || (z.oaId ? `https://zalo.me/${z.oaId}` : "");
}

// ---------- OAuth (PKCE) ----------

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: string | number;
  error?: number;
  error_name?: string;
  error_description?: string;
  message?: string;
};

async function tokenRequest(z: ZaloSettings, form: Record<string, string>) {
  const res = await fetch(`${OAUTH}/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", secret_key: z.appSecret },
    body: new URLSearchParams({ app_id: z.appId, ...form }).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json()) as TokenResponse;
  if (!json.access_token) {
    throw new Error(`Zalo: ${json.error_description || json.message || json.error_name || "không lấy được access token"}`);
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? "",
    // Access token Zalo OA sống khoảng 25 giờ; trừ hao 10 phút.
    accessTokenExpiresAt: Date.now() + (Number(json.expires_in) || 90_000) * 1000 - 10 * 60_000,
  };
}

export function createPkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

/** Giá trị "state" gửi kèm khi xin quyền: băm từ code_verifier, không lộ verifier. */
export function oauthState(verifier: string) {
  return createHash("sha256").update(`state:${verifier}`).digest("hex").slice(0, 24);
}

export function permissionUrl(z: ZaloSettings, redirectUri: string, challenge: string, state: string) {
  const u = new URL(`${OAUTH}/permission`);
  u.searchParams.set("app_id", z.appId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("code_challenge", challenge);
  u.searchParams.set("state", state);
  return u.toString();
}

export async function exchangeCode(z: ZaloSettings, code: string) {
  return tokenRequest(z, { code, grant_type: "authorization_code", code_verifier: z.pendingCodeVerifier });
}

/**
 * Access token còn hạn; tự làm mới khi sắp hết hạn.
 * Refresh token của Zalo chỉ dùng được một lần: khoá trong Postgres để hai yêu cầu cùng lúc
 * (nhiều hàm Vercel chạy song song) không cùng làm mới và làm hỏng token.
 */
export async function getAccessToken(): Promise<string> {
  const z = await getZalo();
  if (z.accessToken && z.accessTokenExpiresAt > Date.now()) return z.accessToken;
  if (!z.refreshToken) throw new Error("Chưa kết nối Zalo OA");

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('zalo_token'))`);
    const row = await tx.query.settings.findFirst({ where: eq(schema.settings.key, "zalo") });
    const cur = ZaloSchema.parse(row?.value ?? {});
    if (cur.accessToken && cur.accessTokenExpiresAt > Date.now()) return cur.accessToken;
    let t: Awaited<ReturnType<typeof tokenRequest>>;
    try {
      t = await tokenRequest(cur, { refresh_token: cur.refreshToken, grant_type: "refresh_token" });
    } catch (e) {
      const msg = `Không làm mới được token Zalo, hãy bấm Kết nối lại. ${e instanceof Error ? e.message : ""}`;
      await updateZalo({ lastError: msg, lastErrorAt: Date.now() });
      throw e;
    }
    await updateZalo({ ...t, refreshToken: t.refreshToken || cur.refreshToken }, tx);
    return t.accessToken;
  });
}

// ---------- OpenAPI ----------

async function openapi<T>(path: string, token: string, init?: { method?: string; body?: object }) {
  const res = await fetch(`${OPENAPI}${path}`, {
    method: init?.method ?? "GET",
    headers: { access_token: token, ...(init?.body ? { "Content-Type": "application/json" } : {}) },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json()) as { error: number; message: string; data?: T };
  if (json.error !== 0) throw new Error(`Zalo (${json.error}): ${json.message}`);
  return json.data as T;
}

export async function getOaInfo(token: string) {
  return openapi<{ oa_id: string; name: string }>("/v2.0/oa/getoa", token);
}

/** Tin tư vấn (chỉ gửi được trong 7 ngày kể từ lần người dùng tương tác OA gần nhất). */
export async function sendText(userId: string, text: string) {
  if (DRY_RUN) {
    console.log(`[zalo dry-run] → ${userId}\n${text}\n`);
    return;
  }
  const token = await getAccessToken();
  await openapi("/v3.0/oa/message/cs", token, {
    method: "POST",
    body: { recipient: { user_id: userId }, message: { text } },
  });
}

export async function getDisplayName(userId: string) {
  if (DRY_RUN) return undefined;
  try {
    const token = await getAccessToken();
    const d = await openapi<{ display_name?: string }>(
      `/v3.0/oa/user/detail?data=${encodeURIComponent(JSON.stringify({ user_id: userId }))}`,
      token,
    );
    return d.display_name;
  } catch {
    return undefined;
  }
}

// ---------- Webhook ----------

/**
 * Chữ ký webhook: header X-ZEvent-Signature = "mac=" + sha256(appId + rawBody + timestamp + OA Secret Key).
 * Chưa nhập OA Secret Key thì chỉ kiểm tra app_id.
 */
export function verifySignature(
  z: ZaloSettings,
  rawBody: string,
  body: { app_id?: string; timestamp?: string | number },
  header: string | null,
) {
  if (!z.appId || String(body.app_id ?? "") !== z.appId) return false;
  if (!z.oaSecretKey) return true;
  if (!header) return false;
  const got = Buffer.from(header.replace(/^mac=/, ""));
  const expected = Buffer.from(
    createHash("sha256").update(`${z.appId}${rawBody}${body.timestamp ?? ""}${z.oaSecretKey}`).digest("hex"),
  );
  return got.length === expected.length && timingSafeEqual(got, expected);
}

export type ZaloEvent = {
  app_id?: string;
  event_name?: string;
  timestamp?: string;
  sender?: { id: string };
  follower?: { id: string };
  user_id_by_app?: string;
  message?: { msg_id?: string; text?: string };
};
