"use server";

import { revalidatePath } from "next/cache";
import { getItem, findCustomerByPhone, saveCustomer, createRental, conflicts, normPhone, listItems, setPrices } from "@/server/repo";
import { applySetPrices } from "@/lib/sets";
import { addDays } from "@/lib/rental";

/**
 * Public: a customer sends a rental request from the website. Live pieces are
 * saved as a "request" in Keren's admin app (sample pieces are skipped).
 */
export async function submitSiteRequest(input: { productIds: string[]; eventDate: string; extraDays: number; name: string; phone: string }) {
  const phone = normPhone(String(input.phone ?? ""));
  const name = String(input.name ?? "").trim().slice(0, 120);
  const event = String(input.eventDate ?? "");
  const extra = Math.min(3, Math.max(0, Math.round(Number(input.extraDays) || 0)));
  if (!/^0\d{8,9}$/.test(phone)) return { ok: false as const, error: "נא להזין מספר טלפון תקין" };
  if (!name) return { ok: false as const, error: "נא להזין שם" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(event)) return { ok: false as const, error: "תאריך לא תקין" };

  const ids = (input.productIds ?? []).slice(0, 10)
    .filter((p) => /^KR-[A-Z0-9]+$/.test(p))
    .map((p) => p.slice(3).toLowerCase());
  const items = (await Promise.all(ids.map(getItem))).filter((i) => i && i.status === "published") as NonNullable<Awaited<ReturnType<typeof getItem>>>[];
  if (!items.length) return { ok: true as const, saved: false };

  const pickup = addDays(event, -1 - extra);
  const ret = addDays(event, 1);
  const c = await conflicts(items.map((i) => i.id), pickup, ret);
  if (c.length) return { ok: false as const, error: "אחד הפריטים כבר משוריין בתאריכים האלה. נסי תאריך אחר." };

  const existing = await findCustomerByPhone(phone);
  const customerId = existing?.id ?? (await saveCustomer(null, { name, phone, email: "", notes: "נוספה מבקשה באתר" }));
  // Full-outfit price when every published piece of a set is requested together.
  const [published, prices] = items.some((i) => i.set_id) ? await Promise.all([listItems("published"), setPrices()]) : [[], {} as Record<string, number>];
  const priced = applySetPrices(items.map((i) => ({
    id: i.id,
    price: i.rental_price,
    set: i.set_id,
    setSize: i.set_id ? published.filter((o) => o.set_id === i.set_id).length : 1,
    setPrice: i.set_id ? prices[i.set_id] ?? 0 : 0,
  })));
  const total = priced.reduce((s, l) => s + l.final, 0) + items.length * extra * 100;
  await createRental({
    customer_id: customerId,
    event_date: event,
    pickup_date: pickup,
    return_date: ret,
    status: "request",
    total,
    notes: existing && existing.name !== name ? `שם בבקשה: ${name}` : "",
    source: "site",
    lines: priced.map((l) => ({ item_id: l.id, price: l.final })),
  });
  revalidatePath("/", "layout");
  return { ok: true as const, saved: true };
}
