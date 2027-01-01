import { createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE = "campusly-admin-session";
const SESSION_SECONDS = 8 * 60 * 60;
const attempts = new Map<string, { count: number; resetAt: number }>();

export function adminAuthConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.length >= 32);
}

function signature(expiresAt: number): Buffer {
  return createHmac("sha256", process.env.ADMIN_SESSION_SECRET ?? "")
    .update(`campusly-admin:${expiresAt}`)
    .digest();
}

export function verifyAdminPassword(candidate: string, remoteKey: string): boolean {
  if (!adminAuthConfigured()) return false;
  const now = Date.now();
  const record = attempts.get(remoteKey);
  if (record && record.resetAt > now && record.count >= 8) return false;
  if (record && record.resetAt <= now) attempts.delete(remoteKey);

  const expected = Buffer.from(process.env.ADMIN_PASSWORD ?? "");
  const provided = Buffer.from(candidate);
  const expectedHash = createHmac("sha256", "campusly-password-check").update(expected).digest();
  const providedHash = createHmac("sha256", "campusly-password-check").update(provided).digest();
  const valid = timingSafeEqual(expectedHash, providedHash) && provided.length >= 8;
  if (valid) attempts.delete(remoteKey);
  else {
    const current = attempts.get(remoteKey);
    attempts.set(remoteKey, { count: (current?.count ?? 0) + 1, resetAt: current?.resetAt ?? now + 10 * 60_000 });
  }
  return valid;
}

export function createAdminSession(): { value: string; maxAge: number } {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  return { value: `${expiresAt}.${signature(expiresAt).toString("hex")}`, maxAge: SESSION_SECONDS };
}

export function isAdminSessionValid(value: string | undefined): boolean {
  if (!value || !adminAuthConfigured()) return false;
  const [rawExpiry, rawSignature, extra] = value.split(".");
  if (!rawExpiry || !rawSignature || extra !== undefined || !/^[a-f0-9]{64}$/i.test(rawSignature)) return false;
  const expiresAt = Number(rawExpiry);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return false;
  const supplied = Buffer.from(rawSignature, "hex");
  const expected = signature(expiresAt);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function adminCookieOptions(maxAge: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge };
}
