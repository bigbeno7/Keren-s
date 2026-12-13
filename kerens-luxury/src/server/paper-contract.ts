import "server-only";
import { openaiKey, openaiBase, StudioError } from "./studio";
import { TEXT_MODELS, dataUrls } from "./describe";
import { findCustomerByPhone, listItems, normPhone, type Item } from "./repo";
import { todayIL } from "@/lib/rental";

/** What was read off a photographed paper contract. Empty strings / 0 = not on the page or unreadable. */
export interface PaperDraft {
  name: string;
  phone: string;
  email: string;
  id_number: string;
  address: string;
  event_date: string;
  pickup_date: string;
  return_date: string;
  items: { text: string; code: string; price: number }[];
  total: number;
  deposit: number;
  paid: number;
  notes: string;
  unclear: string;
}

const str = { type: "string" } as const;
const num = { type: "number" } as const;
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "phone", "email", "id_number", "address", "event_date", "pickup_date", "return_date", "items", "total", "deposit", "paid", "notes", "unclear"],
  properties: {
    name: str, phone: str, email: str, id_number: str, address: str,
    event_date: str, pickup_date: str, return_date: str,
    items: { type: "array", items: { type: "object", additionalProperties: false, required: ["text", "code", "price"], properties: { text: str, code: str, price: num } } },
    total: num, deposit: num, paid: num, notes: str, unclear: str,
  },
};

const INSTRUCTIONS = `את מקלידה חוזה השכרה מודפס של בוטיק השכרת בגדים, שמולא בכתב יד ושצולם בטלפון.
העתיקי רק מה שכתוב בדף. אל תנחשי ואל תשלימי: שדה שלא מופיע או שלא קריא = מחרוזת ריקה או 0.
- name: שם השוכרת כפי שנכתב. phone: הטלפון, ספרות בלבד. id_number: ת״ז. address: כתובת.
- תאריכים בפורמט YYYY-MM-DD. כתב יד בישראל הוא יום/חודש/שנה. שנה חסרה: השנה הקרובה שבה התאריך לא עבר (היום __TODAY__).
- event_date: תאריך האירוע. pickup_date: איסוף. return_date: החזרה.
- items: כל פריט בשורה: text = התיאור כפי שנכתב, code = קוד הפריט אם כתוב (למשל KR-AB12CD34), price = המחיר בשורה.
- total: סכום ההשכרה. deposit: מסגרת ביטחון/פיקדון. paid: סכום ששולם כבר (מקדמה).
- notes: הערות שנכתבו בדף (תיקונים, מידות, הסכמות מיוחדות).
- unclear: בעברית, משפט קצר על כל מה שלא הצלחת לקרוא בוודאות. ריק אם הכול ברור.`;

function outputText(o: { output?: { content?: { type: string; text?: string }[] }[] } | null) {
  for (const item of o?.output ?? []) for (const c of item.content ?? []) if (c.type === "output_text" && c.text) return c.text;
  return "";
}

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** A written line → a catalog item: its KR- code, else the best title match (all words of the title in the line). */
export function matchItem(line: { text: string; code: string }, items: Item[]): Item | null {
  const code = (line.code || line.text).toUpperCase().match(/KR-?([A-Z0-9]{6,10})/)?.[1]?.toLowerCase();
  if (code) {
    const hit = items.find((i) => i.id === code);
    if (hit) return hit;
  }
  const t = norm(line.text);
  if (!t) return null;
  let best: Item | null = null, score = 0;
  for (const i of items) {
    const words = norm(i.title).split(" ").filter((w) => w.length > 1);
    if (!words.length) continue;
    const hits = words.filter((w) => t.includes(w)).length;
    const s = hits / words.length;
    if (hits >= 2 && s > score) { best = i; score = s; }
  }
  return score >= 0.6 ? best : null;
}

export async function readPaperContract(path: string) {
  const key = await openaiKey();
  if (!key) throw new StudioError("כדי לקרוא חוזה מצולם צריך מפתח OpenAI בהגדרות.");
  const [img] = await dataUrls([path], true);
  if (!img) throw new StudioError("התמונה לא נמצאה. צלמי שוב.");
  const body = (model: string) => JSON.stringify({
    model,
    instructions: INSTRUCTIONS.replace("__TODAY__", todayIL()),
    input: [{ role: "user", content: [{ type: "input_text", text: "הקלידי את פרטי החוזה שבתמונה." }, { type: "input_image", image_url: img, detail: "high" }] }],
    text: { format: { type: "json_schema", name: "paper_contract", strict: true, schema: SCHEMA } },
  });
  let last = "";
  for (const model of TEXT_MODELS) {
    const res = await fetch(`${openaiBase()}/v1/responses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body(model),
    });
    const json = (await res.json().catch(() => null)) as ({ error?: { message?: string; code?: string } } & Parameters<typeof outputText>[0]) | null;
    if (res.ok) {
      let d: PaperDraft;
      try { d = JSON.parse(outputText(json)) as PaperDraft; } catch { throw new StudioError("התקבלה תשובה לא תקינה. נסי שוב."); }
      for (const k of ["event_date", "pickup_date", "return_date"] as const) if (!isDate(d[k])) d[k] = "";
      d.phone = normPhone(d.phone) || d.phone.replace(/[^\d]/g, "");
      const [customer, items] = await Promise.all([d.phone ? findCustomerByPhone(d.phone) : null, listItems()]);
      const live = items.filter((i) => i.status !== "archived");
      const lines = d.items.map((l) => ({ ...l, item: matchItem(l, live) }));
      return {
        draft: d,
        customer: customer ? { id: customer.id, name: customer.name, phone: customer.phone } : null,
        lines: lines.map((l) => ({ text: l.text, code: l.code, price: l.price, item_id: l.item?.id ?? "", title: l.item?.title ?? "" })),
      };
    }
    last = json?.error?.message ?? `HTTP ${res.status}`;
    if (res.status === 401) throw new StudioError("מפתח ה-OpenAI לא תקין, או שאין לו הרשאה.");
    if (res.status === 429) throw new StudioError("אין מספיק קרדיט ב-OpenAI, או שנשלחו יותר מדי בקשות.");
    if (!(res.status === 404 || json?.error?.code === "model_not_found" || /model/i.test(last))) break;
  }
  throw new StudioError(`קריאת החוזה לא הצליחה: ${last}`);
}
export type PaperRead = Awaited<ReturnType<typeof readPaperContract>>;
