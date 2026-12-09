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

/** Pickup is the evening before the event, minus any extra days bought. */
export const pickupDate = (event: string, extraDays: number) => addDays(event, -1 - extraDays);
export const returnDate = (event: string) => addDays(event, 1);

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
  setSize: (p.setIds?.length ?? 0) + 1,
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

export function whatsappMessage(items: Product[], event: string, extraDays: number, name: string) {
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
  ];
  return lines.filter((l, i) => l !== "" || i === items.length + 1).join("\n");
}

export const whatsappLink = (text: string) =>
  brand.whatsappIntl ? `https://wa.me/${brand.whatsappIntl}?text=${encodeURIComponent(text)}` : null;
