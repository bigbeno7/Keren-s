import "server-only";
import { getEnv } from "./env";
import { newId } from "./db";

const ALLOWED = ["image/jpeg", "image/webp", "image/png"];
const MAX = 8 * 1024 * 1024;

/** Raw bytes straight from the request body (no multipart parsing — cheap on CPU). */
export async function putPhotoBytes(bytes: ArrayBuffer, type: string, kind: "full" | "thumb", baseKey?: string) {
  if (!ALLOWED.includes(type)) throw new Error("סוג קובץ לא נתמך");
  if (!bytes.byteLength) throw new Error("התמונה ריקה");
  if (bytes.byteLength > MAX) throw new Error("התמונה גדולה מדי");
  const env = await getEnv();
  const key = baseKey ?? `p/${newId(14)}`;
  await env.MEDIA.put(kind === "thumb" ? `${key}-t` : key, bytes, { metadata: { type } });
  return `/media/${key}`;
}

export async function getPhoto(key: string) {
  const env = await getEnv();
  return env.MEDIA.getWithMetadata<{ type?: string }>(key, "arrayBuffer");
}

export async function deletePhoto(path: string) {
  const key = path.replace(/^\/media\//, "");
  if (!key.startsWith("p/")) return;
  const env = await getEnv();
  await Promise.all([env.MEDIA.delete(key), env.MEDIA.delete(`${key}-t`)]);
}

/* ───────────── Item videos ─────────────
 * KV values are capped at 25 MiB, so a video is stored in parts (`v/<id>/<n>`) plus a manifest (`v/<id>`).
 * The phone compresses the video before upload (see components/admin/video.ts). */
export const VIDEO_PART = 16 * 1024 * 1024;
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
const VIDEO_MAX_PARTS = 6; // ~96 MB

export interface VideoManifest { parts: number; size: number; type: string; part: number }

export async function putVideoPart(id: string, n: number, bytes: ArrayBuffer) {
  if (!/^[a-z0-9]{10,20}$/.test(id) || n < 0 || n >= VIDEO_MAX_PARTS) throw new Error("bad video part");
  if (!bytes.byteLength || bytes.byteLength > VIDEO_PART) throw new Error("חלק הווידאו לא תקין");
  const env = await getEnv();
  await env.MEDIA.put(`v/${id}/${n}`, bytes);
}

export async function finishVideo(id: string, parts: number, size: number, type: string) {
  if (!/^[a-z0-9]{10,20}$/.test(id) || parts < 1 || parts > VIDEO_MAX_PARTS) throw new Error("bad video");
  if (!VIDEO_TYPES.includes(type)) throw new Error("סוג וידאו לא נתמך");
  const env = await getEnv();
  // Every part must be there before the video is usable.
  const heads = await Promise.all(Array.from({ length: parts }, (_, n) => env.MEDIA.get(`v/${id}/${n}`, "arrayBuffer")));
  const got = heads.reduce((s, b) => s + (b?.byteLength ?? 0), 0);
  if (heads.some((b) => !b) || got !== size) throw new Error("העלאת הווידאו לא הושלמה. נסי שוב.");
  const m: VideoManifest = { parts, size, type, part: VIDEO_PART };
  await env.MEDIA.put(`v/${id}`, JSON.stringify(m));
  return `/media/v/${id}`;
}

export async function getVideoManifest(id: string): Promise<VideoManifest | null> {
  const env = await getEnv();
  return env.MEDIA.get<VideoManifest>(`v/${id}`, "json");
}

export async function getVideoPart(id: string, n: number) {
  const env = await getEnv();
  return env.MEDIA.get(`v/${id}/${n}`, "arrayBuffer");
}

/**
 * Downloads a video from an outside link (e.g. a ChatGPT / fal.media result) and stores it here, in parts,
 * so the site never depends on the outside link. Only https (http only in local development); MP4/MOV/WebM.
 */
export async function importVideoFromUrl(raw: string): Promise<{ path: string; size: number; type: string }> {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { throw new Error("הקישור לא תקין"); }
  const dev = process.env.NODE_ENV === "development";
  if (url.protocol !== "https:" && !(dev && url.protocol === "http:")) throw new Error("צריך קישור שמתחיל ב-https://");
  if (!dev && (/^(localhost|0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname) || url.hostname.endsWith(".local") || url.hostname.includes(":"))) {
    throw new Error("הקישור לא תקין");
  }
  const res = await fetch(url.toString(), { redirect: "follow", headers: { Accept: "video/*" } });
  if (!res.ok || !res.body) throw new Error(`לא הצלחתי להוריד את הסרטון (קוד ${res.status}). ייתכן שהקישור פג תוקף.`);
  const declared = Number(res.headers.get("content-length") || 0);
  if (declared > VIDEO_PART * VIDEO_MAX_PARTS) throw new Error("הסרטון גדול מדי (עד 96MB).");
  const ct = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const fromName = /\.mov(\?|$)/i.test(url.pathname) ? "video/quicktime" : /\.webm(\?|$)/i.test(url.pathname) ? "video/webm" : "video/mp4";
  const type = VIDEO_TYPES.includes(ct) ? ct : fromName;
  if (ct && !VIDEO_TYPES.includes(ct) && ct !== "application/octet-stream" && ct !== "binary/octet-stream") throw new Error("הקישור לא מוביל לקובץ וידאו");

  const id = newId(14);
  const reader = res.body.getReader();
  let buf = new Uint8Array(VIDEO_PART);
  let fill = 0, parts = 0, size = 0;
  const flush = async () => {
    if (!fill) return;
    if (parts >= VIDEO_MAX_PARTS) throw new Error("הסרטון גדול מדי (עד 96MB).");
    await putVideoPart(id, parts++, buf.slice(0, fill).buffer);
    fill = 0;
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    let off = 0;
    while (off < value.length) {
      const n = Math.min(value.length - off, VIDEO_PART - fill);
      buf.set(value.subarray(off, off + n), fill);
      fill += n; off += n; size += n;
      if (fill === VIDEO_PART) { await flush(); buf = new Uint8Array(VIDEO_PART); }
    }
  }
  await flush();
  if (!size) throw new Error("הסרטון ריק");
  // MP4/MOV files carry "ftyp" at byte 4; WebM starts with 1A 45 DF A3.
  const first = new Uint8Array((await getVideoPart(id, 0))!.slice(0, 12));
  const ftyp = String.fromCharCode(...first.slice(4, 8)) === "ftyp";
  const webm = first[0] === 0x1a && first[1] === 0x45 && first[2] === 0xdf && first[3] === 0xa3;
  if (!ftyp && !webm) throw new Error("הקובץ שהורד הוא לא סרטון MP4");
  return { path: await finishVideo(id, parts, size, webm ? "video/webm" : type === "video/webm" ? "video/mp4" : type), size, type };
}
