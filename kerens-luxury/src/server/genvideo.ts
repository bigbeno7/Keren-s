import "server-only";
/**
 * "סרטון על דוגמנית": a short video of an item on a house model, made in the admin.
 * Step 1 (in the browser, through the studio): the garment on the chosen house model, as a still.
 * Step 2 (here): fal image-to-video from that still. fal works in a queue: we submit, then the admin page
 * polls and fal pings /api/gen/hook when done. The finished video is imported as a PREVIEW only:
 * Ben / Keren publish it from the item's media page. The key is the Cloudflare secret FAL_KEY.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "./env";
import { all, first, run, now, newId } from "./db";
import { getItem } from "./repo";
import { getPhoto } from "./media";
import { ConnectError, getModel, importMedia, logConnect } from "./connect";
import { brand } from "@/config/brand";

export const VIDEO_MODEL = "fal-ai/kling-video/v2.5-turbo/pro/image-to-video";
const PER_DAY = 20;

export interface GenJob {
  id: string; item_id: string; model_id: string; start_src: string; endpoint: string; request_id: string; status_url: string; response_url: string;
  status: "running" | "done" | "failed"; phase: string; error: string; asset_id: string; still_asset_id: string; prompt: string; created_at: string; finished_at: string;
}

async function fal() {
  const env = await getEnv();
  const key = (env.FAL_KEY ?? "").trim();
  if (!key) throw new ConnectError("no_fal_key", "כדי ליצור סרטונים צריך להוסיף את מפתח fal ב-Cloudflare (סוד בשם FAL_KEY).", 412);
  // Local tests only: FAL_TEST_BASE points to a stand-in queue.
  const base = (process.env.NODE_ENV === "development" && process.env.FAL_TEST_BASE) || "https://queue.fal.run";
  return { key, base, endpoint: (env.FAL_VIDEO_MODEL ?? "").trim() || VIDEO_MODEL };
}
export async function falReady() { return !!((await getEnv()).FAL_KEY ?? "").trim(); }

const abs = (p: string) => (p.startsWith("/") ? `${brand.siteUrl}${p}` : p);
const hookToken = (key: string, id: string) => createHmac("sha256", key).update(`gen:${id}`).digest("hex").slice(0, 40);
export async function hookOk(id: string, t: string) {
  const { key } = await fal();
  const want = Buffer.from(hookToken(key, id)), got = Buffer.from(String(t));
  return want.length === got.length && timingSafeEqual(want, got);
}

export function videoPrompt(notes = "") {
  const n = notes.replace(/\s+/g, " ").trim().slice(0, 600);
  return `A quiet-luxury fashion film shot. The woman in the image moves slowly and naturally — a gentle turn of the body and a few calm, graceful steps — so the garment's fabric moves and drapes realistically. Soft, natural light; a slow, steady camera; one continuous shot. Keep her face, identity, hair and body exactly as in the image, and keep the garment exactly as it is: the same colour, cut, length, fabric and details. No text, no logos.${n ? ` Direction from the boutique (may be in Hebrew): "${n}".` : ""}`;
}
const NEGATIVE = "face change, different person, distorted face, deformed hands, extra limbs, garment change, colour shift, blur, low quality, text, watermark, logo";

export const listGenJobs = (itemId: string) => all<GenJob>("SELECT * FROM gen_jobs WHERE item_id = ? ORDER BY created_at DESC LIMIT 10", itemId);

/** Submits the video. `still` = the on-model photo was just made: it is also kept as a preview image of the item. */
export async function startVideo(input: { itemId: string; imageSrc: string; modelId: string; notes?: string; seconds?: number; still?: boolean }) {
  const { key, base, endpoint } = await fal();
  const item = await getItem(input.itemId);
  if (!item) throw new ConnectError("item_not_found", "הפריט לא נמצא.", 404);
  const model = input.modelId ? await getModel(input.modelId) : null;
  if (input.modelId && !model) throw new ConnectError("model_not_found", "הדוגמנית לא נמצאה.", 404);
  if (!/^\/media\/p\/[a-z0-9]+$/.test(input.imageSrc)) throw new ConnectError("bad_image", "תמונה לא תקינה.");
  const photo = await getPhoto(input.imageSrc.replace(/^\/media\//, ""));
  if (!photo?.value) throw new ConnectError("bad_image", "התמונה לא נמצאה.");
  const today = await first<{ n: number }>("SELECT COUNT(*) AS n FROM gen_jobs WHERE created_at >= ?", new Date(Date.now() - 86400000).toISOString());
  if ((today?.n ?? 0) >= PER_DAY) throw new ConnectError("daily_limit", `הגעתם למגבלה של ${PER_DAY} סרטונים ביממה. אפשר להמשיך מחר.`, 429);

  const id = `gen_${newId(12)}`;
  let stillId = "";
  if (input.still) {
    const j = await importMedia("admin", {
      item_id: item.id, kind: "image", model_id: model?.id ?? "", ai_generated: true, generator: "KEREN'S studio (OpenAI)", idempotency_key: `${id}-still`,
      note: `תמונה על ${model ? model.name : "דוגמנית"} — נוצרה כפריים הפתיחה של סרטון`,
    }, new Blob([photo.value]).stream());
    stillId = j.asset_id;
  }
  const prompt = videoPrompt(input.notes);
  const hook = `${brand.siteUrl}/api/gen/hook?job=${id}&t=${hookToken(key, id)}`;
  let res: Response;
  try {
    res = await fetch(`${base}/${endpoint}?fal_webhook=${encodeURIComponent(hook)}`, {
      method: "POST",
      headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, image_url: abs(input.imageSrc), duration: input.seconds === 10 ? "10" : "5", negative_prompt: NEGATIVE }),
    });
  } catch (e) {
    throw new ConnectError("fal_unreachable", `fal לא זמין כרגע (${e instanceof Error ? e.message : "network"}). נסי שוב.`, 502);
  }
  const body = (await res.json().catch(() => null)) as { request_id?: string; status_url?: string; response_url?: string; detail?: unknown } | null;
  if (!res.ok || !body?.request_id) {
    const why = res.status === 401 || res.status === 403 ? "מפתח fal לא תקין או בלי קרדיט." : res.status === 404 ? `המודל ${endpoint} לא נמצא ב-fal.` : `fal החזיר שגיאה ${res.status}.`;
    await logConnect("admin", "gen_video", item.id, false, { endpoint, status: res.status, detail: body?.detail ?? null });
    throw new ConnectError("fal_error", why, 502);
  }
  await run(
    "INSERT INTO gen_jobs (id, item_id, model_id, start_src, endpoint, request_id, status_url, response_url, status, phase, still_asset_id, prompt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'running', 'IN_QUEUE', ?, ?, ?)",
    id, item.id, model?.id ?? "", input.imageSrc, endpoint, body.request_id, body.status_url ?? "", body.response_url ?? "", stillId, prompt, now(),
  );
  await logConnect("admin", "gen_video", item.id, true, { job: id, endpoint, model: model?.id ?? null });
  return (await first<GenJob>("SELECT * FROM gen_jobs WHERE id = ?", id))!;
}

const fail = async (j: GenJob, error: string) => {
  await run("UPDATE gen_jobs SET status = 'failed', error = ?, finished_at = ? WHERE id = ? AND status = 'running'", error.slice(0, 500), now(), j.id);
  await logConnect("admin", "gen_video_done", j.item_id, false, { job: j.id, error });
  return (await first<GenJob>("SELECT * FROM gen_jobs WHERE id = ?", j.id))!;
};

/** Asks fal how the job is doing; when it is done, imports the video as a preview. Safe to call again and again. */
export async function advanceVideo(id: string): Promise<GenJob> {
  const j = await first<GenJob>("SELECT * FROM gen_jobs WHERE id = ?", id);
  if (!j) throw new ConnectError("job_not_found", "המשימה לא נמצאה.", 404);
  if (j.status !== "running") return j;
  const { key } = await fal();
  const auth = { Authorization: `Key ${key}` };
  let phase = "";
  try {
    const r = await fetch(j.status_url, { headers: auth });
    const st = (await r.json().catch(() => null)) as { status?: string } | null;
    if (!r.ok && r.status !== 202) return j; // try again on the next poll
    phase = String(st?.status ?? "");
  } catch { return j; }
  if (phase !== "COMPLETED") {
    if (phase && phase !== j.phase) await run("UPDATE gen_jobs SET phase = ? WHERE id = ?", phase, j.id);
    if (Date.now() - Date.parse(j.created_at) > 45 * 60000) return fail(j, "fal לא סיים אחרי 45 דקות.");
    return { ...j, phase: phase || j.phase };
  }
  const r = await fetch(j.response_url, { headers: auth }).catch(() => null);
  const http = r ? r.status : 0;
  const out = (await r?.json().catch(() => null)) as { video?: { url?: string }; detail?: unknown } | null;
  if (!r || !r.ok || !out?.video?.url) {
    const detail = typeof out?.detail === "string" ? out.detail : Array.isArray(out?.detail) ? JSON.stringify(out.detail).slice(0, 200) : `HTTP ${http || "—"}`;
    return fail(j, `fal לא החזיר סרטון: ${detail}`);
  }
  try {
    const model = j.model_id ? await getModel(j.model_id) : null;
    const imp = await importMedia("admin", {
      item_id: j.item_id, kind: "video", url: out.video.url, model_id: j.model_id, ai_generated: true, generator: `fal ${j.endpoint}`, idempotency_key: j.id,
      note: `סרטון AI על ${model ? model.name : "דוגמנית"}, מתוך תמונה על הדוגמנית`,
    });
    if (imp.status === "running") return j; // another call is importing it right now
    if (imp.status === "failed") return fail(j, imp.error || "שמירת הסרטון נכשלה.");
    await run("UPDATE gen_jobs SET status = 'done', phase = 'COMPLETED', asset_id = ?, finished_at = ? WHERE id = ? AND status = 'running'", imp.asset_id, now(), j.id);
    await logConnect("admin", "gen_video_done", j.item_id, true, { job: j.id, asset: imp.asset_id });
  } catch (e) {
    return fail(j, e instanceof Error ? e.message : "שמירת הסרטון נכשלה.");
  }
  return (await first<GenJob>("SELECT * FROM gen_jobs WHERE id = ?", j.id))!;
}
