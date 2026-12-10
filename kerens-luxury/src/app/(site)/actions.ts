"use server";

import { revalidatePath } from "next/cache";
import { getItem, findCustomerByPhone, saveCustomer, createRental, conflicts, normPhone, listItems, setPrices, getLead, insertLead, openLeadForCustomer, setCustomerEmailIfEmpty, addSubscriber, isEmail, normEmail } from "@/server/repo";
import { isRef } from "@/lib/inquiry";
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

/**
 * Public: "book a fitting" form. Saves the customer and an inquiry in Keren's
 * admin app; the browser opens WhatsApp with the same details at the same time.
 * The email joins the mailing list only when she ticked the consent box.
 */
export async function submitInquiry(input: {
  ref: string; name: string; phone: string; email?: string; eventDate?: string;
  wanted?: string; times?: string; item?: string; consent?: boolean; website?: string;
}) {
  if (input.website) return { ok: true as const }; // honeypot: bots fill every field
  const ref = String(input.ref ?? "");
  const phone = normPhone(String(input.phone ?? ""));
  const name = String(input.name ?? "").trim().slice(0, 120);
  const email = normEmail(String(input.email ?? "")).slice(0, 120);
  const event = String(input.eventDate ?? "");
  if (!isRef(ref)) return { ok: false as const, error: "משהו השתבש. נסי לרענן את הדף." };
  if (!name) return { ok: false as const, error: "נא להזין שם" };
  if (!/^0\d{8,9}$/.test(phone)) return { ok: false as const, error: "נא להזין מספר טלפון תקין" };
  if (email && !isEmail(email)) return { ok: false as const, error: "כתובת האימייל לא תקינה" };
  if (event && !/^\d{4}-\d{2}-\d{2}$/.test(event)) return { ok: false as const, error: "תאריך לא תקין" };
  if (await getLead(ref)) return { ok: true as const }; // double tap

  const existing = await findCustomerByPhone(phone);
  const customerId = existing?.id ?? (await saveCustomer(null, { name, phone, email, notes: "נוספה מטופס מדידה באתר" }));
  if (existing && email) await setCustomerEmailIfEmpty(existing.id, email);

  const code = String(input.item ?? "");
  const item = /^KR-[A-Z0-9]+$/.test(code) ? await getItem(code.slice(3).toLowerCase()) : null;
  const wanted = String(input.wanted ?? "").trim().slice(0, 1000);
  const times = String(input.times ?? "").trim().slice(0, 300);
  const notes = [
    times && `זמנים נוחים למדידה: ${times}`,
    existing && existing.name !== name && `שם בטופס: ${name}`,
  ].filter(Boolean).join("\n");

  // Writing again within half an hour (e.g. adding a detail)? Keep one inquiry.
  const open = existing ? await openLeadForCustomer(existing.id) : null;
  if (!(open && Date.now() - Date.parse(open.created_at) < 30 * 60_000)) {
    await insertLead(ref, {
      customer_id: customerId,
      status: "new",
      source: "האתר",
      event_date: event,
      wanted,
      fitting_at: "",
      items: item && item.status === "published" ? [item.id] : [],
      notes,
    });
  }
  if (email && input.consent) await addSubscriber({ email, name, phone, customer_id: customerId, source: "טופס מדידה" });
  revalidatePath("/admin", "layout");
  return { ok: true as const };
}

/** Public: the "monthly letter" sign-up in the footer — signing up is the consent. */
export async function subscribeNewsletter(emailRaw: string, website?: string) {
  if (website) return { ok: true as const };
  const email = normEmail(String(emailRaw ?? "")).slice(0, 120);
  if (!isEmail(email)) return { ok: false as const, error: "כתובת האימייל לא תקינה" };
  await addSubscriber({ email, source: "מכתב חודשי באתר" });
  return { ok: true as const };
}
