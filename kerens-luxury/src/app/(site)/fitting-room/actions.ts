"use server";

import { revalidatePath } from "next/cache";
import { generate, startSession, updateSessionDetails, remainingFor, getSession } from "@/server/tryon";
import { currentTryon, setTryonCookie, clearTryonCookie, deviceId, ipHash, tryonOpen } from "@/server/tryon-cookies";
import { StudioError } from "@/server/studio";
import { euSize } from "@/lib/size";

type R<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };
const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

export async function joinAction(v: { name: string; phone: string; height: string; size: string; consent: boolean; marketing: boolean; website?: string }): Promise<R> {
  if (v.website) return { ok: false, error: "שגיאה" }; // honeypot
  if (!(await tryonOpen())) return { ok: false, error: "תא המדידה סגור כרגע." };
  const name = s(v.name, 80);
  const phone = s(v.phone, 20).replace(/[^\d]/g, "");
  const height = Math.round(Number(v.height));
  if (name.length < 2) return { ok: false, error: "נא להזין שם" };
  if (!/^0\d{8,9}$/.test(phone)) return { ok: false, error: "נא להזין מספר טלפון תקין" };
  if (!(height >= 130 && height <= 200)) return { ok: false, error: "נא להזין גובה בס״מ (למשל 165)" };
  if (euSize(v.size) == null) return { ok: false, error: "בחרי את המידה שלך" };
  if (!v.consent) return { ok: false, error: "כדי להמשיך צריך לאשר את התנאים" };
  const device = await deviceId(true);
  const id = await startSession({ name, phone, height, usual_size: s(v.size, 10), marketing: !!v.marketing, device });
  await setTryonCookie(id);
  revalidatePath("/fitting-room");
  return { ok: true };
}

export async function detailsAction(v: { height: string; size: string }): Promise<R> {
  const me = await currentTryon();
  if (!me) return { ok: false, error: "צריך להיכנס שוב" };
  const height = Math.round(Number(v.height));
  if (!(height >= 130 && height <= 200) || euSize(v.size) == null) return { ok: false, error: "גובה או מידה לא תקינים" };
  await updateSessionDetails(me.id, { height, usual_size: s(v.size, 10) });
  revalidatePath("/fitting-room");
  return { ok: true };
}

export async function generateAction(itemIds: string[]): Promise<R<{ id: string; remaining: number }>> {
  const me = await currentTryon();
  if (!me) return { ok: false, error: "צריך להיכנס שוב" };
  const device = await deviceId(true);
  try {
    const out = await generate(me, (Array.isArray(itemIds) ? itemIds : []).map((x) => s(x, 20).toLowerCase()), device, await ipHash(), await tryonOpen());
    const fresh = (await getSession(me.id)) ?? me;
    revalidatePath("/fitting-room");
    return { ok: true, data: { id: out.id, remaining: await remainingFor(fresh, device) } };
  } catch (e) {
    if (e instanceof StudioError) return { ok: false, error: e.message };
    console.error("tryon", e);
    return { ok: false, error: "משהו השתבש. נסי שוב בעוד רגע." };
  }
}

export async function leaveAction(): Promise<R> {
  await clearTryonCookie();
  revalidatePath("/fitting-room");
  return { ok: true };
}
