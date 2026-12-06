import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getEnv } from "./env";

const COOKIE = "kr_admin";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days — Keren stays signed in on her phone

const enc = new TextEncoder();

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(`kerens:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

/** Constant-time string comparison. */
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function adminPassword() {
  const env = await getEnv();
  return (env.ADMIN_PASSWORD ?? "").trim();
}

export async function isAdmin() {
  const secret = await adminPassword();
  if (!secret) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [exp, sig] = v.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return same(sig, await hmac(secret, exp));
}

/** Call at the top of every admin page and server action. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}

export async function signIn(password: string) {
  const secret = await adminPassword();
  if (!secret) return { ok: false as const, error: "הסיסמה עוד לא הוגדרה ב-Cloudflare (ADMIN_PASSWORD)." };
  // Slow down guessing a little.
  await new Promise((r) => setTimeout(r, 400));
  if (!same(password.trim(), secret)) return { ok: false as const, error: "סיסמה שגויה" };
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  (await cookies()).set(COOKIE, `${exp}.${await hmac(secret, exp)}`, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
  return { ok: true as const };
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}
