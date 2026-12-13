import { brand, rental as terms } from "@/config/brand";
import { formatDate, formatDateY, paymentMethodHe, paymentKindHe } from "@/lib/rental";
import { formatPrice } from "@/lib/format";

/** WhatsApp texts Keren sends about a rental. Wording about the hold follows the terms. */
export interface TextRental {
  first: string;
  items: string;
  event_date: string;
  pickup_date: string;
  return_date: string;
  total: number;
  hold: number;
}

const sign = brand.name;

export function payText(r: TextRental, o: { amount: number; advance: boolean; paidSoFar: number; link: string; note: string }) {
  return [
    `היי ${r.first}, כאן קרן מ-${sign} 🤍`,
    o.advance
      ? `מקדמה לשריון ${r.items} לאירוע ב${formatDate(r.event_date)}: ${formatPrice(o.amount)}`
      : o.paidSoFar > 0
        ? `יתרה לתשלום על ${r.items} (אירוע ב${formatDate(r.event_date)}): ${formatPrice(o.amount)}`
        : `לשריון ${r.items} לאירוע ב${formatDate(r.event_date)}:\nסכום לתשלום: ${formatPrice(o.amount)}`,
    o.link ? `${/bit(pay)?\.co\.il/.test(o.link) ? "לתשלום בביט" : "לתשלום"}: ${o.link}` : "",
    // No link and no note in Settings → pay by phone number (works in both bit and PayBox).
    o.note || (!o.link ? `אפשר לשלם בביט או בפייבוקס למספר ${brand.whatsapp} (קרן)` : ""),
    o.paidSoFar > 0 ? "" : `ביטול מלא אפשרי בתוך ${terms.freeCancelHours} שעות מהשריון.`,
  ].filter(Boolean).join("\n");
}

export function chargesPayText(r: TextRental, charges: { he: string; amount: number; note: string }[], due: number, link: string, note: string) {
  return [
    `היי ${r.first}, כאן קרן מ-${sign}.`,
    "בבדיקת הפריטים אחרי ההחזרה נרשמו החיובים האלה:",
    ...charges.map((c) => `• ${c.he}: ${formatPrice(c.amount)}${c.note ? ` (${c.note})` : ""}`),
    `סה״כ לתשלום: ${formatPrice(due)}`,
    link ? `לתשלום: ${link}` : note || `אפשר לשלם בביט או בפייבוקס למספר ${brand.whatsapp} (קרן)`,
  ].join("\n");
}

export const pickupText = (r: TextRental) =>
  `היי ${r.first}, תזכורת: איסוף ${r.items} ב${formatDate(r.pickup_date)}. בעת האיסוף נלקחת מסגרת ביטחון בגובה ${formatPrice(r.hold)}. מחכה לך! ${sign}`;

export const returnText = (r: TextRental) =>
  `היי ${r.first}, מקווה שהיה אירוע מושלם 🤍 תזכורת: החזרה ב${formatDate(r.return_date)} בין ${terms.returnWindowHe}. בלי לכבס — הניקוי עלינו. ${sign}`;

export const lateText = (r: TextRental) =>
  `היי ${r.first}, כאן קרן מ-${sign}. ${r.items} היה אמור לחזור ב${formatDate(r.return_date)} בין ${terms.returnWindowHe}. הפריטים משוריינים ללקוחות הבאות, אז נשמח לתאם החזרה היום. מתי נוח לך? (לפי החוזה, על כל יום איחור נגבים ${formatPrice(terms.lateDayFee)} לפריט.)`;

export const noShowText = (r: TextRental) =>
  `היי ${r.first}, כאן קרן מ-${sign}. חיכינו לך לאיסוף ${r.items} ב${formatDate(r.pickup_date)}. הכול בסדר? נשמח לתאם איסוף לפני האירוע.`;

export function contractText(r: TextRental, url: string) {
  return [
    `היי ${r.first}, כאן קרן מ-${sign} 🤍`,
    `מצורף חוזה ההשכרה של ${r.items} לאירוע ב${formatDate(r.event_date)}.`,
    "אפשר לקרוא ולחתום ישר מהטלפון:",
    url,
  ].join("\n");
}

export function cancelText(r: TextRental, o: { by: string; outcome: string; amount: number; method: string; expires: string; request: boolean }) {
  if (o.request) {
    return `היי ${r.first}, כאן קרן מ-${sign}. תודה על הבקשה! לצערי ${r.items} לא פנוי לאירוע ב${formatDate(r.event_date)}. אשמח להציע פריט אחר — מתי נוח לך לדבר?`;
  }
  const outcome = o.outcome === "refund"
    ? `החזר של ${formatPrice(o.amount)}${o.method ? ` ב${paymentMethodHe[o.method] ?? o.method}` : ""}.`
    : o.outcome === "credit"
      ? `${formatPrice(o.amount)} נשמרים לך כזיכוי בסטודיו, לשימוש עד ${formatDateY(o.expires)}.`
      : "לפי תקנון ההשכרה, הביטול הזה הוא ללא החזר.";
  if (o.by === "keren") {
    return [
      `היי ${r.first}, כאן קרן מ-${sign}.`,
      `אני מצטערת מאוד — נאלצתי לבטל את השכרת ${r.items} לאירוע ב${formatDate(r.event_date)}.`,
      outcome,
      "אשמח להציע לך פריט אחר לאירוע, בלי תוספת. מתי נוח לך לבוא?",
    ].join("\n");
  }
  return [
    `היי ${r.first}, כאן קרן מ-${sign}.`,
    `אישור ביטול: השכרת ${r.items} לאירוע ב${formatDate(r.event_date)} בוטלה.`,
    outcome,
  ].join("\n");
}

export function receiptText(r: TextRental & { number: number }, rows: { created_at: string; amount: number; kind: string; method: string }[], balance: number) {
  const d = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", year: "2-digit" }).format(new Date(iso));
  return [
    `אישור תשלום — ${sign}`,
    `השכרה #${r.number} · ${r.items}`,
    ...rows.map((p) => `${d(p.created_at)} · ${paymentKindHe[p.kind] ?? "תשלום"} · ${formatPrice(Math.abs(p.amount))}${p.method ? ` · ${paymentMethodHe[p.method] ?? p.method}` : ""}`),
    balance > 0 ? `נשאר לתשלום: ${formatPrice(balance)}` : balance < 0 ? `להחזר: ${formatPrice(-balance)}` : "שולם במלואו ✓",
    "(אישור תשלום, אינו חשבונית מס)",
  ].join("\n");
}
