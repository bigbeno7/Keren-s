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
  "Preserve the garment exactly as in the photo: identical colour, fabric and texture, pattern, buttons, trims, embroidery, logos, length, sleeve length and silhouette. Do not redesign it, do not add or remove details. No text, no watermark, no logo overlays.";

const PROMPTS = {
  ai_studio: `Turn this snapshot into a professional luxury e-commerce studio photograph of the same garment. Remove every person, hand, arm and body part, the hanger hook held by hand, and the whole background. Show the garment front-facing on an invisible ghost mannequin, centred, filling most of a 4:5 portrait frame, on a seamless warm ivory (#F4EEE5) studio backdrop with soft, even, diffused lighting and a subtle natural shadow beneath. ${KEEP}`,
  ai_model: `Create an elegant, editorial luxury fashion photograph of a woman wearing this exact garment, full length, standing naturally, on a seamless warm ivory (#F4EEE5) studio backdrop with soft diffused lighting, 4:5 portrait frame. The styling must be modest: shoulders, upper arms and elbows covered, hemline well below the knee, nothing sheer and nothing tight. If the garment itself has shorter sleeves or a shorter hem, layer it over a plain fitted ivory long-sleeve high-neck top and a plain straight ankle-length skirt in a matching neutral tone, keeping the garment itself unchanged. Natural, refined look, minimal jewellery. ${KEEP}`,
} as const;
export type AIMode = keyof typeof PROMPTS;

const keyOf = (path: string) => path.replace(/^\/media\//, "");
const toDataUrl = (bytes: ArrayBuffer, type: string) => `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;

/** Background removed → transparent PNG (data URL). */
export async function cutout(path: string) {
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
  return toDataUrl(await res.arrayBuffer(), "image/png");
}

/** The OpenAI key: a Worker secret if set, otherwise the one Keren saved in Settings (D1, never sent to the browser). */
export async function openaiKey() {
  const env = await getEnv();
  const fromEnv = ((env as unknown as Record<string, string | undefined>).OPENAI_API_KEY ?? "").trim();
  if (fromEnv) return fromEnv;
  return (await first<{ value: string }>("SELECT value FROM settings WHERE key = 'openai_key'"))?.value?.trim() ?? "";
}

export class StudioError extends Error {}

/** Image edit with the shop's OpenAI account. Returns a JPEG data URL. */
export async function aiStudio(path: string, mode: AIMode) {
  const key = await openaiKey();
  if (!key) throw new StudioError("כדי להשתמש ב-AI צריך להוסיף מפתח OpenAI בהגדרות.");
  const got = await getPhoto(keyOf(path));
  if (!got?.value) throw new StudioError("התמונה לא נמצאה");
  const fd = new FormData();
  fd.append("model", AI_MODEL);
  fd.append("prompt", PROMPTS[mode]);
  fd.append("image[]", new File([got.value], "photo.jpg", { type: got.metadata?.type ?? "image/jpeg" }));
  fd.append("size", "1024x1280");
  fd.append("quality", "high");
  fd.append("output_format", "jpeg");
  fd.append("n", "1");
  const res = await fetch("https://api.openai.com/v1/images/edits", {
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
  return `data:image/jpeg;base64,${b64}`;
}
