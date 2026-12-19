import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { demoUsers } from "../../domain/demo-users";
const runtime = globalThis as typeof globalThis & {
  liveopsLocalSessionSecret?: string;
};
function localSecret() {
  return (runtime.liveopsLocalSessionSecret ??=
    randomBytes(32).toString("hex"));
}
export const SESSION_COOKIE = "liveops_session";
export const SESSION_TTL = 60 * 60 * 8;
export function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV !== "production") return localSecret();
  throw new Error("SESSION_NOT_CONFIGURED");
}
export function signSession(userId: string, secret: string, now = Date.now()) {
  const payload = Buffer.from(
    JSON.stringify({
      version: 2,
      sub: userId,
      exp: Math.floor(now / 1000) + SESSION_TTL,
    }),
  ).toString("base64url");
  return (
    payload +
    "." +
    createHmac("sha256", secret).update(payload).digest("base64url")
  );
}
export function readSession(
  token: string | undefined,
  secret: string,
  now = Date.now(),
) {
  if (!token || token.length > 1024) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payload, signature] = parts;
    const expected = createHmac("sha256", secret).update(payload).digest();
    const actual = Buffer.from(signature, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return null;
    const value = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (
      value.version !== 2 ||
      !Number.isInteger(value.exp) ||
      value.exp <= Math.floor(now / 1000) ||
      value.exp > Math.floor(now / 1000) + SESSION_TTL
    )
      return null;
    return demoUsers.find((u) => u.id === value.sub) ?? null;
  } catch {
    return null;
  }
}
