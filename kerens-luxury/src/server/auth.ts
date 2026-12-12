import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getEnv } from "./env";
import { first, run } from "./db";

const COOKIE = "kr_admin";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days — Keren stays signed in on her phone
const ITER = 100_000; // Workers' PBKDF2 maximum

const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Constant-time string comparison. */
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iter: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256));
}
/** "pbkdf2$<iter>$<salt>$<hash>" — safe to keep in public config. */
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${await pbkdf2(password, salt, ITER)}`;
}
async function verifyHash(password: string, stored: string) {
  const [kind, iter, salt, hash] = stored.split("$");
  if (kind !== "pbkdf2" || !iter || !salt || !hash) return false;
  return same(await pbkdf2(password, unb64(salt), Number(iter)), hash);
}

const getSetting = async (k: string) => (await first<{ value: string }>("SELECT value FROM settings WHERE key = ?", k))?.value ?? "";
const putSetting = (k: string, v: string) =>
  run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", k, v);

/**
 * Password, in order: one Keren changed in the app (D1) → ADMIN_PASSWORD secret → ADMIN_PASSWORD_HASH var.
 * The ADMIN_PASSWORD secret also always works as a recovery password (see checkPassword).
 */
async function credential(): Promise<{ hash?: string; plain?: string } | null> {
  const fromApp = await getSetting("admin_hash").catch(() => "");
  if (fromApp) return { hash: fromApp };
  const env = await getEnv();
  const plain = (env.ADMIN_PASSWORD ?? "").trim();
  if (plain) return { plain };
  const hash = ((env as unknown as Record<string, string | undefined>).ADMIN_PASSWORD_HASH ?? "").trim();
  return hash ? { hash } : null;
}
export async function adminConfigured() {
  return !!(await credential());
}

/** Random cookie-signing key, kept in D1 (never in the public repo). */
async function sessionKey(rotate = false) {
  let k = rotate ? "" : await getSetting("session_key");
  if (!k) {
    k = b64(crypto.getRandomValues(new Uint8Array(32)));
    await putSetting("session_key", k);
  }
  return k;
}
async function sign(data: string, key: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

export async function isAdmin() {
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [exp, sig] = v.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const key = await getSetting("session_key").catch(() => "");
  return !!key && same(sig, await sign(exp, key));
}

/** Call at the top of every admin page and server action. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}

async function checkPassword(password: string) {
  const c = await credential();
  if (!c) return null;
  // Slow down guessing a little.
  await new Promise((r) => setTimeout(r, 400));
  const p = password.trim();
  if (c.hash ? await verifyHash(p, c.hash) : same(p, c.plain!)) return true;
  // Recovery: the ADMIN_PASSWORD secret in Cloudflare always signs in, even after a password was changed in the
  // app, so whoever owns the Cloudflare account can get back in.
  const secret = ((await getEnv()).ADMIN_PASSWORD ?? "").trim();
  return !!secret && same(p, secret);
}

async function setCookie(key: string) {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  (await cookies()).set(COOKIE, `${exp}.${await sign(exp, key)}`, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: MAX_AGE,
  });
}

export async function signIn(password: string) {
  const ok = await checkPassword(password);
  if (ok === null) return { ok: false as const, error: "עוד לא הוגדרה סיסמה לניהול." };
  if (!ok) return { ok: false as const, error: "סיסמה שגויה" };
  await setCookie(await sessionKey());
  return { ok: true as const };
}

/** Change the password from the app. Signs out every other device. */
export async function changePassword(current: string, next: string) {
  if (!(await checkPassword(current))) return { ok: false as const, error: "הסיסמה הנוכחית שגויה" };
  if (next.trim().length < 8) return { ok: false as const, error: "הסיסמה החדשה צריכה לפחות 8 תווים" };
  await putSetting("admin_hash", await hashPassword(next.trim()));
  await setCookie(await sessionKey(true));
  return { ok: true as const };
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}
