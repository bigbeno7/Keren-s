"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getItem, findCustomerByPhone, saveCustomer, createRental, conflicts, normPhone, listItems, setPrices, getLead, insertLead, openLeadForCustomer, setCustomerEmailIfEmpty, addSubscriber, isEmail, normEmail,
  getLeadByToken, ensureLeadToken, recordCustomerAction, bookedFittings, getSettings, getRental, rentalFingerprint } from "@/server/repo";
import { isRef } from "@/lib/inquiry";
import { freeSlots, parseRules, slotRangeEnd } from "@/lib/slots";
import { formatFitting, nowIL } from "@/lib/fitting";
import { formatDate, addDays, priceRental } from "@/lib/rental";
import { setSizes } from "@/lib/sets";
import { rental } from "@/config/brand";
import { formatPrice } from "@/lib/format";
import { logEvent, getContractByToken, signContract } from "@/server/rentals";
import { namesMatch } from "@/lib/contract";

/**
 * Public: a customer sends a rental request from the website. Live pieces are
 * saved as a "request" in Keren's admin app (sample pieces are skipped).
 */
export async function submitSiteRequest(input: { productIds: string[]; eventDate: string; extraDays: number; name: string; phone: string; leadToken?: string }) {
  const phone = normPhone(String(input.phone ?? ""));
  const name = String(input.name ?? "").trim().slice(0, 120);
  const event = String(input.eventDate ?? "");
  const extra = Math.min(rental.maxExtraDays, Math.max(0, Math.round(Number(input.extraDays) || 0)));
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

  // Came from her personal inquiry link → same customer, and the inquiry moves on to this request.
  const lead = input.leadToken ? await getLeadByToken(String(input.leadToken)) : null;
  const existing = lead?.customer ?? (await findCustomerByPhone(phone));
  const customerId = existing?.id ?? (await saveCustomer(null, { name, phone, email: "", notes: "נוספה מבקשה באתר" }));
  // Same pricing rule as the admin (set price only when every piece of the outfit is there).
  const [all, prices] = await Promise.all([listItems(), setPrices()]);
  const sizes = setSizes(all);
  const p = priceRental(
    items.map((i) => ({ item_id: i.id, list_price: i.rental_price, set: i.set_id, setSize: i.set_id ? sizes[i.set_id] ?? 1 : 1, setPrice: i.set_id ? prices[i.set_id] ?? 0 : 0 })),
    { extraDays: extra },
  );
  const created = await createRental({
    customer_id: customerId,
    event_date: event,
    pickup_date: pickup,
    return_date: ret,
    status: "request",
    total: p.total,
    notes: existing && existing.name !== name ? `שם בבקשה: ${name}` : "",
    source: "site",
    lines: p.lines.map((l) => ({ item_id: l.item_id, price: l.price, list_price: l.list_price })),
    extra_days: p.extraDays,
    extra_day_fee: p.extraDayFee,
    set_discount: p.setDiscount,
  });
  if (!created) return { ok: false as const, error: "אחד הפריטים כבר משוריין בתאריכים האלה. נסי תאריך אחר." };
  const rentalId = created.id;
  await logEvent(rentalId, "create", `בקשה מהאתר: ${formatPrice(p.total)}`);
  if (lead && (lead.status === "new" || lead.status === "fitting")) {
    await recordCustomerAction(lead.id, `שלחה בקשת השכרה לאירוע ב${formatDate(event)}`, { status: "won", rental_id: rentalId });
  }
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
  const again = await getLead(ref);
  if (again) return { ok: true as const, token: await ensureLeadToken(again.id) }; // double tap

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
  const recent = open && Date.now() - Date.parse(open.created_at) < 30 * 60_000 ? open : null;
  if (!recent) {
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
  return { ok: true as const, token: await ensureLeadToken(recent?.id ?? ref) };
}

/** Public: the "monthly letter" sign-up in the footer — signing up is the consent. */
export async function subscribeNewsletter(emailRaw: string, website?: string) {
  if (website) return { ok: true as const };
  const email = normEmail(String(emailRaw ?? "")).slice(0, 120);
  if (!isEmail(email)) return { ok: false as const, error: "כתובת האימייל לא תקינה" };
  await addSubscriber({ email, source: "מכתב חודשי באתר" });
  return { ok: true as const };
}

/* ───────────── Personal inquiry page (/i/<token>) ───────────── */
async function openLeadByToken(token: string) {
  const l = await getLeadByToken(String(token ?? ""));
  return l && (l.status === "new" || l.status === "fitting") ? l : null;
}

/** Free fitting times for her page (her own current booking stays selectable). */
export async function fittingSlots(token: string) {
  const l = await openLeadByToken(token);
  if (!l) return [];
  const now = nowIL();
  const booked = (await bookedFittings(now.slice(0, 10), slotRangeEnd(now))).filter((b) => b !== l.fitting_at);
  return freeSlots(parseRules(await getSettings()), now, booked);
}

export async function bookFittingByToken(token: string, at: string) {
  const l = await openLeadByToken(token);
  if (!l) return { ok: false as const, error: "הקישור כבר לא פעיל. כתבי לקרן בוואטסאפ." };
  const ok = (await fittingSlots(token)).some((d) => d.times.some((t) => `${d.date}T${t}` === at));
  if (!ok) return { ok: false as const, error: "המועד הזה כבר נתפס. בחרי מועד אחר." };
  const change = l.status === "fitting" && l.fitting_at && l.fitting_at !== at;
  await recordCustomerAction(l.id, `${change ? "שינתה" : "קבעה"} מדידה ל${formatFitting(at)}`, { fitting_at: at, status: "fitting" });
  revalidatePath("/admin", "layout");
  return { ok: true as const };
}

export async function updateInquiryByToken(token: string, input: { eventDate?: string; wanted?: string }) {
  const l = await openLeadByToken(token);
  if (!l) return { ok: false as const, error: "הקישור כבר לא פעיל." };
  const event = String(input.eventDate ?? "");
  if (event && !/^\d{4}-\d{2}-\d{2}$/.test(event)) return { ok: false as const, error: "תאריך לא תקין" };
  const wanted = String(input.wanted ?? "").trim().slice(0, 1000);
  await recordCustomerAction(l.id, "עדכנה פרטים", { event_date: event || l.event_date, wanted: wanted || l.wanted });
  revalidatePath("/admin", "layout");
  return { ok: true as const };
}

/* ───────────── Rental contract (/c/<token>) ───────────── */

/**
 * The customer signs her contract: only the latest one, only once, only while it still matches
 * the rental (Keren may have changed something since she sent the link).
 */
export async function signContractAction(token: string, name: string, agreed: boolean) {
  const c = await getContractByToken(String(token ?? ""));
  if (!c) return { ok: false as const, error: "הקישור לא נמצא." };
  if (c.signed_at) return { ok: false as const, error: "החוזה כבר נחתם. תודה!" };
  if (c.superseded_at) return { ok: false as const, error: "החוזה הזה הוחלף בגרסה חדשה. בקשי מקרן את הקישור העדכני." };
  const typed = String(name ?? "").trim().slice(0, 120);
  if (!agreed) return { ok: false as const, error: "יש לסמן שקראת ואת מסכימה לתנאים" };
  let snap: { customer?: { name?: string }; fp?: string } = {};
  try { snap = JSON.parse(c.snapshot); } catch { /* empty */ }
  if (!namesMatch(typed, snap.customer?.name ?? "")) return { ok: false as const, error: "השם המלא לא תואם לשם בחוזה. כתבי שם פרטי ושם משפחה." };
  const r = await getRental(c.rental_id);
  if (!r || r.status === "cancelled") return { ok: false as const, error: "ההשכרה הזאת כבר לא פעילה. כתבי לקרן בוואטסאפ." };
  if (snap.fp !== rentalFingerprint(r, r.lines)) return { ok: false as const, error: "פרטי ההשכרה השתנו מאז שהחוזה נשלח. בקשי מקרן קישור מעודכן." };
  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const ok = await signContract(c.token, typed, ip, h.get("user-agent") ?? "");
  if (!ok) return { ok: false as const, error: "החוזה כבר נחתם או הוחלף." };
  await logEvent(c.rental_id, "contract", `החוזה נחתם בטלפון ע״י ${typed}`);
  revalidatePath("/admin", "layout");
  return { ok: true as const };
}
