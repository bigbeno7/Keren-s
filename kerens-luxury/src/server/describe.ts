import "server-only";
import { getPhoto } from "./media";
import { openaiKey, StudioError } from "./studio";

/** Text models to try, newest first; the first one the account can use wins. */
const TEXT_MODELS = ["gpt-6.2-sol", "gpt-5.6-sol", "gpt-4.1"];

const VOICE = `את עורכת אופנה בכירה (ברוח Vogue Paris), היסטוריונית אופנה ומומחית לאופנת יוקרה אירופאית, וכותבת את תיאורי הפריטים של KEREN'S — בוטיק השכרה של בתי אופנה, לקהל של נשים שאוהבות יוקרה שקטה, קלאסיקה אירופאית ונשיות מעודנת, בלבוש צנוע.

כתבי בעברית טבעית, אינטליגנטית ומדויקת. בלי סופרלטיבים ריקים, בלי שפה פרסומית, בלי סימני קריאה ובלי אימוג'י. תארי מה רואים באמת: צללית וגזרה, כתפיים ושרוולים, מותן, אורך, בד ומרקם, צבעוניות, גימור — ואת האופי: איזו נשיות הבגד מבטא ולאיזה רגע הוא מתאים.

חוקים:
- אל תמציאי עובדות. קולקציה, שנה, שם דגם, מעצב אמנותי או הרכב בד — רק אם הם מופיעים בפרטים שקיבלת. אם משהו נראה בתמונה אבל לא מאומת, נסחי בזהירות ("נראה", "בתחושה של").
- אל תזכירי מחירים, מצב הפריט או מבצעים.
- אל תתארי את הדוגמנית או את הרקע — רק את הבגד.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["description", "title", "color"],
  properties: {
    description: { type: "string", description: "תיאור לאתר: פסקה אחת של 60–110 מילים, ואחריה שורה שמתחילה ב'לשלב עם:' עם 2–3 הצעות סטיילינג בלי חגורה." },
    title: { type: "string", description: "שם קצר ומדויק לפריט בעברית (3–6 מילים), למשל 'שמלת טוויד משובצת עם שרוול קצר'." },
    color: { type: "string", description: "צבע או צבעוניות בכמה מילים בעברית." },
  },
} as const;

export interface DescribeInput {
  images: string[];
  title: string;
  designer: string;
  category: string;
  size: string;
  color: string;
  notes: string;
}

function outputText(r: unknown): string {
  const o = r as { output_text?: string; output?: { content?: { type?: string; text?: string }[] }[] };
  if (typeof o.output_text === "string") return o.output_text;
  for (const item of o.output ?? []) for (const c of item.content ?? []) if (c.type === "output_text" && c.text) return c.text;
  return "";
}

export async function describeItem(v: DescribeInput) {
  const key = await openaiKey();
  if (!key) throw new StudioError("כדי לכתוב תיאור אוטומטי צריך להוסיף מפתח OpenAI בהגדרות.");
  const photos = (
    await Promise.all(
      v.images.slice(0, 3).map(async (p) => {
        const k = p.replace(/^\/media\//, "");
        const got = (await getPhoto(`${k}-t`)) ?? (await getPhoto(k));
        return got?.value ? `data:${got.metadata?.type ?? "image/jpeg"};base64,${Buffer.from(got.value).toString("base64")}` : null;
      }),
    )
  ).filter(Boolean) as string[];
  if (!photos.length) throw new StudioError("כדי לכתוב תיאור צריך לפחות תמונה אחת.");

  const facts = [
    v.designer && `מותג: ${v.designer}`,
    v.category && `קטגוריה: ${v.category}`,
    v.title && `שם שנתנה קרן: ${v.title}`,
    v.size && `מידה: ${v.size}`,
    v.color && `צבע: ${v.color}`,
    v.notes && `הערות ופרטים מאומתים מקרן (למשל מהתווית): ${v.notes}`,
  ].filter(Boolean).join("\n");

  const body = (model: string) => JSON.stringify({
    model,
    instructions: VOICE,
    input: [{
      role: "user",
      content: [
        { type: "input_text", text: `כתבי תיאור לפריט שבתמונות.\n${facts || "אין פרטים נוספים."}` },
        ...photos.map((url) => ({ type: "input_image", image_url: url })),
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
        const out = JSON.parse(outputText(json)) as { description: string; title: string; color: string };
        return { description: out.description.trim(), title: out.title.trim(), color: out.color.trim() };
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
