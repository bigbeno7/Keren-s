import "server-only";
import { getPhoto } from "./media";
import { openaiKey, StudioError } from "./studio";

/** Text models to try, newest first; the first one the account can use wins. */
export const TEXT_MODELS = ["gpt-6.2-sol", "gpt-5.6-sol", "gpt-4.1"];

const VOICE = `את עורכת אופנה בכירה (ברוח Vogue Paris), היסטוריונית אופנה ומומחית לאופנת יוקרה אירופאית, וכותבת את תיאורי הפריטים של KEREN'S — בוטיק השכרה של בתי אופנה, לקהל של נשים שאוהבות יוקרה שקטה, קלאסיקה אירופאית ונשיות מעודנת, בלבוש צנוע.

כתבי בעברית טבעית, אינטליגנטית ומדויקת. בלי סופרלטיבים ריקים, בלי שפה פרסומית, בלי סימני קריאה ובלי אימוג'י. תארי מה רואים באמת: צללית וגזרה, כתפיים ושרוולים, מותן, אורך, בד ומרקם, צבעוניות, גימור — ואת האופי: איזו נשיות הבגד מבטא ולאיזה רגע הוא מתאים.

חוקים:
- אל תמציאי עובדות. קולקציה, שנה, שם דגם, מעצב אמנותי או הרכב בד — רק אם הם מופיעים בפרטים שקיבלת. אם משהו נראה בתמונה אבל לא מאומת, נסחי בזהירות ("נראה", "בתחושה של").
- אל תזכירי מחירים, מצב הפריט או מבצעים.
- אל תתארי את הדוגמנית או את הרקע — רק את הבגד.
- ייתכן שתקבלי גם "תמונות מידע": תוויות, תווית הרכב בד וכביסה, מידה, קבלה או צילומי פרטים מקרוב. הן לא מתפרסמות — הן מקור לעובדות. קראי מהן בדיוק מה שכתוב (בית האופנה, מידה, הרכב בד, ארץ ייצור), ושלבי בתיאור רק מה שבאמת רלוונטי ללקוחה. אל תעתיקי קודים פנימיים, מספרים סידוריים או פרטי יבואן.`;

/** Photo paths → data URLs. `full`: the 1600px original (labels need to be legible), else the thumbnail. */
export async function dataUrls(paths: string[], full = false) {
  return (
    await Promise.all(
      paths.map(async (p) => {
        const k = p.replace(/^\/media\//, "");
        const got = full ? (await getPhoto(k)) ?? (await getPhoto(`${k}-t`)) : (await getPhoto(`${k}-t`)) ?? (await getPhoto(k));
        return got?.value ? `data:${got.metadata?.type ?? "image/jpeg"};base64,${Buffer.from(got.value).toString("base64")}` : null;
      }),
    )
  ).filter(Boolean) as string[];
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["description", "title", "color", "designer", "size", "category"],
  properties: {
    description: { type: "string", description: "תיאור לאתר: פסקה אחת של 60–110 מילים, ואחריה שורה שמתחילה ב'לשלב עם:' עם 2–3 הצעות סטיילינג בלי חגורה." },
    title: { type: "string", description: "שם קצר ומדויק לפריט בעברית (3–6 מילים), למשל 'שמלת טוויד משובצת עם שרוול קצר'." },
    color: { type: "string", description: "צבע או צבעוניות בכמה מילים בעברית." },
    designer: { type: "string", description: "בית האופנה כפי שכתוב בתווית (למשל Dior), או מחרוזת ריקה אם לא נראה בבירור." },
    size: { type: "string", description: "המידה כפי שקרן ציינה בהערות שלה, או כפי שכתובה בתווית המידה או בתווית המותג. חפשי בכל תמונות המידע (גם תווית קטנה בתפר הצד או בצוואר): מספר עם שיטה (IT 40, FR 38, UK 10, US 6, DE 36) או אות (XS, S, M, L, XL). אם מופיעות כמה שיטות — כתבי את כולן כמו בתווית, למשל 'IT 40 / FR 36'. אם המידה לא נראית בבירור — מחרוזת ריקה; אל תנחשי לפי מראה הבגד." },
    category: { type: "string", enum: ["ready-to-wear", "bags", "shoes", "jewelry", "accessories"], description: "קטגוריית הפריט: ready-to-wear לשמלות, חצאיות, חליפות, מעילים וביגוד; bags לתיקים; shoes לנעליים; jewelry לתכשיטים; accessories לשאר (צעיפים, חגורות, משקפיים)." },
  },
} as const;

export interface DescribeInput {
  images: string[];
  /** Reference photos: labels, tags, close-ups */
  info: string[];
  title: string;
  designer: string;
  category: string;
  size: string;
  color: string;
  notes: string;
}

export function outputText(r: unknown): string {
  const o = r as { output_text?: string; output?: { content?: { type?: string; text?: string }[] }[] };
  if (typeof o.output_text === "string") return o.output_text;
  for (const item of o.output ?? []) for (const c of item.content ?? []) if (c.type === "output_text" && c.text) return c.text;
  return "";
}

export async function describeItem(v: DescribeInput) {
  const key = await openaiKey();
  if (!key) throw new StudioError("כדי לכתוב תיאור אוטומטי צריך להוסיף מפתח OpenAI בהגדרות.");
  const photos = await dataUrls(v.images.slice(0, 3));
  const info = await dataUrls(v.info.slice(0, 5), true);
  if (!photos.length && !info.length) throw new StudioError("כדי לכתוב תיאור צריך לפחות תמונה אחת.");

  const facts = [
    v.designer && `מותג: ${v.designer}`,
    v.category && `קטגוריה: ${v.category}`,
    v.title && `שם שנתנה קרן: ${v.title}`,
    v.size && `מידה: ${v.size}`,
    v.color && `צבע: ${v.color}`,
    v.notes && `הערות ופרטים מאומתים מקרן (למשל מהתווית; חלקן אולי הוקלטו בדיבור ותומללו — קחי מהן את העובדות והכוונה, וכתבי בניסוח שלך, בלי לצטט אותן מילה במילה): ${v.notes}`,
  ].filter(Boolean).join("\n");

  const body = (model: string) => JSON.stringify({
    model,
    instructions: VOICE,
    input: [{
      role: "user",
      content: [
        { type: "input_text", text: `כתבי תיאור לפריט שבתמונות.\n${facts || "אין פרטים נוספים."}${info.length ? `\n\n${photos.length} התמונות הראשונות הן הפריט. ${info.length} התמונות שאחריהן הן תמונות מידע (תוויות ופרטים) — לקריאת עובדות בלבד.` : ""}` },
        ...photos.map((url) => ({ type: "input_image", image_url: url })),
        ...info.map((url) => ({ type: "input_image", image_url: url, detail: "high" })),
      ],
    }],
    text: { format: { type: "json_schema", name: "item_copy", strict: true, schema: SCHEMA } },
  });

  let last = "";
  for (const model of TEXT_MODELS) {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body(model),
    });
    const json = (await res.json().catch(() => null)) as { error?: { message?: string; code?: string } } | null;
    if (res.ok) {
      try {
        const out = JSON.parse(outputText(json)) as { description: string; title: string; color: string; designer: string; size: string; category: string };
        return { description: out.description.trim(), title: out.title.trim(), color: out.color.trim(), designer: out.designer.trim(), size: out.size.trim(), category: out.category };
      } catch {
        throw new StudioError("התקבלה תשובה לא תקינה. נסי שוב.");
      }
    }
    last = json?.error?.message ?? `HTTP ${res.status}`;
    if (res.status === 401) throw new StudioError("מפתח ה-OpenAI לא תקין, או שאין לו הרשאה.");
    if (res.status === 429) throw new StudioError("אין מספיק קרדיט ב-OpenAI, או שנשלחו יותר מדי בקשות.");
    // Unknown/unavailable model → try the next one.
    if (!(res.status === 404 || json?.error?.code === "model_not_found" || /model/i.test(last))) break;
  }
  throw new StudioError(`כתיבת התיאור לא הצליחה: ${last}`);
}

/* ───────────── Social caption ───────────── */
export interface CaptionInput { id: string; title: string; designer: string; size: string; rentalPrice: number; description: string; images: string[] }

const tag = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, "");

/** Plain template — used when there is no OpenAI key or the AI call fails. */
export function captionTemplate(v: CaptionInput, siteUrl: string, whatsapp: string) {
  const first = v.description.split(/\n/)[0]?.trim() ?? "";
  return [
    v.title,
    [v.designer, v.size && `מידה ${v.size}`].filter(Boolean).join(" · "),
    "",
    first.length > 220 ? first.slice(0, 217) + "…" : first,
    "",
    v.rentalPrice ? `להשכרה לאירוע: ${v.rentalPrice.toLocaleString("he-IL")} ₪` : "",
    `לשריון: ${siteUrl}/product/item-${v.id}`,
    `או בוואטסאפ ${whatsapp}`,
    "",
    ["#KERENS", "#השכרתשמלות", "#אופנהצנועה", "#יוקרהשקטה", v.designer && `#${tag(v.designer)}`].filter(Boolean).join(" "),
  ].filter((l, i, a) => l !== "" || (a[i - 1] ?? "") !== "").join("\n").trim();
}

export async function writeCaption(v: CaptionInput, siteUrl: string, whatsapp: string) {
  const fallback = captionTemplate(v, siteUrl, whatsapp);
  const key = await openaiKey();
  if (!key) return fallback;
  const k = v.images[0]?.replace(/^\/media\//, "");
  const got = k ? (await getPhoto(`${k}-t`)) ?? (await getPhoto(k)) : null;
  const prompt = `כתבי פוסט לאינסטגרם ולפייסבוק של KEREN'S על הפריט הזה.
פרטים: ${[v.title, v.designer && `מותג: ${v.designer}`, v.size && `מידה: ${v.size}`, v.rentalPrice && `מחיר השכרה: ${v.rentalPrice} ₪`].filter(Boolean).join(" · ")}
תיאור מהאתר: ${v.description || "—"}

מבנה: שורת פתיחה אחת חכמה ושקטה (לא קלישאה), 2–3 שורות על הבגד ועל האופי שלו, שורה עם מחיר ההשכרה, שורה "לשריון: ${siteUrl}/product/item-${v.id}" ושורה "או בוואטסאפ ${whatsapp}", ובסוף 6–8 האשטגים (חלקם בעברית, חלקם באנגלית, כולל #KERENS). בלי אימוג'י או לכל היותר אחד עדין. בלי סימני קריאה. אל תמציאי עובדות שלא נמסרו.`;
  for (const model of TEXT_MODELS) {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        instructions: VOICE,
        input: [{ role: "user", content: [
          { type: "input_text", text: prompt },
          ...(got?.value ? [{ type: "input_image", image_url: `data:${got.metadata?.type ?? "image/jpeg"};base64,${Buffer.from(got.value).toString("base64")}` }] : []),
        ] }],
      }),
    }).catch(() => null);
    if (!res) break;
    const json = (await res.json().catch(() => null)) as { error?: { message?: string; code?: string } } | null;
    if (res.ok) return outputText(json).trim() || fallback;
    if (!(res.status === 404 || json?.error?.code === "model_not_found")) break;
  }
  return fallback;
}
