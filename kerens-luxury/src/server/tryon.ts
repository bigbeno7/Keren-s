import "server-only";
import { all, first, run, now, newId } from "./db";
import { getEnv } from "./env";
import { getPhoto } from "./media";
import { getSettings, getItem, normPhone, type Item } from "./repo";
import { openaiKey, openaiBase, StudioError, MODEST } from "./studio";
import { BAND_PNG_B64 } from "./tryon-band";
import { fitPrompt } from "@/lib/size";
import { todayIL } from "@/lib/rental";

/** Photos and results are kept this long (KV expiry), then deleted automatically. */
export const KEEP_DAYS = 30;
const TTL = KEEP_DAYS * 24 * 3600;
/** Pieces per image. */
export const MAX_PIECES = 2;
/** Per network address per day — against one person cycling phone numbers. */
const PER_IP_DAY = 6;

export interface TryonSession {
  id: string; name: string; phone: string; height: number; usual_size: string; marketing: number;
  photo: string; device: string; created_at: string; last_at: string;
}
export interface TryonImage {
  id: string; session_id: string; phone: string; device: string; ip: string; item_ids: string;
  photo: string; result: string; status: "pending" | "done" | "failed"; error: string; created_at: string;
}

export async function tryonSettings() {
  const s = await getSettings();
  const n = (v: string, d: number) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : d);
  return { on: s.tryon_on === "1", daily: n(s.tryon_daily, 30), perUser: n(s.tryon_per_user, 3) };
}

const cutoff = () => new Date(Date.now() - TTL * 1000).toISOString();

/** Rows older than the keep period go (their KV files already expired). */
async function purge() {
  const c = cutoff();
  await run("DELETE FROM tryon_images WHERE created_at < ?", c);
  await run("DELETE FROM tryon_sessions WHERE last_at < ? AND id NOT IN (SELECT session_id FROM tryon_images)", c);
}

export const getSession = (id: string) => (id ? first<TryonSession>("SELECT * FROM tryon_sessions WHERE id = ?", id) : Promise.resolve(null));

export async function startSession(v: { name: string; phone: string; height: number; usual_size: string; marketing: boolean; device: string }) {
  const phone = normPhone(v.phone);
  const id = newId(24);
  const t = now();
  await run(
    "INSERT INTO tryon_sessions (id, name, phone, height, usual_size, marketing, device, created_at, last_at) VALUES (?,?,?,?,?,?,?,?,?)",
    id, v.name, phone, v.height, v.usual_size, v.marketing ? 1 : 0, v.device, t, t,
  );
  return id;
}

export async function updateSessionDetails(id: string, v: { height: number; usual_size: string }) {
  await run("UPDATE tryon_sessions SET height = ?, usual_size = ?, last_at = ? WHERE id = ?", v.height, v.usual_size, now(), id);
}

/** Images this woman can still make: by her phone and by this device, whichever is used more. */
export async function remainingFor(s: TryonSession, device: string) {
  const { perUser } = await tryonSettings();
  const c = cutoff();
  const used = await first<{ byPhone: number; byDevice: number }>(
    `SELECT (SELECT COUNT(*) FROM tryon_images WHERE phone = ? AND status != 'failed' AND created_at >= ?) AS byPhone,
            (SELECT COUNT(*) FROM tryon_images WHERE device = ? AND device != '' AND status != 'failed' AND created_at >= ?) AS byDevice`,
    s.phone, c, device, c,
  );
  return Math.max(0, perUser - Math.max(used?.byPhone ?? 0, used?.byDevice ?? 0));
}

/** Her uploaded photo (resized in the browser) → KV with the 30-day expiry. */
export async function saveSessionPhoto(s: TryonSession, bytes: ArrayBuffer, type: string) {
  if (!["image/jpeg", "image/webp", "image/png"].includes(type)) throw new StudioError("סוג קובץ לא נתמך");
  if (!bytes.byteLength || bytes.byteLength > 6 * 1024 * 1024) throw new StudioError("התמונה גדולה מדי");
  const env = await getEnv();
  const key = `t/${newId(20)}`;
  await env.MEDIA.put(key, bytes, { metadata: { type }, expirationTtl: TTL });
  await run("UPDATE tryon_sessions SET photo = ?, last_at = ? WHERE id = ?", key, now(), s.id);
  return key;
}

const toFile = async (key: string, name: string) => {
  const got = await getPhoto(key);
  if (!got?.value) return null;
  const type = got.metadata?.type ?? "image/jpeg";
  return new File([got.value], `${name}.${type.includes("png") ? "png" : "jpg"}`, { type });
};

function prompt(s: TryonSession, items: Item[]) {
  const pieces = items.map((it, i) => `reference ${i + 2}: ${[it.designer, it.title].filter(Boolean).join(" ")}${it.color ? `, ${it.color}` : ""}${it.size ? `, size ${it.size}` : ""}. ${fitPrompt(it.size, s.usual_size)}`).join("\n");
  return `Virtual fitting room for a fashion rental boutique. Image 1 is a real customer's own photo. Dress HER in the garment${items.length > 1 ? "s" : ""} shown in the other reference image${items.length > 1 ? "s" : ""}:
${pieces}

Identity and body — the most important rule: the woman in the result is exactly the woman in image 1. Keep her face, facial features, expression, skin tone, hair, height${s.height ? ` (about ${s.height} cm tall)` : ""} and body shape and proportions exactly as they are. Never slim, enlarge, beautify, retouch or reshape her, never change her age or ethnicity, and never swap her for someone else.
Garments: replace only her clothes with the reference garment${items.length > 1 ? "s, worn together as one outfit" : ""}. Keep each garment exactly as photographed — the same cut, length, colour, fabric, pattern, neckline, sleeves and details; do not invent, add or remove anything. Shoes may be simple, elegant and neutral.
${MODEST}
Pose and setting: keep her pose if it shows the outfit well, otherwise a natural standing pose facing the camera. A calm, softly lit plain backdrop in warm cream tones. Photorealistic — a real photograph with true fabric texture and natural skin, not an illustration.
Framing: full length, 4:5 portrait. Her entire figure inside the frame with clear space above her head, and keep the bottom 10% of the picture as plain floor (a caption strip is placed there) — never crop her head or feet.`;
}

/** The KEREN'S strip over the bottom of the image. If the Images service is unavailable the image is kept unbranded. */
async function brand(bytes: ArrayBuffer): Promise<{ bytes: ArrayBuffer; branded: boolean }> {
  try {
    const env = await getEnv();
    if (!env.IMAGES) return { bytes, branded: false };
    const band = Uint8Array.from(Buffer.from(BAND_PNG_B64, "base64"));
    const out = await env.IMAGES.input(new Blob([bytes]).stream())
      .draw(new Blob([band]).stream(), { bottom: 0, left: 0 })
      .output({ format: "image/jpeg", quality: 88 });
    const res = out.response();
    if (!res.ok) throw new Error(`draw ${res.status}`);
    return { bytes: await res.arrayBuffer(), branded: true };
  } catch (e) {
    console.error("tryon brand", e);
    return { bytes, branded: false };
  }
}

export class TryonLimit extends StudioError {}

/** One try-on image. Reserves a slot first (so taps in parallel cannot pass the limits), then calls OpenAI. */
export async function generate(s: TryonSession, itemIds: string[], device: string, ip: string, open = false) {
  const cfg = await tryonSettings();
  if (!cfg.on && !open) throw new TryonLimit("תא המדידה סגור כרגע.");
  if (!s.photo) throw new TryonLimit("קודם מעלים תמונה שלך.");
  const ids = [...new Set(itemIds)].slice(0, MAX_PIECES);
  if (!ids.length) throw new TryonLimit("בחרי פריט אחד או שניים.");
  const items = (await Promise.all(ids.map(getItem))).filter((i): i is Item => !!i && i.status === "published" && i.images.length > 0);
  if (items.length !== ids.length) throw new TryonLimit("אחד הפריטים כבר לא זמין.");
  await purge();
  if ((await remainingFor(s, device)) <= 0) throw new TryonLimit(`ניצלת את ${cfg.perUser} ההדמיות שלך. רוצה לראות את הפריט באמת? קבעי מדידה בשואורום.`);
  const today = todayIL();
  const day = await first<{ all: number; byIp: number }>(
    `SELECT (SELECT COUNT(*) FROM tryon_images WHERE status != 'failed' AND substr(created_at, 1, 10) >= ?) AS "all",
            (SELECT COUNT(*) FROM tryon_images WHERE ip = ? AND ip != '' AND status != 'failed' AND substr(created_at, 1, 10) >= ?) AS byIp`,
    today, ip, today,
  );
  if ((day?.all ?? 0) >= cfg.daily) throw new TryonLimit("תא המדידה עמוס היום. נסי שוב מחר, או קבעי מדידה בשואורום.");
  if ((day?.byIp ?? 0) >= PER_IP_DAY) throw new TryonLimit("הגעת למספר ההדמיות המקסימלי להיום.");

  const id = newId(16);
  await run(
    "INSERT INTO tryon_images (id, session_id, phone, device, ip, item_ids, photo, status, created_at) VALUES (?,?,?,?,?,?,?,'pending',?)",
    id, s.id, s.phone, device, ip, JSON.stringify(items.map((i) => i.id)), s.photo, now(),
  );
  const fail = async (msg: string) => { await run("UPDATE tryon_images SET status = 'failed', error = ? WHERE id = ?", msg.slice(0, 300), id); throw new StudioError(msg); };

  const key = await openaiKey();
  if (!key) return fail("תא המדידה לא מוגדר כרגע.");
  const me = await toFile(s.photo, "customer");
  if (!me) return fail("התמונה שלך כבר לא שמורה. העלי אותה שוב.");
  const garmentOf = async (it: Item, i: number) => {
    for (const src of it.images.slice(0, 3)) {
      const f = await toFile(src.replace(/^\/media\//, ""), `garment${i + 1}`);
      if (f) return f;
    }
    return null;
  };
  const garments = (await Promise.all(items.map(garmentOf))).filter((f): f is File => !!f);
  if (garments.length !== items.length) return fail("תמונת הפריט לא נמצאה.");

  const fd = new FormData();
  fd.append("model", "gpt-image-2");
  fd.append("prompt", prompt(s, items));
  fd.append("image[]", me);
  garments.forEach((g) => fd.append("image[]", g));
  fd.append("size", "1024x1280");
  fd.append("quality", "high");
  fd.append("output_format", "jpeg");
  fd.append("n", "1");
  let res: Response;
  try {
    res = await fetch(`${openaiBase()}/v1/images/edits`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd });
  } catch {
    return fail("החיבור נקטע. נסי שוב (ההדמיה לא נספרה).");
  }
  const body = (await res.json().catch(() => null)) as { data?: { b64_json?: string }[]; error?: { message?: string; code?: string } } | null;
  if (!res.ok) {
    console.error("tryon openai", res.status, body?.error?.message);
    if (body?.error?.code === "moderation_blocked") return fail("לא הצלחנו לעבד את התמונה הזו. נסי תמונה אחרת: את, לבד, בעמידה, מכף רגל ועד ראש (ההדמיה לא נספרה).");
    return fail("ההדמיה לא הצליחה כרגע. נסי שוב בעוד רגע (ההדמיה לא נספרה).");
  }
  const b64 = body?.data?.[0]?.b64_json;
  if (!b64) return fail("ההדמיה לא הצליחה. נסי שוב (ההדמיה לא נספרה).");
  const bin = Buffer.from(b64, "base64");
  const raw = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer;
  const out = await brand(raw);
  const env = await getEnv();
  const rkey = `t/${newId(20)}`;
  await env.MEDIA.put(rkey, out.bytes, { metadata: { type: "image/jpeg", branded: out.branded ? "1" : "0" }, expirationTtl: TTL });
  await run("UPDATE tryon_images SET status = 'done', result = ? WHERE id = ?", rkey, id);
  await run("UPDATE tryon_sessions SET last_at = ? WHERE id = ?", now(), s.id);
  return { id, branded: out.branded };
}

export const sessionImages = (sessionId: string) =>
  all<TryonImage>("SELECT * FROM tryon_images WHERE session_id = ? AND status = 'done' AND created_at >= ? ORDER BY created_at DESC", sessionId, cutoff());
export const getImage = (id: string) => first<TryonImage>("SELECT * FROM tryon_images WHERE id = ?", id);

/** Admin: who used the fitting room, newest first. */
export async function adminList() {
  const c = cutoff();
  const sessions = await all<TryonSession & { images: number }>(
    `SELECT s.*, (SELECT COUNT(*) FROM tryon_images i WHERE i.session_id = s.id AND i.status = 'done') AS images
     FROM tryon_sessions s WHERE s.last_at >= ? ORDER BY s.last_at DESC LIMIT 200`, c,
  );
  const images = await all<TryonImage>("SELECT * FROM tryon_images WHERE status = 'done' AND created_at >= ? ORDER BY created_at DESC", c);
  const today = todayIL();
  const usedToday = images.filter((i) => i.created_at.slice(0, 10) >= today).length;
  return { sessions, images, usedToday };
}
