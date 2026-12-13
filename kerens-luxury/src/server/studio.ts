import "server-only";
import { getEnv } from "./env";
import { getPhoto } from "./media";
import { first } from "./db";

/**
 * Studio photos for items.
 *  - "clean": Cloudflare Images background removal (free tier). The garment stays exactly as shot;
 *    the browser then places it on the studio backdrop.
 *  - "ai_studio" / "ai_model": OpenAI image editing with the shop's own OpenAI API key.
 */
export const AI_MODEL = "gpt-image-2";

const KEEP =
  "Colour fidelity is critical: keep the garment's true colour exactly as photographed — the same hue, shade, lightness and saturation. Do not whiten, brighten, darken, warm up or cool down the garment, and do not let the cream backdrop or the new lighting shift its colour: an ivory, cream, beige, stone or off-white garment keeps its exact shade and never turns pure white or a different beige. Preserve the garment exactly as in the photo: identical colour, fabric and fabric texture (weave, knit, sheen), pattern, buttons, trims, embroidery, logos, length, sleeve length and silhouette. Do not redesign it, do not add or remove details. No text, no watermark, no logo overlays.";

/** Snapshots are taken off the rail: storage creases must not reach the shop. */
const PRESSED =
  "Show the garment freshly steamed and pressed: remove every wrinkle, crease, crumple, fold line and hanger or storage mark, so the fabric lies smooth and falls and drapes naturally — never crumpled. Smoothing must not change the design: keep every intended pleat, dart, seam, gather, ruching, tuck, slit and the fabric's real texture and sheen exactly as they are, and keep the same colour, length, cut and silhouette.";

const MODEST_INLINE =
  "Tasteful modesty: shoulders covered (short sleeves are fine), no cleavage, hemline at the knee or longer, nothing sheer on the body and nothing skin-tight; sheer tights are fine; do not add layers under the garment.";

/** Only the rented garment may carry a brand; everything else in the picture stays unbranded. */
const NO_BRANDS =
  "No brand names, logos or monograms anywhere except what is already on the garment itself: no shop signs, wall lettering, store names or branded displays in the scene, and all accessories (bag, shoes, jewellery, watch) are elegant but unbranded, with no visible logos, monogram hardware or recognisable signature designs of any fashion house.";

const PROMPTS = {
  ai_studio: `Turn this snapshot into a professional luxury e-commerce studio photograph of the same garment. Remove every person, hand, arm and body part, the hanger hook held by hand, and the whole background. Show the garment on an invisible ghost mannequin, centred, filling most of a 4:5 portrait frame, on a seamless soft, light cream (#F8F4ED) studio backdrop — pale and airy, never beige or grey with soft, even, diffused lighting and a subtle natural shadow beneath. ${PRESSED} ${KEEP}`,
  ai_model: `Create a photorealistic luxury fashion editorial photograph of an elegant woman in her late twenties to early thirties wearing this exact garment, full length, standing naturally in a refined, softly lit setting that suits the garment, 4:5 portrait frame. Framing: the entire figure is inside the frame — clear space above the top of the head and below the shoes; never crop the head, face or feet. Natural beauty, polished hair and make-up, minimal fine jewellery, sophisticated accessories. ${PRESSED} ${MODEST_INLINE} ${NO_BRANDS} ${KEEP}`,
} as const;
export type AIMode = keyof typeof PROMPTS;

/** Which side of the garment the snapshot shows — the AI must keep that side, not "fix" it to a front view. */
export type View = "front" | "back" | "side" | "detail";
export const VIEWS: View[] = ["front", "back", "side", "detail"];
const VIEW_RULE: Record<AIMode, Record<View, string>> = {
  ai_studio: {
    front: "View: the front of the garment, front-facing.",
    back: "View: this photo shows the BACK of the garment. Keep it a back view — the garment seen from behind on the ghost mannequin, exactly as photographed: back neckline, zip, buttons, lacing, bow or train stay where they are. Never turn it around, never invent or show the front.",
    side: "View: this photo shows the SIDE of the garment. Keep it a side (profile) view exactly as photographed; do not turn it to the front.",
    detail: "View: this is a CLOSE-UP of a detail of the garment. Keep it a close-up of that same detail, same crop and angle, on the cream backdrop where background shows; do not zoom out to the whole garment and do not invent the rest of it.",
  },
  ai_model: {
    front: "View: the woman faces the camera so the front of the garment is shown.",
    back: "View: this photo shows the BACK of the garment. Photograph the woman from behind (a back view, or three-quarter back with her head turned over the shoulder) so the back of the garment — exactly as photographed — is what the picture shows. Never invent or show the front of the garment.",
    side: "View: this photo shows the SIDE of the garment. Photograph the woman in profile so that same side of the garment is shown; do not invent the front.",
    detail: "View: this photo is a close-up detail of the garment. Frame a closer editorial shot of the woman wearing it so that this detail is the focus, exactly as photographed.",
  },
};
export const viewRule = (mode: AIMode, view: View) => VIEW_RULE[mode][view];

const keyOf = (path: string) => path.replace(/^\/media\//, "");

/** Background removed → transparent PNG bytes. */
export async function cutoutBytes(path: string) {
  const got = await getPhoto(keyOf(path));
  if (!got?.value) throw new Error("התמונה לא נמצאה");
  const env = await getEnv();
  if (!env.IMAGES) throw new Error("no IMAGES binding");
  const out = await env.IMAGES.input(new Blob([got.value]).stream())
    // `segment` is newer than the bundled binding types
    .transform({ segment: "foreground" } as unknown as ImageTransform)
    .output({ format: "image/png" });
  const res = out.response();
  if (!res.ok) throw new Error(`segment ${res.status}`);
  return res.arrayBuffer();
}

/** The OpenAI key: a Worker secret if set, otherwise the one Keren saved in Settings (D1, never sent to the browser). */
export async function openaiKey() {
  const env = await getEnv();
  const fromEnv = ((env as unknown as Record<string, string | undefined>).OPENAI_API_KEY ?? "").trim();
  if (fromEnv) return fromEnv;
  return (await first<{ value: string }>("SELECT value FROM settings WHERE key = 'openai_key'"))?.value?.trim() ?? "";
}

export class StudioError extends Error {}

/** Local tests only: OPENAI_TEST_BASE points the image calls to a stand-in server. */
export const openaiBase = () => (process.env.NODE_ENV === "development" && process.env.OPENAI_TEST_BASE) || "https://api.openai.com";

/** Image edit with the shop's OpenAI account. Returns JPEG bytes. */
export function buildPrompt(mode: AIMode, notes = "", view: View = "front") {
  const n = notes.replace(/\s+/g, " ").trim().slice(0, 1500);
  const base = `${PROMPTS[mode]} ${viewRule(mode, view)}`;
  if (!n) return base;
  return `${base}

Styling direction from the boutique owner (may be written in Hebrew — follow it for pose, setting, accessories, shoes, bag, what to pair the garment with, hair or head covering, mood and framing): "${n}".
These directions never override the two fixed rules above: the garment itself stays exactly as photographed, and the styling stays tastefully modest.`;
}

/** `direction`: an editorial art direction (see editorial.ts) that replaces the base on-model prompt. */
/** The modesty and fidelity rules every on-model image keeps, whatever the art direction says. */
export const MODEST =
  "Elegant, tasteful modesty: shoulders covered (short sleeves are fine), a refined neckline with no cleavage, hemline at the knee or longer, no sheer fabric on the body and nothing skin-tight (a tailored, body-skimming fit is fine). Sheer or opaque tights are welcome. Present the garment as it is — do not add extra layers under it. Only if the garment itself is strapless or sleeveless, add an elegant layer over the shoulders (a fine jacket, cardigan or wrap) in a harmonising tone.";

export function editorialPrompt(direction: string, notes = "", view: View = "front") {
  const n = notes.replace(/\s+/g, " ").trim().slice(0, 1500);
  return `${direction.trim()}

Fixed rules that override everything above: ${viewRule("ai_model", view)} ${KEEP} Do not add belts, buttons, embellishments or anything that changes the garment's design. ${NO_BRANDS} ${MODEST} Photorealistic: a real fashion photograph with true fabric texture, natural skin and realistic proportions — not an illustration or a render. Full-length, 4:5 portrait frame. Framing: the entire figure is inside the frame — clear space above the top of the head and below the shoes; never crop the head, face or feet.${n ? `

Styling direction from the boutique owner (may be in Hebrew) — follow it where it applies, within the fixed rules: "${n}".` : ""}`;
}

/** Other photos of the same item, sent as colour references so every photo of the item stays consistent. */
const refRule = (n: number, facts: string) =>
  `${n ? `Reference images: the FIRST image is the photo to transform. The other ${n} image${n > 1 ? "s are" : " is"} the SAME garment photographed from other sides or already edited for the shop. Use them only as a colour and material reference — the garment in the result must be exactly the same colour, shade and fabric as in them, so all photos of this item look identical in colour. Do not copy their angle, view or composition. ` : ""}${facts ? `Verified details from the boutique (use the colour name as a check, not to recolour): ${facts}.` : ""}`.trim();

/** The fixed identity rule when Keren chose a house model: her reference photos come after the garment photos. */
export function identityRule(first: number, count: number, name: string) {
  const range = count > 1 ? `images ${first}–${first + count - 1}` : `image ${first}`;
  return `House model — this overrides any description of the woman above: the woman in the result is ${name}, the exact woman shown in reference ${range}. Keep her identity exactly: the same face and facial geometry, eye colour, complexion, hair colour, length and texture, and body silhouette and proportions. Never blend her with anyone else, never change her into a different woman. Those reference images are only for her identity — ignore the clothes, setting and pose in them; the garment comes only from the garment photo.`;
}

export async function aiStudioBytes(path: string, mode: AIMode, notes = "", direction = "", view: View = "front", extra: { refs?: string[]; facts?: string; model?: { name: string; paths: string[] } } = {}) {
  const key = await openaiKey();
  if (!key) throw new StudioError("כדי להשתמש ב-AI צריך להוסיף מפתח OpenAI בהגדרות.");
  const got = await getPhoto(keyOf(path));
  if (!got?.value) throw new StudioError("התמונה לא נמצאה");
  const fd = new FormData();
  fd.append("model", AI_MODEL);
  const refs = (await Promise.all((extra.refs ?? []).slice(0, 3).map(async (p) => {
    const k = keyOf(p);
    return (await getPhoto(`${k}-t`)) ?? (await getPhoto(k));
  }))).filter((r) => r?.value);
  const people = mode === "ai_model" && extra.model ? (await Promise.all(extra.model.paths.slice(0, 4).map((p) => getPhoto(keyOf(p))))).filter((r) => r?.value) : [];
  if (extra.model && mode === "ai_model" && !people.length) throw new StudioError("תמונות הרפרנס של הדוגמנית לא נמצאו. לא מפיקים בלעדיהן.");
  if (extra.model && people.length < Math.min(extra.model.paths.length, 4)) throw new StudioError("חלק מתמונות העוגן של הדוגמנית לא נמצאו. לא מפיקים בלעדיהן.");
  const rule = [refRule(refs.length, (extra.facts ?? "").slice(0, 300)), people.length ? identityRule(refs.length + 2, people.length, extra.model!.name) : ""].filter(Boolean).join("\n\n");
  const prompt = direction ? editorialPrompt(direction, notes, view) : buildPrompt(mode, notes, view);
  fd.append("prompt", rule ? `${prompt}\n\n${rule}` : prompt);
  fd.append("image[]", new File([got.value], "photo.jpg", { type: got.metadata?.type ?? "image/jpeg" }));
  refs.forEach((r, i) => fd.append("image[]", new File([r!.value!], `ref${i + 1}.jpg`, { type: r!.metadata?.type ?? "image/jpeg" })));
  people.forEach((r, i) => fd.append("image[]", new File([r!.value!], `model${i + 1}.${(r!.metadata?.type ?? "").includes("png") ? "png" : "jpg"}`, { type: r!.metadata?.type ?? "image/jpeg" })));
  fd.append("size", "1024x1280");
  fd.append("quality", "high");
  fd.append("output_format", "jpeg");
  fd.append("n", "1");
  const res = await fetch(`${openaiBase()}/v1/images/edits`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: fd,
  });
  const body = (await res.json().catch(() => null)) as { data?: { b64_json?: string }[]; error?: { message?: string; code?: string } } | null;
  if (!res.ok) {
    const msg = body?.error?.message ?? `HTTP ${res.status}`;
    if (res.status === 401) throw new StudioError("מפתח ה-OpenAI לא תקין. בדקי אותו בהגדרות.");
    if (res.status === 429) throw new StudioError("אין מספיק קרדיט בחשבון OpenAI, או שנשלחו יותר מדי בקשות. נסי שוב בעוד דקה.");
    if (body?.error?.code === "moderation_blocked") throw new StudioError("OpenAI סירבו לעבד את התמונה הזו. נסי צילום אחר.");
    throw new StudioError(`שגיאה מ-OpenAI: ${msg}`);
  }
  const b64 = body?.data?.[0]?.b64_json;
  if (!b64) throw new StudioError("OpenAI לא החזירו תמונה. נסי שוב.");
  const bin = Buffer.from(b64, "base64");
  return bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer;
}

/** Hebrew voice note → text, with the shop's OpenAI key. */
export async function transcribe(audio: ArrayBuffer, type: string) {
  const key = await openaiKey();
  if (!key) throw new StudioError("כדי להקליט הנחיות צריך להוסיף מפתח OpenAI בהגדרות.");
  const ext = type.includes("mp4") || type.includes("m4a") || type.includes("aac") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : "webm";
  const fd = new FormData();
  fd.append("model", "gpt-4o-transcribe");
  fd.append("language", "he");
  fd.append("file", new File([audio], `note.${ext}`, { type: type || "audio/webm" }));
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd });
  const body = (await res.json().catch(() => null)) as { text?: string; error?: { message?: string } } | null;
  if (res.status === 401) throw new StudioError("מפתח ה-OpenAI לא תקין, או שאין לו הרשאה לתמלול.");
  if (!res.ok) throw new StudioError(`התמלול לא הצליח: ${body?.error?.message ?? res.status}`);
  return (body?.text ?? "").trim();
}
