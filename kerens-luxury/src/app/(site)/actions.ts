"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getItem, findCustomerByPhone, saveCustomer, createRental, conflicts, normPhone, listItems, setPrices, insertLead, setCustomerEmailIfEmpty, addSubscriber, isEmail, normEmail,
  getLeadByToken, ensureLeadToken, recordCustomerAction, bookedFittings, getSettings, getRental, rentalFingerprint,
  getRentalByRef, openRequestsForPhone, leadsForCustomer, getLeadByRef, refAlias, patchLead, listFittingBlocks, bookFittingIfFree, markLeadOpened } from "@/server/repo";
import { isRef } from "@/lib/inquiry";
import { freeSlots, parseRules, slotRangeEnd, shiftAt } from "@/lib/slots";
import { formatFitting, nowIL, minutesUntil, changeCutoffHours } from "@/lib/fitting";
import { formatDate, priceRental, todayIL, pickupDate, returnDate } from "@/lib/rental";
import { setSizes } from "@/lib/sets";
import { rental } from "@/config/brand";
import { categories } from "@/data/catalog";
import { formatPrice } from "@/lib/format";
import { alertKeren } from "@/server/alerts";
import { logEvent, getContractByToken, signContract } from "@/server/rentals";
import { namesMatch, snapshotFingerprint } from "@/lib/contract";

/** Same first name (the customer may type "דנה" where Keren saved "דנה כהן"). */
const sameFirstName = (a: string, b: string) => {
  const f = (s: string) => s.trim().toLowerCase().split(/\s+/)[0]?.replace(/[^\p{L}]/gu, "") ?? "";
  return !!f(a) && f(a) === f(b);
};
/** Inquiries from "השכירי דרכנו": someone offering a piece, never mixed with her own rental inquiry. */
const LEND_SOURCE = "השכירי דרכנו";
const MAX_OPEN_OFFERS = 3;
/** Her open inquiry: the newest open one of this customer under the same first name (typed on the site, or on file). */
async function openLeadNamed(customerId: string, name: string) {
  const open = (await leadsForCustomer(customerId)).filter((l) => (l.status === "new" || l.status === "fitting") && l.source !== LEND_SOURCE);
  return open.find((l) => sameFirstName(name, l.contact_name || l.customer?.name || "")) ?? null;
}
/** Site requests one phone may have waiting at once (stops a prank from holding the calendar). */
const MAX_OPEN_REQUESTS = 2;

/**
 * Public: a customer sends a rental request from the website. Live pieces are
 * saved as a "request" in Keren's admin app (sample pieces are skipped).
 * `ref` is made in her browser: a second tap returns the same request, and the
 * WhatsApp message carries it ("מס׳ בקשה") so Keren can open it from the paste box.
 */
export async function submitSiteRequest(input: { productIds: string[]; eventDate: string; extraDays: number; name: string; phone: string; leadToken?: string; ref?: string; website?: string }) {
  if (input.website) return { ok: true as const, saved: false }; // honeypot
  const ref = isRef(String(input.ref ?? "")) ? String(input.ref) : "";
  if (ref) {
    const same = await getRentalByRef(ref);
    if (same) return { ok: true as const, saved: true, number: same.number }; // second tap
  }
  const phone = normPhone(String(input.phone ?? ""));
  const name = String(input.name ?? "").trim().slice(0, 120);
  const event = String(input.eventDate ?? "");
  const extra = Math.min(rental.maxExtraDays, Math.max(0, Math.round(Number(input.extraDays) || 0)));
  if (!/^0\d{8,9}$/.test(phone)) return { ok: false as const, error: "נא להזין מספר טלפון תקין" };
  if (!name) return { ok: false as const, error: "נא להזין שם" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(event) || event < todayIL()) return { ok: false as const, error: "תאריך לא תקין" };

  const ids = (input.productIds ?? []).slice(0, 10)
    .filter((p) => /^KR-[A-Z0-9]+$/.test(p))
    .map((p) => p.slice(3).toLowerCase());
  const items = (await Promise.all(ids.map(getItem))).filter((i) => i && i.status === "published") as NonNullable<Awaited<ReturnType<typeof getItem>>>[];
  if (!items.length) return { ok: true as const, saved: false };
  if ((await openRequestsForPhone(phone)) >= MAX_OPEN_REQUESTS)
    return { ok: false as const, error: "כבר יש בקשות פתוחות מהמספר הזה. קרן תחזור אלייך בוואטסאפ." };

  const pickup = pickupDate(event, extra);
  const ret = returnDate(event);
  // Held — maybe by her own first tap a moment ago (two taps at once): that is not an error.
  const heldByMe = async () => { const same = ref ? await getRentalByRef(ref) : null; return same ? { ok: true as const, saved: true, number: same.number } : null; };
  const c = await conflicts(items.map((i) => i.id), pickup, ret);
  if (c.length) return (await heldByMe()) ?? { ok: false as const, error: "אחד הפריטים כבר משוריין בתאריכים האלה. נסי תאריך אחר." };

  // Came from her personal inquiry link → same customer, and the inquiry moves on to this request.
  const tokenLead = input.leadToken ? await getLeadByToken(String(input.leadToken)) : null;
  const existing = tokenLead?.customer ?? (await findCustomerByPhone(phone));
  const customerId = existing?.id ?? (await saveCustomer(null, { name, phone, email: "", notes: "נוספה מבקשה באתר" }));
  // Browsing on her own (no link) with an inquiry open: join it — only when the name matches too.
  const lead = tokenLead ?? (existing ? await openLeadNamed(existing.id, name) : null);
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
    ref,
  });
  if (!created) return (await heldByMe()) ?? { ok: false as const, error: "אחד הפריטים כבר משוריין בתאריכים האלה. נסי תאריך אחר." };
  if (created.existed) return { ok: true as const, saved: true, number: created.number }; // two taps at the same moment
  const rentalId = created.id;
  await logEvent(rentalId, "create", `בקשה מהאתר: ${formatPrice(p.total)}${ref ? ` · מס׳ בקשה ${ref}` : ""}`);
  if (lead && (lead.status === "new" || lead.status === "fitting")) {
    const now = nowIL();
    // A fitting still ahead stays booked (Keren decides whether she still needs it).
    const keepFitting = lead.status === "fitting" && lead.fitting_at > now;
    await recordCustomerAction(
      lead.id,
      `שלחה בקשת השכרה #${created.number} לאירוע ב${formatDate(event)}${keepFitting ? ` · יש לה גם מדידה ב${formatFitting(lead.fitting_at)} — לבטל?` : ""}`,
      keepFitting ? { rental_id: rentalId } : { status: "won", rental_id: rentalId },
    );
  }
  revalidatePath("/", "layout");
  await alertKeren("request");
  return { ok: true as const, saved: true, number: created.number };
}

/**
 * Public: "book a fitting" form. Saves the customer and an inquiry in Keren's
 * admin app; the browser opens WhatsApp with the same details at the same time.
 * The email joins the mailing list only when she ticked the consent box.
 *
 * Privacy: anyone can type any phone. Her page shows only the name typed here (contact_name),
 * and an open inquiry of that phone is joined only when the first name matches — otherwise a
 * separate inquiry is opened for Keren to check.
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
  if (event && (!/^\d{4}-\d{2}-\d{2}$/.test(event) || event < todayIL())) return { ok: false as const, error: "תאריך לא תקין" };
  const again = await getLeadByRef(ref);
  if (again) return { ok: true as const, token: await ensureLeadToken(again.id) }; // double tap

  const existing = await findCustomerByPhone(phone);
  const customerId = existing?.id ?? (await saveCustomer(null, { name, phone, email, notes: "נוספה מטופס מדידה באתר" }));
  const sameName = !!existing && sameFirstName(name, existing.name);
  if (existing && email && sameName) await setCustomerEmailIfEmpty(existing.id, email);

  const code = String(input.item ?? "");
  const item = /^KR-[A-Z0-9]+$/.test(code) ? await getItem(code.slice(3).toLowerCase()) : null;
  const itemOk = item && item.status === "published" ? item : null;
  const wanted = String(input.wanted ?? "").trim().slice(0, 1000);
  const times = String(input.times ?? "").trim().slice(0, 300);

  // Writing again (a week later, or adding a detail)? Keep one inquiry — when it is the same person.
  const open = existing ? await openLeadNamed(existing.id, name) : null;
  if (open) {
    const add = [
      refAlias(ref),
      "פנתה שוב מהאתר",
      event && event !== open.event_date && `אירוע: ${formatDate(event)}`,
      wanted && wanted !== open.wanted && `מחפשת: ${wanted}`,
      itemOk && `פריט: ${itemOk.title}`,
      times && `זמנים נוחים: ${times}`,
    ].filter(Boolean).join(" · ");
    await recordCustomerAction(open.id, "פנתה שוב מהאתר", {
      event_date: open.event_date || event,
      wanted: open.wanted || wanted,
      notes: [open.notes, add].filter(Boolean).join("\n").slice(0, 4000),
      contact_name: open.contact_name || name,
    });
    if (itemOk && !open.items.includes(itemOk.id)) await patchLead(open.id, { items: [...open.items, itemOk.id].slice(0, 12) });
  } else {
    const notes = [
      times && `זמנים נוחים למדידה: ${times}`,
      existing && !sameName && `אותו טלפון, שם אחר: ${name} (בכרטיס: ${existing.name}) — כדאי לבדוק`,
      existing && sameName && existing.name !== name && `שם בטופס: ${name}`,
    ].filter(Boolean).join("\n");
    await insertLead(ref, {
      customer_id: customerId,
      status: "new",
      source: "האתר",
      event_date: event,
      wanted,
      fitting_at: "",
      items: itemOk ? [itemOk.id] : [],
      notes,
    }, name);
  }
  if (email && input.consent) await addSubscriber({ email, name, phone, customer_id: sameName || !existing ? customerId : "", source: "טופס מדידה" });
  revalidatePath("/admin", "layout");
  await alertKeren("inquiry");
  return { ok: true as const, token: await ensureLeadToken(open?.id ?? ref) };
}

/**
 * Public: "השכירי דרכנו". Saves the offer as an inquiry in Keren's admin app. Photos go by WhatsApp,
 * so the site never stores pictures from an open form.
 */
export async function submitLendOffer(input: { ref: string; name: string; phone: string; category: string; designer: string; size?: string; notes?: string; website?: string }) {
  if (input.website) return { ok: true as const }; // honeypot
  const ref = String(input.ref ?? "");
  const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const name = text(input.name, 120);
  const phone = normPhone(String(input.phone ?? ""));
  const designer = text(input.designer, 100);
  const cat = categories.find((c) => c.id === input.category);
  if (!isRef(ref)) return { ok: false as const, error: "משהו השתבש. נסי לרענן את הדף." };
  if (!name) return { ok: false as const, error: "נא להזין שם" };
  if (!/^0\d{8,9}$/.test(phone)) return { ok: false as const, error: "נא להזין מספר טלפון תקין" };
  if (!cat || !designer) return { ok: false as const, error: "נא למלא את סוג הפריט ובית האופנה" };
  if (await getLeadByRef(ref)) return { ok: true as const }; // double tap

  const existing = await findCustomerByPhone(phone);
  if (existing) {
    const offers = (await leadsForCustomer(existing.id)).filter((l) => l.source === LEND_SOURCE && l.status === "new");
    if (offers.length >= MAX_OPEN_OFFERS) return { ok: false as const, error: "כבר קיבלנו ממך כמה פריטים. קרן תחזור אלייך, ואפשר להוסיף עוד בוואטסאפ." };
  }
  const customerId = existing?.id ?? (await saveCustomer(null, { name, phone, email: "", notes: "נוספה מ״השכירי דרכנו״ באתר" }));
  const size = text(input.size, 40);
  await insertLead(ref, {
    customer_id: customerId,
    status: "new",
    source: LEND_SOURCE,
    event_date: "",
    wanted: `מציעה להשכרה: ${cat.he} · ${designer}${size ? ` · מידה ${size}` : ""}`,
    fitting_at: "",
    items: [],
    notes: String(input.notes ?? "").trim().slice(0, 2000),
  }, name);
  revalidatePath("/admin", "layout");
  await alertKeren("lend");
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

/* ───────────── Personal inquiry page (/i/<token>) ───────────── */
async function openLeadByToken(token: string) {
  const l = await getLeadByToken(String(token ?? ""));
  return l && (l.status === "new" || l.status === "fitting") ? l : null;
}

/** Can she still move / cancel her own fitting? Not after it started, nor within the cut-off before it. */
export async function selfChangeState(fittingAt: string) {
  const now = nowIL();
  const hours = changeCutoffHours((await getSettings()).fitting_change_hours);
  if (!fittingAt) return { past: false, locked: false, hours };
  const left = minutesUntil(fittingAt, now);
  return { past: left <= 0, locked: left > 0 && left < hours * 60, hours };
}

/** Free fitting times for her page (her own current booking stays selectable). */
export async function fittingSlots(token: string) {
  const l = await openLeadByToken(token);
  if (!l) return [];
  const now = nowIL();
  const end = slotRangeEnd(now);
  const [booked, blocks, settings] = await Promise.all([bookedFittings(now.slice(0, 10), end), listFittingBlocks(now.slice(0, 10), end), getSettings()]);
  const others = booked.filter((b) => !(l.status === "fitting" && b === l.fitting_at));
  return freeSlots(parseRules(settings), now, others, 21, blocks);
}

export async function bookFittingByToken(token: string, at: string) {
  const l = await openLeadByToken(token);
  if (!l) return { ok: false as const, error: "הקישור כבר לא פעיל. כתבי לקרן בוואטסאפ." };
  const had = l.status === "fitting" && !!l.fitting_at;
  if (had) {
    const st = await selfChangeState(l.fitting_at);
    if (st.past) return { ok: false as const, error: "המדידה כבר התקיימה. רוצה לקבוע עוד אחת? כתבי לקרן." };
    if (st.locked) return { ok: false as const, error: `פחות מ-${st.hours} שעות לפני המדידה. כדי לשנות, כתבי לקרן בוואטסאפ.` };
  }
  const ok = (await fittingSlots(token)).some((d) => d.times.some((t) => `${d.date}T${t}` === at));
  if (!ok) return { ok: false as const, error: "המועד הזה כבר נתפס. בחרי מועד אחר." };
  if (had && l.fitting_at === at) return { ok: true as const };
  const { slot } = parseRules(await getSettings());
  const booked = await bookFittingIfFree(l.id, at, shiftAt(at, -slot), shiftAt(at, slot), `${had ? "שינתה" : "קבעה"} מדידה ל${formatFitting(at)}`);
  if (!booked) return { ok: false as const, error: "המועד הזה נתפס הרגע. בחרי מועד אחר." };
  revalidatePath("/admin", "layout");
  await alertKeren("booked");
  return { ok: true as const };
}

/** She can't come: cancels her own fitting (the slot frees up for others at once). */
export async function cancelFittingByToken(token: string) {
  const l = await openLeadByToken(token);
  if (!l || l.status !== "fitting" || !l.fitting_at) return { ok: false as const, error: "אין מדידה לבטל." };
  const st = await selfChangeState(l.fitting_at);
  if (st.past) return { ok: false as const, error: "המדידה כבר התקיימה." };
  if (st.locked) return { ok: false as const, error: `פחות מ-${st.hours} שעות לפני המדידה. כדי לבטל, כתבי לקרן בוואטסאפ.` };
  await recordCustomerAction(l.id, `ביטלה את המדידה של ${formatFitting(l.fitting_at)}`, { fitting_at: "", status: "new", reminded_at: "" });
  revalidatePath("/admin", "layout");
  await alertKeren("cancelled");
  return { ok: true as const };
}

/** First visit to her link — tells Keren the link was opened (run from the browser, so link previews don't count). */
export async function markOpenedByToken(token: string) {
  const l = await getLeadByToken(String(token ?? ""));
  if (l && !l.opened_at) { await markLeadOpened(l.id); revalidatePath("/admin", "layout"); }
}

/** Her details. Both fields are sent as they are on her page: an empty field clears it. */
export async function updateInquiryByToken(token: string, input: { eventDate?: string; wanted?: string }) {
  const l = await openLeadByToken(token);
  if (!l) return { ok: false as const, error: "הקישור כבר לא פעיל." };
  const event = String(input.eventDate ?? "");
  if (event && !/^\d{4}-\d{2}-\d{2}$/.test(event)) return { ok: false as const, error: "תאריך לא תקין" };
  if (event && event < todayIL()) return { ok: false as const, error: "תאריך האירוע כבר עבר. בדקי את התאריך." };
  const wanted = String(input.wanted ?? "").trim().slice(0, 1000);
  const changes = [
    event !== l.event_date && (event ? `אירוע ${formatDate(event)}` : "מחקה את תאריך האירוע"),
    wanted !== l.wanted && (wanted ? `מחפשת: ${wanted.slice(0, 80)}` : "מחקה את מה שמחפשת"),
  ].filter(Boolean);
  if (!changes.length) return { ok: true as const };
  await recordCustomerAction(l.id, `עדכנה: ${changes.join(" · ")}`, { event_date: event, wanted });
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
  if (snapshotFingerprint(c.snapshot) !== rentalFingerprint(r, r.lines)) return { ok: false as const, error: "פרטי ההשכרה השתנו מאז שהחוזה נשלח. בקשי מקרן קישור מעודכן." };
  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const ok = await signContract(c.token, typed, ip, h.get("user-agent") ?? "");
  if (!ok) return { ok: false as const, error: "החוזה כבר נחתם או הוחלף." };
  await logEvent(c.rental_id, "contract", `החוזה נחתם בטלפון ע״י ${typed}`);
  revalidatePath("/admin", "layout");
  return { ok: true as const };
}
