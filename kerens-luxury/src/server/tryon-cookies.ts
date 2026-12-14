import "server-only";
import { cookies, headers } from "next/headers";
import { newId } from "./db";
import { getSession, tryonSettings } from "./tryon";
import { isAdmin } from "./auth";

/** Open to visitors when Keren turned it on; the admin can always try it (to test before opening). */
export async function tryonOpen() {
  return (await tryonSettings()).on || (await isAdmin());
}

const SESSION = "kr_fit";
const DEVICE = "kr_dev";
const opts = (days: number) => ({ httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge: days * 24 * 3600 });

/** The visitor's fitting-room session (from her cookie), if any. */
export async function currentTryon() {
  const id = (await cookies()).get(SESSION)?.value ?? "";
  return /^[a-z0-9]{24}$/.test(id) ? getSession(id) : null;
}
export async function setTryonCookie(id: string) {
  (await cookies()).set(SESSION, id, opts(30));
}
export async function clearTryonCookie() {
  (await cookies()).delete(SESSION);
}
/** A random id for this browser, kept a year — the per-device limit. Read-only in server components. */
export async function deviceId(create = false) {
  const jar = await cookies();
  const got = jar.get(DEVICE)?.value ?? "";
  if (/^[a-z0-9]{20}$/.test(got)) return got;
  if (!create) return "";
  const id = newId(20);
  jar.set(DEVICE, id, opts(365));
  return id;
}
/** Hashed network address (only compared, never shown). */
export async function ipHash() {
  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (!ip) return "";
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`kr-fit:${ip}`));
  return Buffer.from(d).toString("hex").slice(0, 24);
}
