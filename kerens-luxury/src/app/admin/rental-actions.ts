"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, now, newId, all, first } from "@/server/db";
import {
  getRental, getItem, listItems, setPrices, conflicts, createRental, updateRental, getLead, setLeadStatus, openLeadForCustomer, getCustomer,
  leadForRental, patchLead, appendLeadNote, setCustomerContractVia, isEmail,
  depositOf, rentalFingerprint, type RentalFull, type Item, type Clash,
} from "@/server/repo";
import {
  eventStmt, logEvent, paymentStmt, syncPaidStmt, removePaymentStmt, getPayment, chargeStmt, createContract,
  addPhoto, availableCreditFor, redeemCreditStmts, blockStmt, endBlock, getBlock, setBlockEnd, nextBookings, replaceLinesStmts, listCharges,
  activeCredits, OPEN_END, type PaymentKind, type PaymentMethod,
} from "@/server/rentals";
import { rental as terms } from "@/config/brand";
import { priceRental, extraDaysOf, addDays, isShabbat, shabbatHe, todayIL, creditExpiry, formatDate, formatDateY, chargeKindHe, paymentMethodHe as methodHe, type RentalPrice } from "@/lib/rental";
import { setSizes } from "@/lib/sets";
import { conditionOutHe, conditionInHe } from "@/lib/contract";
import { contractSnapshotFor } from "@/server/contract";
import { TERMS_VERSION } from "@/lib/terms";
import { formatPrice } from "@/lib/format";
import { nowIL } from "@/lib/fitting";
import { readPaperContract, type PaperRead } from "@/server/paper-contract";
import { StudioError } from "@/server/studio";

export type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const money = (n: unknown) => Math.round(Number(n) || 0);
const text = (s: unknown, max = 300) => String(s ?? "").trim().slice(0, max);
const done = () => revalidatePath("/", "layout");

const METHODS = ["bit", "paybox", "cash", "card", "transfer"] as const;
const asMethod = (m: unknown): PaymentMethod => ((METHODS as readonly string[]).includes(String(m)) ? (String(m) as PaymentMethod) : "");

/** Hebrew line for a clash: another rental, or a block (cleaner, repair…). */
const blockHe: Record<string, string> = { cleaning: "בניקוי", repair: "בתיקון", damaged: "פגום", other: "חסום" };
function clashHe(c: Clash) {
  return c.number ? `חלק מהפריטים כבר משוריינים בתאריכים האלה (השכרה #${c.number})` : `פריט ${blockHe[c.reason] ?? "חסום"} בתאריכים האלה`;
}

/* ───────────── Pricing (one rule, recomputed on the server) ───────────── */

export interface RentalDetailsInput {
  event_date: string;
  pickup_date: string;
  return_date: string;
  item_ids: string[];
  /** − discount / + extra charge, with a reason */
  adjustment: number;
  adjustment_note: string;
  /** null = the hold follows the total (draft terms) */
  deposit: number | null;
  use_credit: boolean;
  notes: string;
}

/** keep: agreed list prices of pieces already in the rental (a later catalog change does not re-price them). */
async function priceFor(items: Item[], v: RentalDetailsInput, creditAvailable: number, keep: Record<string, number> = {}): Promise<RentalPrice> {
  const [all, prices] = await Promise.all([listItems(), setPrices()]);
  const sizes = setSizes(all);
  const x = extraDaysOf(v.event_date, v.pickup_date, v.return_date);
  return priceRental(
    items.map((i) => ({ item_id: i.id, list_price: keep[i.id] || i.rental_price, set: i.set_id, setSize: i.set_id ? sizes[i.set_id] ?? 1 : 1, setPrice: i.set_id ? prices[i.set_id] ?? 0 : 0 })),
    { extraDays: x.total, adjustment: v.adjustment, creditAvailable, useCredit: v.use_credit, deposit: v.deposit },
  );
}

/** Checks the dates and the reason rules; returns the items. */
async function validate(v: RentalDetailsInput): Promise<{ ok: true; items: Item[] } | { ok: false; error: string }> {
  if (![v.event_date, v.pickup_date, v.return_date].every(isDate)) return { ok: false, error: "תאריכים לא תקינים" };
  if (v.pickup_date > v.event_date) return { ok: false, error: "האיסוף צריך להיות לפני האירוע או ביום האירוע" };
  if (v.event_date > v.return_date) return { ok: false, error: "ההחזרה צריכה להיות ביום האירוע או אחריו" };
  if (isShabbat(v.pickup_date) || isShabbat(v.return_date)) return { ok: false, error: `${shabbatHe} — אי אפשר איסוף או החזרה בשבת` };
  const ids = [...new Set(v.item_ids)].slice(0, 12);
  if (!ids.length) return { ok: false, error: "בחרי לפחות פריט אחד" };
  const items = (await Promise.all(ids.map(getItem))).filter((i): i is Item => !!i && i.status !== "archived");
  if (items.length !== ids.length) return { ok: false, error: "אחד הפריטים כבר לא קיים" };
  const x = extraDaysOf(v.event_date, v.pickup_date, v.return_date);
  if ((x.early > terms.maxExtraDays || x.late > terms.maxExtraDays) && !v.adjustment_note.trim())
    return { ok: false, error: `יותר מ-${terms.maxExtraDays} ימים נוספים — כתבי סיבה בשדה "סיבה"` };
  if (v.adjustment !== 0 && !v.adjustment_note.trim()) return { ok: false, error: "כתבי סיבה להנחה / לתוספת" };
  return { ok: true, items };
}

const clean = (v: RentalDetailsInput): RentalDetailsInput => ({
  event_date: text(v.event_date, 10), pickup_date: text(v.pickup_date, 10), return_date: text(v.return_date, 10),
  item_ids: (Array.isArray(v.item_ids) ? v.item_ids : []).map(String).filter((s) => /^[a-z0-9]{4,20}$/.test(s)),
  adjustment: money(v.adjustment), adjustment_note: text(v.adjustment_note, 200),
  deposit: v.deposit == null || v.deposit === ("" as unknown) ? null : Math.max(0, money(v.deposit)),
  use_credit: !!v.use_credit, notes: text(v.notes, 2000),
});

/** Live price preview for the form (same rule as saving). */
export async function previewPriceAction(customerId: string, rentalId: string, raw: RentalDetailsInput): Promise<{ price: RentalPrice; creditAvailable: number } | null> {
  await requireAdmin();
  const v = clean(raw);
  if (![v.event_date, v.pickup_date, v.return_date].every(isDate) || !v.item_ids.length) return null;
  const items = (await Promise.all(v.item_ids.map(getItem))).filter((i): i is Item => !!i);
  const creditAvailable = customerId ? await availableCreditFor(customerId, rentalId, todayIL()) : 0;
  const r = rentalId ? await getRental(rentalId) : null;
  const keep = Object.fromEntries((r?.lines ?? []).map((l) => [l.item_id, l.list_price]));
  return { price: await priceFor(items, v, creditAvailable, keep), creditAvailable };
}

/* ───────────── Create / edit ───────────── */

/** A photographed paper contract → the details to prefill a new rental (nothing is saved). */
export async function readPaperContractAction(path: string): Promise<Result<PaperRead>> {
  await requireAdmin();
  if (!/^\/media\/p\/[a-z0-9]+$/.test(path)) return { ok: false, error: "התמונה לא עלתה. נסי שוב." };
  try {
    return { ok: true, data: await readPaperContract(path) };
  } catch (e) {
    if (e instanceof StudioError) return { ok: false, error: e.message };
    console.error("paper contract", e);
    return { ok: false, error: "קריאת החוזה לא הצליחה. נסי שוב, או מלאי ידנית." };
  }
}

export async function createRentalAction(input: RentalDetailsInput & { customer_id: string; lead_id?: string; paper_photo?: string }): Promise<Result<string>> {
  await requireAdmin();
  const v = clean(input);
  const customer = input.customer_id ? await getCustomer(String(input.customer_id)) : null;
  if (!customer) return { ok: false, error: "בחרי לקוחה" };
  const ok = await validate(v);
  if (!ok.ok) return ok;
  const c = await conflicts(ok.items.map((i) => i.id), v.pickup_date, v.return_date);
  if (c.length) return { ok: false, error: clashHe(c[0]) };
  const today = todayIL();
  const p = await priceFor(ok.items, v, await availableCreditFor(customer.id, "", today));
  const created = await createRental({
    customer_id: customer.id, event_date: v.event_date, pickup_date: v.pickup_date, return_date: v.return_date,
    status: "confirmed", total: p.total, notes: v.notes,
    lines: p.lines.map((l) => ({ item_id: l.item_id, price: l.price, list_price: l.list_price })),
    extra_days: p.extraDays, extra_day_fee: p.extraDayFee, set_discount: p.setDiscount,
    adjustment: p.adjustment, adjustment_note: v.adjustment_note,
    deposit_amount: v.deposit == null || v.deposit === p.total ? -1 : v.deposit,
    credit_used: p.creditUsed,
  });
  if (!created) return { ok: false, error: "בינתיים מישהי אחרת שריינה אחד הפריטים בתאריכים האלה. רענני ונסי שוב." };
  const d = await db();
  await d.batch([
    await eventStmt(created.id, "create", `נוצרה השכרה: ${formatPrice(p.total)}${p.setDiscount ? ` (כולל הנחת חליפה ${formatPrice(p.setDiscount)})` : ""}${p.adjustment ? ` · ${p.adjustment < 0 ? "הנחה" : "תוספת"} ${formatPrice(Math.abs(p.adjustment))}: ${v.adjustment_note}` : ""}`),
    ...(p.creditUsed ? [...(await redeemCreditStmts(customer.id, created.id, p.creditUsed, today)), await eventStmt(created.id, "credit", `שימוש בזיכוי ${formatPrice(p.creditUsed)}`)] : []),
    await syncPaidStmt(created.id),
  ]);
  // Made from a photographed paper contract: keep the photo and mark the paper contract as signed.
  const paper = String(input.paper_photo ?? "");
  if (/^\/media\/p\/[a-z0-9]+$/.test(paper)) {
    await addPhoto(created.id, "", "contract", paper);
    await updateRental(created.id, { contract_signed_at: new Date().toISOString() });
    await logEvent(created.id, "contract", "נוצרה מחוזה נייר חתום (צילום מצורף)");
  }
  // Close the inquiry she came from — the one given, or her open one.
  const lead = input.lead_id ? await getLead(String(input.lead_id)) : await openLeadForCustomer(customer.id);
  if (lead && lead.customer_id === customer.id && (lead.status === "new" || lead.status === "fitting")) await setLeadStatus(lead.id, "won", created.id);
  done();
  return { ok: true, data: created.id };
}

export async function updateRentalDetailsAction(id: string, input: RentalDetailsInput): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r) return { ok: false, error: "ההשכרה לא נמצאה" };
  if (r.status === "returned" || r.status === "cancelled") return { ok: false, error: "אי אפשר לערוך השכרה שהסתיימה" };
  const v = clean(input);
  const ok = await validate(v);
  if (!ok.ok) return ok;
  const ids = ok.items.map((i) => i.id);
  if (r.status === "picked_up") {
    const same = ids.length === r.lines.length && r.lines.every((l) => ids.includes(l.item_id));
    if (!same) return { ok: false, error: "הפריטים כבר אצל הלקוחה — אפשר לשנות רק תאריכים ומחיר" };
  }
  const c = await conflicts(ids, v.pickup_date, v.return_date, id);
  if (c.length) return { ok: false, error: clashHe(c[0]) };
  const today = todayIL();
  const keep = Object.fromEntries(r.lines.map((l) => [l.item_id, l.list_price]));
  const p = await priceFor(ok.items, v, r.customer ? await availableCreditFor(r.customer_id, id, today) : 0, keep);
  // Once the hold was taken at pickup it is a fixed sum: it does not follow a new total and is not edited here.
  const deposit = r.deposit_held ? depositOf(r) : v.deposit == null || v.deposit === p.total ? -1 : v.deposit;
  const before = rentalFingerprint(r, r.lines);
  const d = await db();
  const changes: string[] = [];
  if (r.event_date !== v.event_date || r.pickup_date !== v.pickup_date || r.return_date !== v.return_date)
    changes.push(`תאריכים: איסוף ${formatDate(v.pickup_date)}, החזרה ${formatDate(v.return_date)}`);
  const added = ids.filter((x) => !r.lines.some((l) => l.item_id === x));
  const removed = r.lines.filter((l) => !ids.includes(l.item_id));
  if (added.length) changes.push(`נוספו: ${ok.items.filter((i) => added.includes(i.id)).map((i) => i.title).join(", ")}`);
  if (removed.length) changes.push(`הוסרו: ${removed.map((l) => l.item?.title ?? l.item_id).join(", ")}`);
  if (r.total !== p.total) changes.push(`מחיר ${formatPrice(r.total)}→${formatPrice(p.total)}${v.adjustment_note ? `: ${v.adjustment_note}` : ""}`);
  if (depositOf(r) !== (deposit < 0 ? p.total : deposit)) changes.push(`מסגרת ביטחון ${formatPrice(deposit < 0 ? p.total : deposit)}`);
  if (r.credit_used !== p.creditUsed) changes.push(`זיכוי ${formatPrice(p.creditUsed)}`);
  await d.batch([
    d.prepare(
      `UPDATE rentals SET event_date=?, pickup_date=?, return_date=?, total=?, extra_days=?, extra_day_fee=?, set_discount=?, adjustment=?, adjustment_note=?,
         deposit_amount=?, credit_used=?, notes=?, updated_at=? WHERE id=?`,
    ).bind(v.event_date, v.pickup_date, v.return_date, p.total, p.extraDays, p.extraDayFee, p.setDiscount, p.adjustment, v.adjustment_note,
      deposit, p.creditUsed, v.notes, now(), id),
    ...(await replaceLinesStmts(id, p.lines)),
    ...(r.customer_id ? await redeemCreditStmts(r.customer_id, id, p.creditUsed, today) : []),
    await eventStmt(id, "edit", changes.length ? `עריכה — ${changes.join(" · ")}` : "עריכה (פרטים / הערות)"),
    await syncPaidStmt(id),
  ]);
  // A paper contract no longer matches once the terms of the rental changed.
  const after = await getRental(id);
  if (after && r.contract_signed_at && rentalFingerprint(after, after.lines) !== before) {
    await updateRental(id, { contract_signed_at: "" });
    await logEvent(id, "contract", "חוזה הנייר כבר לא תואם לשינויים — דורש חתימה מחדש");
  }
  done();
  return { ok: true };
}

/* ───────────── Status steps ───────────── */

/** Small status moves: confirm a site request, put it back, undo a handover. */
export async function setRentalStatusAction(id: string, to: "confirmed" | "request"): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r) return { ok: false, error: "ההשכרה לא נמצאה" };
  const d = await db();
  if (r.status === "request" && to === "confirmed") {
    const c = await conflicts(r.lines.map((l) => l.item_id), r.pickup_date, r.return_date, r.id);
    if (c.length) return { ok: false, error: `אי אפשר — ${clashHe(c[0])}` };
    await d.batch([d.prepare("UPDATE rentals SET status='confirmed', updated_at=? WHERE id=?").bind(now(), id), await eventStmt(id, "status", "הבקשה אושרה ושוריינה")]);
  } else if (r.status === "confirmed" && to === "request" && r.source === "site") {
    await d.batch([d.prepare("UPDATE rentals SET status='request', updated_at=? WHERE id=?").bind(now(), id), await eventStmt(id, "status", "האישור בוטל — חזרה לבקשה")]);
  } else if (r.status === "picked_up" && to === "confirmed") {
    // Undo a handover tapped by mistake: the hold recorded with it goes too.
    await d.batch([
      d.prepare("UPDATE rentals SET status='confirmed', picked_up_at='', deposit_held=0, hold_method='', deposit_amount=CASE WHEN deposit_amount=total THEN -1 ELSE deposit_amount END, updated_at=? WHERE id=?").bind(now(), id),
      d.prepare("UPDATE rental_payments SET removed_at=? WHERE rental_id=? AND origin='handover' AND removed_at=''").bind(now(), id),
      await eventStmt(id, "status", "בוטלה המסירה — הפריטים עוד לא נאספו"),
    ]);
  } else return { ok: false, error: "השינוי הזה לא אפשרי כאן" };
  done();
  return { ok: true };
}

export async function saveRentalNotesAction(id: string, notes: string): Promise<Result> {
  await requireAdmin();
  await updateRental(id, { notes: text(notes, 2000) });
  done();
  return { ok: true };
}

/** A WhatsApp message was opened for the customer — remembered in the history. */
export async function logMessageAction(id: string, what: string, markRequested = false): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r) return { ok: false, error: "ההשכרה לא נמצאה" };
  if (markRequested && r.payment_status === "unpaid") await updateRental(id, { payment_status: "requested" });
  await logEvent(id, "message", `נשלחה הודעה: ${text(what, 80)}`);
  done();
  return { ok: true };
}

/* ───────────── Handover (pickup) ───────────── */

export async function handoverAction(id: string, input: {
  lines: { item_id: string; condition_out: string; notes_out: string }[];
  hold: { held: boolean; amount: number; method: string };
  paper_contract: boolean;
}): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r) return { ok: false, error: "ההשכרה לא נמצאה" };
  if (r.status !== "confirmed") return { ok: false, error: "אפשר למסור רק השכרה משוריינת" };
  const d = await db();
  const t = now();
  const hold = Math.max(0, money(input.hold.amount));
  const method = asMethod(input.hold.method);
  // The hold actually taken is stored as a fixed sum (never "follows the total"): a later extension
  // or discount changes the rental total, not what is sitting on her card.
  const stmts = [
    ...r.lines.map((l) => {
      const x = input.lines.find((y) => y.item_id === l.item_id);
      const cond = x && conditionOutHe[x.condition_out] ? x.condition_out : "";
      return d.prepare("UPDATE rental_items SET condition_out=?, notes_out=? WHERE rental_id=? AND item_id=?").bind(cond, text(x?.notes_out, 300), id, l.item_id);
    }),
    d.prepare(
      `UPDATE rentals SET status='picked_up', picked_up_at=?, deposit_held=?, deposit_amount=?, hold_method=?, contract_signed_at=CASE WHEN ? THEN ? ELSE contract_signed_at END, updated_at=? WHERE id=?`,
    ).bind(t, input.hold.held ? 1 : 0, input.hold.held ? hold : r.deposit_amount, input.hold.held ? method : "", input.paper_contract ? 1 : 0, t, t, id),
  ];
  if (input.hold.held) stmts.push(await paymentStmt(id, { amount: hold, kind: "deposit_hold", method, note: "מסגרת ביטחון במסירה", origin: "handover" }, t));
  const conds = r.lines.map((l) => {
    const x = input.lines.find((y) => y.item_id === l.item_id);
    return `${l.item?.title ?? ""}: ${conditionOutHe[x?.condition_out ?? ""] ?? "—"}${x?.notes_out ? ` (${text(x.notes_out, 80)})` : ""}`;
  });
  stmts.push(await eventStmt(id, "handover", `נמסר ללקוחה. ${conds.join(" · ")}${input.hold.held ? ` · מסגרת ${formatPrice(hold)}${method ? ` ב${methodHe[method]}` : ""}` : " · בלי מסגרת ביטחון"}${input.paper_contract ? " · חוזה נייר נחתם" : ""}`, t));
  await d.batch(stmts);
  done();
  return { ok: true };
}

export async function addRentalPhotoAction(id: string, itemId: string, stage: "pickup" | "return", path: string): Promise<Result> {
  await requireAdmin();
  if (!/^\/media\/p\/[a-z0-9]+$/.test(path)) return { ok: false, error: "התמונה לא נשמרה. נסי שוב." };
  const r = await getRental(id);
  if (!r || !r.lines.some((l) => l.item_id === itemId)) return { ok: false, error: "הפריט לא בהשכרה הזאת" };
  await addPhoto(id, itemId, stage === "return" ? "return" : "pickup", path);
  await logEvent(id, "photo", `צילום מצב ב${stage === "return" ? "החזרה" : "מסירה"}: ${r.lines.find((l) => l.item_id === itemId)?.item?.title ?? ""}`);
  done();
  return { ok: true };
}

/* ───────────── Return ───────────── */

const BLOCK_FOR: Record<string, string> = { cleaning: "cleaning", stain: "cleaning", damage: "repair", missing: "repair", zipper: "repair" };

export async function returnAction(id: string, input: {
  lines: { item_id: string; condition_in: string; notes_in: string }[];
  charges: { item_id: string; kind: string; amount: number; note: string }[];
}): Promise<Result<{ warning: string }>> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r) return { ok: false, error: "ההשכרה לא נמצאה" };
  if (r.status !== "picked_up") return { ok: false, error: "אפשר לקבל החזרה רק כשהפריטים אצל הלקוחה" };
  const charges = (input.charges ?? []).map((c) => ({ item_id: text(c.item_id, 20), kind: chargeKindHe[c.kind] ? c.kind : "other", amount: Math.max(0, money(c.amount)), note: text(c.note, 200) }));
  if (charges.some((c) => c.amount <= 0)) return { ok: false, error: "לכל חיוב צריך סכום (או להסיר אותו)" };
  const d = await db();
  const t = now();
  const today = todayIL();
  const stmts = [];
  const blocked: string[] = [];
  for (const l of r.lines) {
    const x = input.lines.find((y) => y.item_id === l.item_id);
    const cond = x && conditionInHe[x.condition_in] ? x.condition_in : "ok";
    stmts.push(d.prepare("UPDATE rental_items SET condition_in=?, notes_in=? WHERE rental_id=? AND item_id=?").bind(cond, text(x?.notes_in, 300), id, l.item_id));
    if (cond !== "ok") {
      stmts.push(await blockStmt({ item_id: l.item_id, from_date: today, to_date: OPEN_END, reason: BLOCK_FOR[cond] ?? "other", note: `${conditionInHe[cond]} · השכרה #${r.number}${x?.notes_in ? ` · ${text(x.notes_in, 100)}` : ""}`, rental_id: id }, t));
      blocked.push(l.item_id);
    }
  }
  for (const c of charges) stmts.push(await chargeStmt(id, { ...c, origin: "return" }, t));
  stmts.push(d.prepare("UPDATE rentals SET status='returned', returned_at=?, updated_at=? WHERE id=?").bind(t, t, id));
  const conds = r.lines.map((l) => `${l.item?.title ?? ""}: ${conditionInHe[input.lines.find((y) => y.item_id === l.item_id)?.condition_in ?? "ok"] ?? "תקין"}`);
  stmts.push(await eventStmt(id, "return", `הוחזר. ${conds.join(" · ")}${charges.length ? ` · חיובים: ${charges.map((c) => `${chargeKindHe[c.kind]} ${formatPrice(c.amount)}`).join(", ")}` : ""}`, t));
  stmts.push(await syncPaidStmt(id));
  await d.batch(stmts);
  // A piece that went to the cleaner / repair while someone else already booked it.
  const waiting = await nextBookings(blocked, today, id);
  const warning = waiting.length
    ? `שימי לב: ${waiting.map((w) => `השכרה #${w.number} אוספת את ${r.lines.find((l) => l.item_id === w.item_id)?.item?.title ?? "הפריט"} ב${formatDate(w.pickup_date)}`).join(" · ")}. כשהפריט חוזר מהניקוי/תיקון, סמני זאת בדף הפריט.`
    : "";
  done();
  return { ok: true, data: { warning } };
}

export async function undoReturnAction(id: string): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r || r.status !== "returned") return { ok: false, error: "ההשכרה לא במצב הוחזר" };
  if (r.hold_released_at) return { ok: false, error: "קודם מבטלים את סגירת המסגרת" };
  const d = await db();
  const t = now();
  await d.batch([
    d.prepare("UPDATE rentals SET status='picked_up', returned_at='', updated_at=? WHERE id=?").bind(t, id),
    d.prepare("UPDATE rental_items SET condition_in='', notes_in='' WHERE rental_id=?").bind(id),
    d.prepare("UPDATE rental_charges SET removed_at=? WHERE rental_id=? AND origin='return' AND removed_at=''").bind(t, id),
    d.prepare("UPDATE item_blocks SET removed_at=? WHERE rental_id=? AND removed_at=''").bind(t, id),
    await eventStmt(id, "return", "בוטלה קבלת ההחזרה (חיובים וחסימות שנרשמו בה הוסרו)", t),
    await syncPaidStmt(id),
  ]);
  done();
  return { ok: true };
}

/* ───────────── Charges ───────────── */

export async function addChargeAction(id: string, c: { kind: string; amount: number; note: string; item_id?: string }): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r) return { ok: false, error: "ההשכרה לא נמצאה" };
  const amount = Math.max(0, money(c.amount));
  if (!amount) return { ok: false, error: "כתבי סכום" };
  const kind = chargeKindHe[c.kind] ? c.kind : "other";
  const d = await db();
  await d.batch([
    await chargeStmt(id, { kind, amount, note: text(c.note, 200), item_id: text(c.item_id, 20) }),
    await eventStmt(id, "charge", `חיוב נוסף: ${chargeKindHe[kind]} ${formatPrice(amount)}${c.note ? ` (${text(c.note, 100)})` : ""}`),
    await syncPaidStmt(id),
  ]);
  done();
  return { ok: true };
}

export async function removeChargeAction(id: string, chargeId: string): Promise<Result> {
  await requireAdmin();
  const list = await listCharges(id);
  const c = list.find((x) => x.id === chargeId);
  if (!c) return { ok: false, error: "החיוב לא נמצא" };
  const d = await db();
  await d.batch([
    d.prepare("UPDATE rental_charges SET removed_at=? WHERE id=?").bind(now(), chargeId),
    await eventStmt(id, "charge", `הוסר חיוב: ${chargeKindHe[c.kind] ?? ""} ${formatPrice(c.amount)}`),
    await syncPaidStmt(id),
  ]);
  done();
  return { ok: true };
}

/* ───────────── Payments ───────────── */

const kindHe: Record<string, string> = { advance: "מקדמה", payment: "תשלום", refund: "החזר", damage: "תשלום על חיובים" };

export async function addPaymentAction(id: string, p: { amount: number; kind: string; method: string; note?: string }): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r) return { ok: false, error: "ההשכרה לא נמצאה" };
  const kind = (["advance", "payment", "refund", "damage"].includes(p.kind) ? p.kind : "payment") as PaymentKind;
  const abs = Math.abs(money(p.amount));
  if (!abs) return { ok: false, error: "כתבי סכום" };
  const method = asMethod(p.method);
  if (!method) return { ok: false, error: "בחרי איך שולם" };
  if (kind === "refund" && abs > r.paid) return { ok: false, error: `אפשר להחזיר עד ${formatPrice(r.paid)} (מה ששולם)` };
  const amount = kind === "refund" ? -abs : abs;
  const d = await db();
  await d.batch([
    await paymentStmt(id, { amount, kind, method, note: text(p.note, 200) }),
    await eventStmt(id, "payment", `${kind === "refund" ? "נרשם החזר" : `נרשם ${kindHe[kind]}`} ${formatPrice(abs)} ב${methodHe[method]}${p.note ? ` (${text(p.note, 80)})` : ""}`),
    await syncPaidStmt(id),
  ]);
  done();
  return { ok: true };
}

export async function removePaymentAction(id: string, paymentId: string): Promise<Result> {
  await requireAdmin();
  const p = await getPayment(paymentId);
  if (!p || p.rental_id !== id || p.removed_at) return { ok: false, error: "התשלום לא נמצא" };
  if (p.kind === "deposit_hold" || p.kind === "deposit_release") return { ok: false, error: "את המסגרת משנים מכרטיס המסגרת" };
  const d = await db();
  await d.batch([
    await removePaymentStmt(paymentId, id),
    await eventStmt(id, "payment", `בוטל רישום: ${kindHe[p.kind] ?? "תשלום"} ${formatPrice(Math.abs(p.amount))}${p.method ? ` ב${methodHe[p.method] ?? p.method}` : ""}`),
    await syncPaidStmt(id),
  ]);
  done();
  return { ok: true };
}

/* ───────────── Security hold ───────────── */

/** Records what Keren did at her terminal / in bit — there is no real processing here. */
export async function settleHoldAction(id: string, capturedRaw: number): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r) return { ok: false, error: "ההשכרה לא נמצאה" };
  if (!r.deposit_held || r.hold_released_at) return { ok: false, error: "אין מסגרת פתוחה" };
  const hold = depositOf(r);
  const captured = Math.max(0, Math.min(hold, money(capturedRaw)));
  const method = (r.hold_method || "card") as PaymentMethod;
  const d = await db();
  const t = now();
  await d.batch([
    ...(captured ? [await paymentStmt(id, { amount: captured, kind: "damage", method, note: "נגבה ממסגרת הביטחון", origin: "settle" }, t)] : []),
    await paymentStmt(id, { amount: hold - captured, kind: "deposit_release", method, note: "שחרור מסגרת", origin: "settle" }, t),
    d.prepare("UPDATE rentals SET hold_released_at=?, hold_captured=?, updated_at=? WHERE id=?").bind(t, captured, t, id),
    await eventStmt(id, "hold", captured ? `נגבו ${formatPrice(captured)} מהמסגרת, היתרה (${formatPrice(hold - captured)}) שוחררה` : `המסגרת (${formatPrice(hold)}) שוחררה במלואה`, t),
    await syncPaidStmt(id),
  ]);
  done();
  return { ok: true };
}

export async function undoSettleAction(id: string): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r || !r.hold_released_at) return { ok: false, error: "המסגרת לא נסגרה" };
  const d = await db();
  const t = now();
  await d.batch([
    d.prepare("UPDATE rental_payments SET removed_at=? WHERE rental_id=? AND origin='settle' AND removed_at=''").bind(t, id),
    d.prepare("UPDATE rentals SET hold_released_at='', hold_captured=0, updated_at=? WHERE id=?").bind(t, id),
    await eventStmt(id, "hold", "בוטלה סגירת המסגרת", t),
    await syncPaidStmt(id),
  ]);
  done();
  return { ok: true };
}

/* ───────────── Cancellation ───────────── */

export async function cancelRentalAction(id: string, input: {
  by: "customer" | "keren"; reason: string; outcome: "refund" | "credit" | "none"; amount: number; method?: string;
}): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r) return { ok: false, error: "ההשכרה לא נמצאה" };
  if (r.status === "picked_up") return { ok: false, error: "הפריטים אצל הלקוחה — קודם מקבלים אותם בחזרה" };
  if (r.status === "returned" || r.status === "cancelled") return { ok: false, error: "ההשכרה כבר הסתיימה" };
  const by = input.by === "keren" ? "keren" : "customer";
  const outcome = (["refund", "credit", "none"] as const).includes(input.outcome) ? input.outcome : "none";
  const amount = outcome === "none" ? 0 : Math.max(0, Math.min(r.paid, money(input.amount)));
  const method = asMethod(input.method);
  if (outcome === "refund" && amount > 0 && !method) return { ok: false, error: "בחרי איך הוחזר הכסף" };
  const reason = text(input.reason, 200);
  const d = await db();
  const t = now();
  const today = todayIL();
  const stmts = [
    d.prepare(
      `UPDATE rentals SET status='cancelled', prev_status=?, cancelled_at=?, cancelled_by=?, cancel_reason=?, cancel_outcome=?, refund_amount=?, updated_at=? WHERE id=?`,
    ).bind(r.status, t, by, reason, outcome, amount, t, id),
  ];
  // Credit she used on this rental comes back to her, unless nothing is returned.
  if (outcome !== "none") stmts.push(d.prepare("UPDATE credit_uses SET voided_at=? WHERE rental_id=? AND voided_at=''").bind(t, id));
  if (outcome === "refund" && amount > 0) stmts.push(await paymentStmt(id, { amount: -amount, kind: "refund", method, note: "החזר בביטול", origin: "cancel" }, t));
  if (outcome === "credit" && amount > 0) {
    stmts.push(d.prepare("INSERT INTO customer_credits (id, customer_id, amount, source_rental_id, expires_at, note, created_at) VALUES (?,?,?,?,?,?,?)")
      .bind(newId(12), r.customer_id, amount, id, creditExpiry(today), `ביטול השכרה #${r.number}`, t));
  }
  const outHe = outcome === "refund" ? `החזר ${formatPrice(amount)}${method ? ` ב${methodHe[method]}` : ""}` : outcome === "credit" ? `זיכוי ${formatPrice(amount)} עד ${formatDateY(creditExpiry(today))}` : "ללא החזר";
  stmts.push(await eventStmt(id, "cancel", `${r.status === "request" ? "הבקשה נדחתה" : "בוטל"} ע״י ${by === "keren" ? "קרן" : "הלקוחה"}${reason ? ` (${reason})` : ""} · ${outHe}`, t));
  stmts.push(await syncPaidStmt(id));
  await d.batch(stmts);
  await reopenLeadOf(r.id, r.number);
  done();
  return { ok: true };
}

/**
 * The rental an inquiry turned into was cancelled / declined: the inquiry opens again (she may
 * still want another piece or a fitting) instead of staying closed as "won". rental_id is kept,
 * so restoring the rental can close it again.
 */
async function reopenLeadOf(rentalId: string, number: number) {
  const l = await leadForRental(rentalId);
  if (!l || l.status === "lost") return;
  const fitting = !!l.fitting_at && l.fitting_at > nowIL();
  await patchLead(l.id, { status: fitting ? "fitting" : "new", fitting_at: fitting ? l.fitting_at : "", follow_up_at: todayIL() });
  await appendLeadNote(l.id, `ההשכרה #${number} בוטלה — הפנייה נפתחה מחדש`);
}

export async function restoreRentalAction(id: string): Promise<Result> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r || r.status !== "cancelled") return { ok: false, error: "ההשכרה לא מבוטלת" };
  const back = (["request", "confirmed"].includes(r.prev_status ?? "") ? r.prev_status : "confirmed") as "request" | "confirmed";
  const c = await conflicts(r.lines.map((l) => l.item_id), r.pickup_date, r.return_date, r.id);
  if (c.length) return { ok: false, error: `אי אפשר — ${clashHe(c[0])}` };
  // The credit given for this cancellation must not have been used meanwhile.
  const used = await first<{ number: number }>(
    `SELECT r.number FROM credit_uses u JOIN customer_credits c ON c.id = u.credit_id JOIN rentals r ON r.id = u.rental_id
     WHERE c.source_rental_id = ? AND c.voided_at = '' AND u.voided_at = '' LIMIT 1`, id,
  );
  if (used) return { ok: false, error: `הזיכוי מהביטול כבר נוצל בהשכרה #${used.number} — אי אפשר לשחזר` };
  // Credit this rental had used comes back to it — only if it is still free.
  const uses = r.cancelled_at ? await all<{ credit_id: string; amount: number }>("SELECT credit_id, amount FROM credit_uses WHERE rental_id = ? AND voided_at = ?", id, r.cancelled_at) : [];
  for (const u of uses) {
    const left = await first<{ l: number }>(
      "SELECT c.amount - COALESCE((SELECT SUM(amount) FROM credit_uses WHERE credit_id = c.id AND voided_at = ''), 0) AS l FROM customer_credits c WHERE c.id = ?", u.credit_id,
    );
    if (!left || left.l < u.amount) return { ok: false, error: "הזיכוי שהשתמשה בו כבר נוצל במקום אחר — אי אפשר לשחזר. אפשר לפתוח השכרה חדשה." };
  }
  const d = await db();
  const t = now();
  await d.batch([
    d.prepare(
      `UPDATE rentals SET status=?, cancelled_at='', cancelled_by='', cancel_reason='', cancel_outcome='', refund_amount=0, updated_at=? WHERE id=?`,
    ).bind(back, t, id),
    d.prepare("UPDATE customer_credits SET voided_at=? WHERE source_rental_id=? AND voided_at=''").bind(t, id),
    d.prepare("UPDATE rental_payments SET removed_at=? WHERE rental_id=? AND origin='cancel' AND removed_at=''").bind(t, id),
    ...(r.cancelled_at ? [d.prepare("UPDATE credit_uses SET voided_at='' WHERE rental_id=? AND voided_at=?").bind(id, r.cancelled_at)] : []),
    await eventStmt(id, "restore", "ההשכרה שוחזרה (ההחזר/הזיכוי מהביטול בוטלו)", t),
    await syncPaidStmt(id),
  ]);
  // Its inquiry (reopened by the cancellation) is closed again as won.
  const l = await leadForRental(id);
  if (l && (l.status === "new" || l.status === "fitting")) {
    await patchLead(l.id, { status: "won", follow_up_at: "" });
    await appendLeadNote(l.id, `ההשכרה #${r.number} שוחזרה`);
  }
  done();
  return { ok: true };
}

/* ───────────── Contract ───────────── */

const VIA_HE: Record<string, string> = { whatsapp: "בוואטסאפ", sms: "ב-SMS", email: "באימייל" };

/** Issues a contract (or, with resend, only records another send) and remembers how she wants to get it. */
export async function createContractAction(id: string, via = "whatsapp", email = "", resend = false): Promise<Result<string>> {
  await requireAdmin();
  const r = await getRental(id);
  if (!r || !r.customer) return { ok: false, error: "ההשכרה לא נמצאה" };
  if (r.status === "cancelled") return { ok: false, error: "ההשכרה בוטלה" };
  if (!VIA_HE[via]) via = "whatsapp";
  const mail = text(email, 120).trim();
  if (via === "email") {
    if (!mail || !isEmail(mail)) return { ok: false, error: "חסרה כתובת אימייל תקינה" };
  } else if (!r.customer.phone) return { ok: false, error: "ללקוחה אין מספר טלפון" };
  await setCustomerContractVia(r.customer.id, via, via === "email" ? mail : "");
  if (resend) {
    if (!r.contract.token) return { ok: false, error: "עוד לא הופק חוזה" };
    await logEvent(id, "message", `החוזה נשלח שוב ${VIA_HE[via]}`);
    done();
    return { ok: true, data: r.contract.token };
  }
  const token = await createContract(id, TERMS_VERSION, contractSnapshotFor(r, await listCharges(id)));
  await logEvent(id, "contract", `הופק חוזה לחתימה ונשלח ${VIA_HE[via]}`);
  done();
  return { ok: true, data: token };
}

/* ───────────── Item blocks ───────────── */

export async function addBlockAction(itemId: string, b: { from: string; to: string; reason: string; note: string }): Promise<Result> {
  await requireAdmin();
  if (!(await getItem(itemId))) return { ok: false, error: "הפריט לא נמצא" };
  if (!isDate(b.from) || (b.to && !isDate(b.to))) return { ok: false, error: "תאריכים לא תקינים" };
  if (b.to && b.to < b.from) return { ok: false, error: "תאריך הסיום לפני תאריך ההתחלה" };
  const reason = blockHe[b.reason] ? b.reason : "other";
  await (await blockStmt({ item_id: itemId, from_date: b.from, to_date: b.to || OPEN_END, reason, note: text(b.note, 200) })).run();
  done();
  return { ok: true };
}

export async function endBlockAction(blockId: string): Promise<Result> {
  await requireAdmin();
  await endBlock(text(blockId, 40));
  done();
  return { ok: true };
}

/** The piece is back in stock from `backDate` (the block ends the day before). A date today or earlier ends it now. */
export async function setBlockBackAction(blockId: string, backDate: string): Promise<Result> {
  await requireAdmin();
  if (!isDate(backDate)) return { ok: false, error: "תאריך לא תקין" };
  const b = await getBlock(text(blockId, 40));
  if (!b || b.removed_at) return { ok: false, error: "החסימה כבר לא קיימת" };
  const last = addDays(backDate, -1);
  if (backDate <= todayIL() || last < b.from_date) await endBlock(b.id);
  else await setBlockEnd(b.id, last);
  done();
  return { ok: true };
}

/** Store credit she can use on this rental (her own earlier use on it counts as free). */
export async function creditInfoAction(customerId: string, rentalId = ""): Promise<{ available: number; expires: string }> {
  await requireAdmin();
  if (!customerId) return { available: 0, expires: "" };
  const today = todayIL();
  const [available, list] = await Promise.all([availableCreditFor(customerId, rentalId, today), activeCredits(customerId, today)]);
  return { available, expires: list[0]?.expires_at ?? "" };
}
