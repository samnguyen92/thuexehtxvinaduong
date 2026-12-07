import "server-only";
import { cookies } from "next/headers";
import { sealData, unsealData } from "iron-session";

export const SESSION_COOKIE = "tx_admin";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 ngày

export type SessionData = { userId: string; expiresAt: number };

function password() {
  const p = process.env.SESSION_PASSWORD;
  if (!p || p.length < 32) {
    throw new Error("SESSION_PASSWORD phải dài ít nhất 32 ký tự");
  }
  return p;
}

export async function getSession(): Promise<SessionData | null> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  try {
    const data = await unsealData<Partial<SessionData>>(raw, {
      password: password(),
      ttl: MAX_AGE,
    });
    if (!data.userId || !data.expiresAt || data.expiresAt < Date.now()) {
      return null;
    }
    return data as SessionData;
  } catch {
    return null;
  }
}

export async function createSession(userId: string) {
  const expiresAt = Date.now() + MAX_AGE * 1000;
  const sealed = await sealData({ userId, expiresAt } satisfies SessionData, {
    password: password(),
    ttl: MAX_AGE,
  });
  (await cookies()).set(SESSION_COOKIE, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
