import "server-only";
import { cookies } from "next/headers";
import { sealData, unsealData } from "iron-session";

/** Hai loại phiên tách biệt: quản trị và tài xế. */
export const SESSION_COOKIES = { admin: "tx_admin", driver: "tx_driver" } as const;
type Kind = keyof typeof SESSION_COOKIES;

const MAX_AGE: Record<Kind, number> = {
  admin: 60 * 60 * 24 * 7, // 7 ngày
  driver: 60 * 60 * 24 * 30, // 30 ngày: tài xế mở từ điện thoại, không bắt đăng nhập lại thường xuyên
};

type SessionData = { id: string; expiresAt: number };

function password() {
  const p = process.env.SESSION_PASSWORD;
  if (!p || p.length < 32) throw new Error("SESSION_PASSWORD phải dài ít nhất 32 ký tự");
  return p;
}

async function read(kind: Kind): Promise<string | null> {
  const raw = (await cookies()).get(SESSION_COOKIES[kind])?.value;
  if (!raw) return null;
  try {
    const data = await unsealData<Partial<SessionData>>(raw, { password: password(), ttl: MAX_AGE[kind] });
    if (!data.id || !data.expiresAt || data.expiresAt < Date.now()) return null;
    return data.id;
  } catch {
    return null;
  }
}

async function write(kind: Kind, id: string) {
  const maxAge = MAX_AGE[kind];
  const sealed = await sealData({ id, expiresAt: Date.now() + maxAge * 1000 } satisfies SessionData, {
    password: password(),
    ttl: maxAge,
  });
  (await cookies()).set(SESSION_COOKIES[kind], sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export const getAdminSessionId = () => read("admin");
export const createAdminSession = (userId: string) => write("admin", userId);
export const getDriverSessionId = () => read("driver");
export const createDriverSession = (driverId: string) => write("driver", driverId);

export async function deleteSession(kind: Kind) {
  (await cookies()).delete(SESSION_COOKIES[kind]);
}
