/**
 * Fitting inquiries: the WhatsApp message the website sends to Keren, and the
 * parser that turns a pasted WhatsApp message (from the site, or a customer's
 * own free text) back into the fields of an inquiry in the admin app.
 * Pure functions — used in the browser and on the server.
 */

const REF_ABC = "abcdefghijkmnpqrstuvwxyz23456789";
/** Inquiry id, made in the browser so WhatsApp can open on the tap itself (iOS blocks it after an await). */
export function makeRef(len = 8) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => REF_ABC[b % REF_ABC.length]).join("");
}
export const isRef = (s: string) => /^[a-km-np-z2-9]{8}$/.test(s);

const heWeekday = new Intl.DateTimeFormat("he-IL", { weekday: "long", timeZone: "UTC" });
/** "2027-01-11" → "11.1.2027 (יום שני)" — readable, and parsed back exactly. */
export function messageDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d}.${m}.${y} (${heWeekday.format(new Date(Date.UTC(y, m - 1, d)))})`;
}

export interface InquiryFields {
  ref: string;
  name: string;
  phone: string;
  email?: string;
  eventDate?: string;
  wanted?: string;
  times?: string;
  item?: { code: string; name: string };
}

export function inquiryMessage(f: InquiryFields) {
  return [
    "היי קרן, אשמח לקבוע מדידה בשואורום 🤍",
    "",
    `שם: ${f.name}`,
    `טלפון: ${f.phone}`,
    f.email ? `אימייל: ${f.email}` : "",
    f.eventDate ? `תאריך האירוע: ${messageDate(f.eventDate)}` : "",
    f.wanted ? `מחפשת: ${f.wanted.replace(/\s+/g, " ")}` : "",
    f.item ? `פריט מהאתר: ${f.item.name} (${f.item.code})` : "",
    f.times ? `זמנים נוחים למדידה: ${f.times.replace(/\s+/g, " ")}` : "",
    `מס׳ פנייה: ${f.ref}`,
  ].filter((l, i) => l !== "" || i === 1).join("\n");
}

/* ───────────── Parsing a pasted message ───────────── */
export interface InquiryDraft {
  ref?: string;
  /** "מס׳ בקשה" in the website bag's rental request message */
  requestRef?: string;
  name?: string;
  phone?: string;
  email?: string;
  eventDate?: string;
  wanted?: string;
  times?: string;
  /** "KR-XXXX" */
  item?: string;
  /** The message is the website's fitting form */
  fromSite: boolean;
  /** Where she came from, when the text says so */
  source?: "האתר" | "המלצה";
}

const LABELS: [RegExp, keyof InquiryDraft][] = [
  [/^(?:שם(?: מלא)?)$/, "name"],
  [/^(?:טלפון|נייד|פלאפון)$/, "phone"],
  [/^(?:אימייל|מייל|דוא״ל|דוא"ל|email|e-mail)$/i, "email"],
  [/^(?:תאריך(?: ה)?אירוע|אירוע)$/, "eventDate"],
  [/^(?:מחפשת|מה היא מחפשת|מחפש)$/, "wanted"],
  [/^(?:זמנים נוחים(?: למדידה)?|מתי נוח)$/, "times"],
  [/^(?:פריט(?: מהאתר)?)$/, "item"],
  [/^(?:מס[׳'](?:פר)? ?פנייה|מספר פנייה)$/, "ref"],
  [/^(?:מס[׳'](?:פר)? ?בקשה|מספר בקשה)$/, "requestRef"],
];

const HE_MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Finds a date in free text ("11.1", "11/1/27", "11 בינואר") → "YYYY-MM-DD"; a date without a year is the next one from today. */
export function findDate(text: string, today: string): string | undefined {
  const build = (d: number, m: number, y?: number) => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return undefined;
    if (y !== undefined && y < 100) y += 2000;
    let year = y ?? +today.slice(0, 4);
    let iso = `${year}-${pad(m)}-${pad(d)}`;
    if (y === undefined && iso < today) { year += 1; iso = `${year}-${pad(m)}-${pad(d)}`; }
    const dt = new Date(Date.UTC(year, m - 1, d));
    return dt.getUTCMonth() === m - 1 ? iso : undefined; // rejects 31.2
  };
  const num = text.match(/(?<![\d:])(\d{1,2})[./](\d{1,2})(?:[./](\d{4}|\d{2}))?(?![\d:])/);
  if (num) {
    const r = build(+num[1], +num[2], num[3] ? +num[3] : undefined);
    if (r) return r;
  }
  const he = text.match(new RegExp(`(?<!\\d)(\\d{1,2})\\s*(?:ב|ל)?(${HE_MONTHS.join("|")})(?:\\s+(\\d{4}))?`));
  if (he) return build(+he[1], HE_MONTHS.indexOf(he[2]) + 1, he[3] ? +he[3] : undefined);
  return undefined;
}

const PHONE_RE = /(?:\+?972[\s-]?|0)(5\d|[2-489])(?:[\s-]?\d){7}/;
export function findPhone(text: string) {
  const m = text.match(PHONE_RE);
  if (!m) return undefined;
  const d = m[0].replace(/\D/g, "");
  return d.startsWith("972") ? "0" + d.slice(3) : d;
}
const EMAIL_RE = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}/i;

/** WhatsApp copies: "[12:18, 10.12.2026] ~ Name: text" (iOS/desktop) or "10/12/2026, 12:18 - Name: text" (Android). */
const HEADER_RES = [
  /^‎?\[[^\]]{4,40}\]\s*([^:]{1,60}?):\s?(.*)$/,
  /^‎?\d{1,2}[./]\d{1,2}[./]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s?[APap][Mm])?\s+-\s+([^:]{1,60}?):\s?(.*)$/,
];
const ME = /^(?:you|את|אתה|אני|קרן|keren|keren['’]s)$/i;

export function parseInquiry(raw: string, today: string): InquiryDraft {
  const text = raw.replace(/\r/g, "").replace(/[‎‏‪-‮]/g, "").trim().slice(0, 8000);
  const out: InquiryDraft = { fromSite: /אשמח לקבוע מדידה בשואורום/.test(text) };
  const body: string[] = [];
  let sender: string | undefined;

  for (const line0 of text.split("\n")) {
    let line = line0.trim();
    if (!line) continue;
    // Strip a WhatsApp header and remember who wrote it.
    for (const re of HEADER_RES) {
      const h = line.match(re);
      if (h) {
        const who = h[1].replace(/^~\s*/, "").trim();
        if (!ME.test(who)) sender ??= who;
        else { line = ""; break; } // Keren's own replies are not the customer's request
        line = h[2].trim();
        break;
      }
    }
    if (!line) continue;
    const lab = line.match(/^([^:：]{2,24})\s*[:：]\s*(.+)$/);
    const key = lab && LABELS.find(([re]) => re.test(lab[1].trim()))?.[1];
    if (lab && key) {
      (out as unknown as Record<string, string>)[key] = lab[2].trim();
      continue;
    }
    if (/^היי קרן, אשמח לקבוע מדידה/.test(line)) continue;
    body.push(line);
  }

  // Normalise labelled values.
  if (out.ref) out.ref = out.ref.match(/[a-z0-9]{8}/i)?.[0].toLowerCase();
  if (out.ref && !isRef(out.ref)) out.ref = undefined;
  if (out.requestRef) out.requestRef = out.requestRef.match(/[a-z0-9]{8}/i)?.[0].toLowerCase();
  if (out.requestRef && !isRef(out.requestRef)) out.requestRef = undefined;
  if (out.item) out.item = out.item.match(/KR-[A-Z0-9]+/i)?.[0].toUpperCase();
  if (out.eventDate) out.eventDate = findDate(out.eventDate, today);
  if (out.phone) out.phone = findPhone(out.phone) ?? out.phone.replace(/[^\d+]/g, "");

  const free = body.join("\n");
  if (sender) {
    const p = findPhone(sender);
    if (p) out.phone ??= p;
    else if (!out.name) out.name = sender;
  }
  out.phone ??= findPhone(free);
  out.email = (out.email ?? text).match(EMAIL_RE)?.[0].toLowerCase();
  out.eventDate ??= findDate(free, today);
  if (!out.wanted && free) out.wanted = free.replace(/\s*\n\s*/g, " · ").slice(0, 1000);
  if (out.fromSite || out.ref || out.requestRef) out.source = "האתר";
  else if (/קיבלתי את (?:ה)?(?:טלפון|מספר)|המליצ|המלצה|הפנתה אותי|הפנו אותי/.test(free)) out.source = "המלצה";
  return out;
}
