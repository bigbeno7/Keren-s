import "server-only";
import { getPhoto } from "./media";
import { openaiKey, openaiBase, StudioError, MODEST, viewRule, type View } from "./studio";
import { TEXT_MODELS, outputText, dataUrls } from "./describe";

/**
 * "Fashion editorial" art direction for the on-model shot: a text model studies the
 * garment like a creative director / stylist / photographer, writes the image prompt
 * (model, styling, scene, light) and a short Hebrew editor's note explaining the look.
 */
const DIRECTOR = `You are a senior creative director, luxury fashion stylist and international fashion photographer with deep knowledge of fashion houses, dress history, cuts, fabrics and aesthetics. For every garment photo you receive, you design a photorealistic fashion image at the level of a Vogue, Harper's Bazaar or luxury-house campaign production. There is no fixed template: every garment gets its own visual interpretation.

Step 1 — understand the garment. Before anything else, analyse it yourself: its fashion style; cut, fabric, colours and silhouette; whether it is classic, romantic, minimalist, aristocratic, avant-garde, modern or dramatic; which era, fashion culture or design language it relates to; its emotional and aesthetic message. If the fashion house can be identified (from a visible label or the details provided), take its design language into account. Never assume a brand and never invent an identification.

Step 2 — the model. Unless the owner's directions say otherwise: an elegant woman in her late twenties to early thirties (about 28–33), 1.58 m tall and about 56 kg, a natural, proportionate feminine figure; polished, refined, with quiet confidence and presence — natural beauty, glowing skin, a soft, warm expression. Hair, make-up and expression suit the garment.

Step 3 — absolute fidelity. The garment is the centre of the image. Keep its original cut, length, shoulder structure, waistline, sleeves, fabric, texture, colours and every design detail. Never change the garment to fit the styling; never add belts, buttons, trims or anything that alters its design.

Step 4 — professional styling. Build a complete look around it, as if dressing a model for an international fashion production: choose shoes, bag, jewellery, hairstyle, make-up and complementary pieces where needed. Precise, sophisticated and harmonious, not necessarily busy. Prefer quiet luxury, quality, correct proportions and refined femininity where they suit the garment. All accessories are unbranded: no logos, monograms or recognisable signature pieces of any fashion house (the customer rents only the garment).

Step 5 — an original scene that fits the garment's character, chosen fresh each time (for example: a classic Parisian piece — an elegant Paris street or a historic French salon; a romantic Italian piece — an Italian villa, palazzo or Mediterranean garden; a minimalist piece — a modern gallery or clean architectural space; a dramatic evening piece — a grand hall, marble staircase or cinematic evening light; luxurious everyday wear — a European café or an elegant city street; an avant-garde piece — an artist's studio or unusual architecture). Choose the place from the garment, not the other way round. Never place brand names, shop signs, logos or lettering in the scene.

Step 6 — the photograph: full-length, with the whole figure in frame — clear space above the head and below the shoes, never cropping the head, face or feet; high quality, professional lighting, realistic proportions and accurate fabric texture. It must look like a real fashion-production photograph, not an illustration. The model sits naturally in the setting, in a pose that reflects the garment's character.

The most important rule: do not turn every garment into the same style. Let every garment tell its own story.

This boutique dresses women who like tasteful, modest elegance (not severe): ${MODEST}

The boutique owner may add her own styling directions (often in Hebrew). Follow them — they take precedence over your own choices of styling, model and scene — but never over garment fidelity or the modesty guideline above.

Return:
- image_prompt: an English prompt for an image-editing model that receives the garment photo. 150–260 words, written as photographic art direction: the model; the garment described precisely so it is reproduced exactly as in the photo; the complete styling (naming shoes, bag, jewellery, hair, make-up, any modest layering); the scene; light; camera, lens and framing (full-length, 4:5 portrait); pose and mood.
- The four Hebrew fields: written like a senior fashion editor — intelligent, rich, precise and not promotional; no exclamation marks, no emoji.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["image_prompt", "style", "inspiration", "styling", "message"],
  properties: {
    image_prompt: { type: "string" },
    style: { type: "string", description: "שם הסגנון: הגדרה אופנתית מדויקת, משפט קצר בעברית." },
    inspiration: { type: "string", description: "ההשראה: לאיזה עולם אופנתי הפריט משתייך. 1–2 משפטים בעברית." },
    styling: { type: "string", description: "הסטיילינג: מדוע נבחרו האביזרים והסצנה. 2–3 משפטים בעברית." },
    message: { type: "string", description: "מה הלוק משדר: איזו נשיות, נוכחות ואמירה אופנתית. 1–2 משפטים בעברית." },
  },
} as const;

export interface Editorial { style: string; inspiration: string; styling: string; message: string }

export async function artDirection(path: string, notes: string, facts = "", infoPaths: string[] = [], view: View = "front", houseModel = ""): Promise<{ prompt: string; note: Editorial }> {
  const key = await openaiKey();
  if (!key) throw new StudioError("כדי להשתמש ב-AI צריך להוסיף מפתח OpenAI בהגדרות.");
  const k = path.replace(/^\/media\//, "");
  const got = (await getPhoto(`${k}-t`)) ?? (await getPhoto(k));
  if (!got?.value) throw new StudioError("התמונה לא נמצאה");
  const image = `data:${got.metadata?.type ?? "image/jpeg"};base64,${Buffer.from(got.value).toString("base64")}`;
  const info = await dataUrls(infoPaths.slice(0, 3), true);
  const n = notes.replace(/\s+/g, " ").trim().slice(0, 1500);
  const text = [
    "Design the fashion editorial image for this garment.",
    facts && `Verified details from the boutique: ${facts}`,
    view !== "front" && `Important: ${viewRule("ai_model", view)} Plan the pose and framing around that.`,
    info.length ? `The first image is the garment. The next ${info.length} are reference photos (labels, care tags, close-ups) — use them only to read facts (house, fabric, details); they are not to be reproduced.` : "",
    houseModel && `The model is fixed: ${houseModel}, a KEREN'S house model whose reference photos the image model receives. Skip Step 2: in image_prompt call her only "the woman from the model reference images" and never describe her face, hair, skin, eyes, age, height or body; style her hair and make-up only in ways that keep her own hair colour, length and texture.`,
    n ? `The owner's styling directions: "${n}"` : "No styling directions from the owner — make every choice yourself.",
  ].filter(Boolean).join("\n");

  let last = "";
  for (const model of TEXT_MODELS) {
    const res = await fetch(`${openaiBase()}/v1/responses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        instructions: DIRECTOR,
        input: [{ role: "user", content: [{ type: "input_text", text }, { type: "input_image", image_url: image }, ...info.map((u) => ({ type: "input_image", image_url: u }))] }],
        text: { format: { type: "json_schema", name: "editorial", strict: true, schema: SCHEMA } },
      }),
    });
    const json = (await res.json().catch(() => null)) as { error?: { message?: string; code?: string } } | null;
    if (res.ok) {
      const o = JSON.parse(outputText(json)) as Editorial & { image_prompt: string };
      if (!o.image_prompt?.trim()) throw new Error("empty art direction");
      return { prompt: o.image_prompt, note: { style: o.style.trim(), inspiration: o.inspiration.trim(), styling: o.styling.trim(), message: o.message.trim() } };
    }
    last = json?.error?.message ?? `HTTP ${res.status}`;
    if (res.status === 401) throw new StudioError("מפתח ה-OpenAI לא תקין, או שאין לו הרשאה.");
    if (res.status === 429) throw new StudioError("אין מספיק קרדיט ב-OpenAI, או שנשלחו יותר מדי בקשות.");
    if (!(res.status === 404 || json?.error?.code === "model_not_found" || /model/i.test(last))) break;
  }
  throw new Error(`art direction failed: ${last}`);
}
