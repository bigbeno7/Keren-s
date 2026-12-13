import { applySetPrices, setSavings, type SetLine } from "./sets";
import type { Product } from "@/data/types";
import { brand, rental } from "@/config/brand";
import { formatPrice } from "./format";

/** Dates are kept as local "YYYY-MM-DD" strings (the value of <input type="date">). */
export const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const fromISO = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (s: string, n: number) => {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

export const todayISO = () => toISO(new Date());

const heDate = new Intl.DateTimeFormat("he-IL", { weekday: "long", day: "numeric", month: "long" });
export const formatDate = (s: string) => heDate.format(fromISO(s));

/** The studio is closed on Shabbat: no pickup or return on a Saturday. */
export const isShabbat = (s: string) => fromISO(s).getDay() === 6;
export const shabbatHe = "בשבת הסטודיו סגור";
/** Moves a date off Shabbat: pickups to Friday, returns to Sunday. */
const offShabbat = (s: string, dir: -1 | 1) => (isShabbat(s) ? addDays(s, dir) : s);
/** Steps n studio days (Saturdays skipped) back (dir −1) or forward (dir 1) from s. */
const stepDays = (s: string, n: number, dir: -1 | 1) => {
  let d = s;
  for (let i = 0; i < n; i++) d = offShabbat(addDays(d, dir), dir);
  return d;
};

/** Pickup is the evening before the event (Friday if that is Shabbat), minus any extra days bought. */
export const basePickup = (event: string) => offShabbat(addDays(event, -1), -1);
export const pickupDate = (event: string, extraDays: number) => stepDays(basePickup(event), extraDays, -1);
/** Return is the day after the event (Sunday if that is Shabbat). */
export const returnDate = (event: string) => offShabbat(addDays(event, 1), 1);
/** Return n extra studio days after the default return. */
export const returnDatePlus = (event: string, extraDays: number) => stepDays(returnDate(event), extraDays, 1);

/**
 * PROTOTYPE availability: deterministic fake bookings so the calendar behaves
 * believably in the demo. Replaced by real bookings once there is a backend.
 */
export function isBooked(p: Product, event: string, extraDays = 0) {
  if (p.live) {
    // Real reservations: the customer would hold the piece from pickup to return.
    const from = pickupDate(event, extraDays);
    const to = returnDate(event);
    return (p.held ?? []).some(([a, b]) => a <= to && b >= from);
  }
  const day = Math.floor(fromISO(event).getTime() / 86_400_000);
  const n = Number(p.id.replace(/\D/g, ""));
  return (day * 7 + n * 13) % 9 === 0;
}

export const extrasCost = (extraDays: number) => extraDays * rental.extraDayFee;

/** Product → set line (pieces of a set share the key made of all their ids). */
export const productSetLine = (p: Product): SetLine => ({
  id: p.id,
  price: p.rentalPrice,
  set: p.setIds?.length ? [p.id, ...p.setIds].sort().join("|") : "",
  setSize: p.setSize ?? (p.setIds?.length ?? 0) + 1,
  setPrice: p.setPrice ?? 0,
});

export function requestTotals(items: Product[], extraDays: number) {
  const lines = applySetPrices(items.map(productSetLine));
  const full = items.reduce((s, p) => s + p.rentalPrice, 0);
  const discount = setSavings(lines);
  const rent = full - discount;
  const extras = items.length * extrasCost(extraDays);
  const total = rent + extras;
  return { full, discount, rent, extras, total, hold: total };
}

export function whatsappMessage(items: Product[], event: string, extraDays: number, name: string, ref = "") {
  const t = requestTotals(items, extraDays);
  const lines = [
    "היי קרן, אשמח לשריין:",
    ...items.map((p) => `• ${p.nameHe} (${p.id}${p.size ? `, מידה ${p.size}` : ""}) — ${formatPrice(p.rentalPrice)}`),
    "",
    `תאריך האירוע: ${formatDate(event)}`,
    `איסוף: ${formatDate(pickupDate(event, extraDays))}${extraDays === 1 ? " (יום נוסף)" : extraDays ? ` (${extraDays} ימים נוספים)` : " (ערב לפני)"}`,
    `החזרה: ${formatDate(returnDate(event))}, ${rental.returnWindowHe}`,
    t.discount ? `מחיר חליפה מלאה: הנחה של ${formatPrice(t.discount)}` : "",
    `סה״כ להשכרה: ${formatPrice(t.total)}`,
    name ? `שם: ${name}` : "",
    "קראתי ואני מסכימה לתקנון ההשכרה.",
    ref ? `מס׳ בקשה: ${ref}` : "",
  ];
  return lines.filter((l, i) => l !== "" || i === items.length + 1).join("\n");
}

export const whatsappLink = (text: string) =>
  brand.whatsappIntl ? `https://wa.me/${brand.whatsappIntl}?text=${encodeURIComponent(text)}` : null;

/* ───────────── Pricing a rental (admin form, server, site request — one rule) ───────────── */

/** Today in Israel as "YYYY-MM-DD", whatever the server's time zone. */
export const todayIL = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(d);

/** Whole days from a to b ("YYYY-MM-DD"), negative when b is before a. */
export const daysBetween = (a: string, b: string) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);

/**
 * Extra days in a booking: picking up earlier than the evening before (the terms' "extra day"),
 * and returning later than the day after. NOTE: pricing a later return like an extra day is a
 * DRAFT rule (the terms only define early pickup) — pending Keren + legal.
 */
export function extraDaysOf(event: string, pickup: string, ret: string) {
  // Studio days between the dates: a Shabbat in between is never charged.
  const count = (from: string, to: string) => { let n = 0; for (let d = from; d < to; d = addDays(d, 1)) if (!isShabbat(d)) n++; return n; };
  const early = count(pickup, basePickup(event));
  const late = count(addDays(returnDate(event), 1), addDays(ret, 1));
  return { early, late, total: early + late };
}

export interface PricedLine { item_id: string; list_price: number; price: number }

export interface RentalPrice {
  lines: PricedLine[];
  /** Sum of the pieces' own prices */
  full: number;
  /** Full-outfit (set) discount, ≥ 0 */
  setDiscount: number;
  /** full − setDiscount */
  rent: number;
  extraDays: number;
  extraDayFee: number;
  /** extraDays × fee × pieces */
  extras: number;
  /** Keren's manual change: negative = discount, positive = extra charge */
  adjustment: number;
  /** What the rental costs */
  total: number;
  /** Store credit used for this rental */
  creditUsed: number;
  /** total − creditUsed: what she pays in money */
  toPay: number;
  /** Security hold taken at pickup (per the draft terms: the rental sum, unless Keren sets another) */
  deposit: number;
}

/**
 * Prices a rental from its pieces. `lines` carry each piece's own price and its set; the set
 * price is spread over the pieces when the whole set is there (see applySetPrices).
 */
export function priceRental(
  lines: { item_id: string; list_price: number; set: string; setSize: number; setPrice: number }[],
  opts: { extraDays: number; extraDayFee?: number; adjustment?: number; creditAvailable?: number; useCredit?: boolean; deposit?: number | null },
): RentalPrice {
  const priced = applySetPrices(lines.map((l) => ({ id: l.item_id, price: Math.max(0, Math.round(l.list_price)), set: l.set, setSize: l.setSize, setPrice: l.setPrice })));
  const full = priced.reduce((s, l) => s + l.price, 0);
  const setDiscount = setSavings(priced);
  const rent = full - setDiscount;
  const extraDays = Math.max(0, Math.round(opts.extraDays));
  const extraDayFee = Math.max(0, Math.round(opts.extraDayFee ?? rental.extraDayFee));
  const extras = extraDays * extraDayFee * lines.length;
  const adjustment = Math.round(opts.adjustment ?? 0);
  const total = Math.max(0, rent + extras + adjustment);
  const creditUsed = opts.useCredit ? Math.max(0, Math.min(total, Math.round(opts.creditAvailable ?? 0))) : 0;
  const deposit = opts.deposit == null || opts.deposit < 0 ? total : Math.round(opts.deposit);
  return {
    lines: priced.map((l) => ({ item_id: l.id, list_price: l.price, price: l.final })),
    full, setDiscount, rent, extraDays, extraDayFee, extras, adjustment, total, creditUsed, toPay: total - creditUsed, deposit,
  };
}

/* ───────────── Cancellation (terms → suggested outcome) ───────────── */

export type CancelOutcome = "refund" | "credit" | "none";
export interface CancelTier { outcome: CancelOutcome; he: string; why: string }

/**
 * Which cancellation rule of the (DRAFT) terms applies. Keren can always override it.
 *  - already picked up, or the event is today/tomorrow → no refund (terms: "ביום האירוע או יום לפניו…")
 *  - within freeCancelHours of booking → full refund
 *  - at least creditMinDays before the event → store credit for creditValidityMonths
 *  - otherwise → no refund
 * Where the rules overlap (booked yesterday for tomorrow) the stricter "day before" line wins:
 * flagged for Keren, since the draft terms do not say.
 */
export function cancellationTier(createdAt: string, eventDate: string, now: Date, pickedUp = false): CancelTier {
  const daysToEvent = daysBetween(todayIL(now), eventDate);
  if (pickedUp) return { outcome: "none", he: "ללא החזר", why: "הפריט כבר יצא מהסטודיו" };
  if (daysToEvent <= 1) return { outcome: "none", he: "ללא החזר", why: daysToEvent <= 0 ? "ביטול ביום האירוע" : "ביטול יום לפני האירוע" };
  const hours = (now.getTime() - Date.parse(createdAt)) / 3_600_000;
  if (hours <= rental.freeCancelHours) return { outcome: "refund", he: "החזר מלא", why: `בתוך ${rental.freeCancelHours} שעות מהשריון` };
  if (daysToEvent >= rental.creditMinDays) return { outcome: "credit", he: "זיכוי", why: `${daysToEvent} ימים לפני האירוע (לפחות ${rental.creditMinDays})` };
  return { outcome: "none", he: "ללא החזר", why: `פחות מ-${rental.creditMinDays} ימים לפני האירוע` };
}

/** Credit expiry: creditValidityMonths after the given day. */
export function creditExpiry(from: string) {
  const d = fromISO(from);
  d.setMonth(d.getMonth() + rental.creditValidityMonths);
  return toISO(d);
}

/* ───────────── Money on a rental ───────────── */

/**
 * Suggested advance (מקדמה) from the setting: "500" = a fixed sum, "30%" = part of the total,
 * "" = none (the draft terms ask for the full sum up front). Never more than what is due.
 */
export function advanceFor(setting: string, due: number) {
  const s = (setting ?? "").trim();
  if (!s || due <= 0) return 0;
  const pct = /^(\d{1,3})\s*%$/.exec(s);
  const v = pct ? Math.round((due * Math.min(100, Number(pct[1]))) / 100) : Math.round(Number(s.replace(/[^\d]/g, "")) || 0);
  return Math.max(0, Math.min(due, v));
}

/** What the customer still owes: rent + extra charges − store credit − money paid (negative = Keren owes her). */
export const balanceOf = (r: { total: number; credit_used: number; paid: number }, charges = 0) =>
  r.total + charges - r.credit_used - r.paid;

export const chargeKindHe: Record<string, string> = {
  zipper: "רוכסן",
  stain: "כתם",
  damage: "נזק",
  missing: "חסר חלק",
  cleaning: "ניקוי מיוחד",
  late: "איחור בהחזרה",
  other: "חיוב נוסף",
};

/**
 * The closing message once the items are back: what she paid, any extra charges (with Keren's
 * note), and what happened to the security hold.
 */
export function finalStatementText(r: {
  first: string; brandName: string; total: number; paid: number; creditUsed: number;
  charges: { kind: string; amount: number; note: string }[];
  hold: number; holdHeld: boolean; holdReleased: boolean; captured: number; instagram?: string;
}) {
  const chargesSum = r.charges.reduce((s, c) => s + c.amount, 0);
  const balance = r.total + chargesSum - r.creditUsed - r.paid;
  return [
    `היי ${r.first}, הפריטים חזרו אלינו — תודה! 🤍`,
    "",
    `השכרה: ${formatPrice(r.total)}`,
    r.creditUsed ? `שולם מזיכוי: ${formatPrice(r.creditUsed)}` : null,
    ...r.charges.map((c) => `${chargeKindHe[c.kind] ?? "חיוב"}: ${formatPrice(c.amount)}${c.note ? ` (${c.note})` : ""}`),
    `שולם: ${formatPrice(r.paid)}`,
    balance > 0 ? `נשאר לתשלום: ${formatPrice(balance)}` : balance < 0 ? `יוחזר לך: ${formatPrice(-balance)}` : "הכול סגור ✓",
    r.holdHeld
      ? r.holdReleased
        ? r.captured > 0
          ? `ממסגרת הביטחון נגבו ${formatPrice(r.captured)}, והיתרה שוחררה.`
          : `מסגרת הביטחון (${formatPrice(r.hold)}) שוחררה.`
        : "מסגרת הביטחון תשוחרר בקרוב."
      : null,
    "",
    "היה לנו כיף להלביש אותך. נשמח לראות תמונות מהאירוע" + (r.instagram ? ` ולתייג אותנו ${r.instagram}` : "") + ".",
    r.brandName,
  ].filter((l) => l !== null).join("\n");
}

export const paymentMethodHe: Record<string, string> = { bit: "ביט", paybox: "פייבוקס", cash: "מזומן", card: "אשראי", transfer: "העברה", credit: "זיכוי" };
export const paymentKindHe: Record<string, string> = {
  advance: "מקדמה", payment: "תשלום", refund: "החזר", damage: "תשלום על חיובים", deposit_hold: "מסגרת ביטחון נלקחה", deposit_release: "מסגרת שוחררה",
};

const heDateY = new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", year: "numeric" });
/** "10 בדצמבר 2027" — for dates a year away (credit expiry). */
export const formatDateY = (s: string) => heDateY.format(fromISO(s));
