import "server-only";
/**
 * KEREN'S Media Connect: a narrow, separate door for ChatGPT and Claude.
 *
 * What a connected client can do: read the collection (items, their source photos, the house models),
 * import an image or a video for an item by its KR- number, and follow the import. Everything imported is
 * saved as a PREVIEW. Publishing, rejecting, deleting, prices and customers stay in the admin app only.
 *
 * Keys: Cloudflare secrets CONNECT_KEY_CHATGPT / CONNECT_KEY_CLAUDE (never in the repo). The key decides
 * who the caller is; every call is written to connect_log.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "./env";
import { all, first, run, now, newId } from "./db";
import { getItem, listAllItems, setItemVideo, type Item } from "./repo";
import { VIDEO_PART, putVideoPart, finishVideo, getVideoPart } from "./media";
import { brand } from "@/config/brand";

export type Actor = "chatgpt" | "claude";
export type Origin = Actor | "drive" | "admin";
export const ACTOR_HE: Record<string, string> = { chatgpt: "ChatGPT", claude: "Claude", drive: "Google Drive", admin: "ניהול", unknown: "לא מזוהה" };

export class ConnectError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}

/* ───────────── Limits ───────────── */
export const LIMITS = {
  videoBytes: VIDEO_PART * 6, // 96 MB
  imageBytes: 20 * 1024 * 1024,
  requestsPerMinute: 120,
  importsPerHour: 60,
  redirects: 5,
  downloadSeconds: 150,
} as const;
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/* ───────────── Auth ───────────── */
const digest = (s: string) => createHash("sha256").update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/** Who is calling: the key in "Authorization: Bearer", "X-Api-Key", or (for clients that cannot send headers) the URL. */
export async function authenticate(req: Request, urlKey = ""): Promise<Actor | null> {
  const env = await getEnv();
  const h = req.headers.get("authorization") ?? "";
  const key = (/^Bearer\s+(.+)$/i.exec(h)?.[1] ?? req.headers.get("x-api-key") ?? urlKey).trim();
  if (key.length < 32) return null;
  const keys: [Actor, string | undefined][] = [["chatgpt", env.CONNECT_KEY_CHATGPT], ["claude", env.CONNECT_KEY_CLAUDE]];
  for (const [actor, k] of keys) if (k && k.length >= 32 && same(key, k)) return actor;
  return null;
}

export async function connectStatus() {
  const env = await getEnv();
  const ok = (k?: string) => !!k && k.length >= 32;
  return { chatgpt: ok(env.CONNECT_KEY_CHATGPT), claude: ok(env.CONNECT_KEY_CLAUDE), allowedHosts: env.CONNECT_ALLOWED_HOSTS ?? "" };
}

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

/** Too many calls in a minute (or imports in an hour) from one client → 429. */
export async function rateLimit(actor: Actor, importing = false) {
  const r = await first<{ n: number }>("SELECT COUNT(*) AS n FROM connect_log WHERE actor = ? AND at > ?", actor, ago(60_000));
  if ((r?.n ?? 0) >= LIMITS.requestsPerMinute) throw new ConnectError("rate_limited", "Too many requests. Wait a minute and try again.", 429);
  if (importing) {
    const j = await first<{ n: number }>("SELECT COUNT(*) AS n FROM media_jobs WHERE origin = ? AND created_at > ?", actor, ago(3_600_000));
    if ((j?.n ?? 0) >= LIMITS.importsPerHour) throw new ConnectError("rate_limited", "Import limit reached for this hour.", 429);
  }
}

/** Failed sign-ins are logged too, but at most 100 an hour (so a flood cannot fill the log). */
export async function logFailedAuth(ip: string, path: string) {
  const r = await first<{ n: number }>("SELECT COUNT(*) AS n FROM connect_log WHERE actor = 'unknown' AND at > ?", ago(3_600_000));
  if ((r?.n ?? 0) < 100) await logConnect("unknown", "auth_failed", "", false, path, ip);
}

export async function logConnect(actor: string, action: string, itemId: string, ok: boolean, detail: unknown, ip = "") {
  const d = typeof detail === "string" ? detail : JSON.stringify(detail ?? "");
  await run(
    "INSERT INTO connect_log (id, at, actor, action, item_id, ok, detail, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    newId(14), now(), actor, action, itemId, ok ? 1 : 0, d.slice(0, 2000), ip.slice(0, 64),
  );
}

export interface LogRow { id: string; at: string; actor: string; action: string; item_id: string; ok: number; detail: string; ip: string }
export const listLog = (limit = 100) => all<LogRow>("SELECT * FROM connect_log ORDER BY at DESC LIMIT ?", limit);

/* ───────────── Ids ───────────── */
export const siteId = (id: string) => `KR-${id.toUpperCase()}`;
/** "KR-CPYXZ22B" / "kr-cpyxz22b" / "cpyxz22b" → "cpyxz22b". */
export function parseItemId(x: unknown): string {
  const m = /^(?:KR-)?([A-Za-z0-9]{4,20})$/i.exec(String(x ?? "").trim());
  if (!m) throw new ConnectError("bad_item_id", "item_id must look like KR-XXXXXXXX.");
  return m[1].toLowerCase();
}
const abs = (p: string) => (p && p.startsWith("/") ? `${brand.siteUrl}${p}` : p);

/* ───────────── House models ───────────── */
export interface HouseModel { id: string; name: string; name_en: string; registry: string; face: string; body: string; refs: string[]; notes: string; active: boolean; created_at: string; updated_at: string }
type ModelRow = Omit<HouseModel, "refs" | "active"> & { refs: string; active: number };
const toModel = (r: ModelRow): HouseModel => ({ ...r, refs: arr(r.refs), active: r.active === 1 });
function arr(s: string): string[] { try { const v = JSON.parse(s); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } }

export async function listModels(activeOnly = false) {
  const rows = await all<ModelRow>(`SELECT * FROM house_models ${activeOnly ? "WHERE active = 1" : ""} ORDER BY active DESC, (registry LIKE '%"role":"cover_model"%') DESC, (registry != '') DESC, created_at, name`);
  return rows.map(toModel);
}
export async function getModel(id: string) {
  const r = await first<ModelRow>("SELECT * FROM house_models WHERE id = ?", String(id).trim().toUpperCase());
  return r ? toModel(r) : null;
}
const photoPath = (x: unknown) => (typeof x === "string" && /^\/media\/p\/[a-z0-9]+$/.test(x) ? x : "");
export async function saveModel(id: string | null, input: { name: string; face: string; body: string; refs: string[]; notes: string; active: boolean }) {
  if (id && /^KR-HM-/.test(id)) throw new ConnectError("registry_model", "דוגמנית מספריית הבית נשמרת מהרישום הרשמי בלבד; השם ותמונות העוגן שלה נעולים.");
  const name = input.name.trim().slice(0, 60);
  if (!name) throw new ConnectError("bad_model", "צריך שם לדוגמנית");
  const refs = input.refs.map(photoPath).filter(Boolean).slice(0, 24);
  const vals = [name, photoPath(input.face), photoPath(input.body), JSON.stringify(refs), input.notes.trim().slice(0, 2000), input.active ? 1 : 0];
  if (id) {
    await run("UPDATE house_models SET name=?, face=?, body=?, refs=?, notes=?, active=?, updated_at=? WHERE id=?", ...vals, now(), id);
    return id;
  }
  const newModelId = `HM-${newId(6).toUpperCase()}`;
  await run("INSERT INTO house_models (id, name, face, body, refs, notes, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", newModelId, ...vals, now(), now());
  return newModelId;
}

/* ───────────── Media assets ───────────── */
export type AssetStatus = "preview" | "approved" | "rejected";
export interface MediaAsset {
  id: string; item_id: string; kind: "image" | "video"; src: string; poster: string; w: number; h: number; bytes: number;
  sha256: string; mime: string; model_id: string; status: AssetStatus; origin: string; source_url: string;
  ai_generated: number; generator: string; note: string; created_at: string; updated_at: string; decided_at: string;
}
export const listAssets = (itemId: string) => all<MediaAsset>("SELECT * FROM media_assets WHERE item_id = ? ORDER BY created_at DESC", itemId);
export const getAsset = (id: string) => first<MediaAsset>("SELECT * FROM media_assets WHERE id = ?", id);
export async function pendingCounts() {
  const rows = await all<{ item_id: string; n: number }>("SELECT item_id, COUNT(*) AS n FROM media_assets WHERE status = 'preview' GROUP BY item_id");
  return Object.fromEntries(rows.map((r) => [r.item_id, r.n])) as Record<string, number>;
}
/** On the site right now (in the gallery, or the published video). */
export function onSite(a: Pick<MediaAsset, "kind" | "src">, it: Item) {
  return a.kind === "image" ? it.images.includes(a.src) : !!it.video?.published && it.video.src === a.src;
}

/* ───────────── Safe links ───────────── */
function hostAllowed(host: string, list: string) {
  const rules = list.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!rules.length) return true;
  return rules.some((r) => (r.startsWith("*.") ? host.endsWith(r.slice(1)) : host === r));
}

/**
 * Only plain public https links: no IP addresses, no internal names, no passwords in the link, no other ports,
 * not our own site. (In Cloudflare the fetch can also only reach the public internet.)
 */
export async function checkImportUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(String(raw ?? "").trim()); } catch { throw new ConnectError("bad_url", "The url is not a valid link."); }
  const dev = process.env.NODE_ENV === "development";
  const host = u.hostname.toLowerCase();
  if (dev && u.protocol === "http:" && host === "localhost") return u; // local tests only
  if (u.protocol !== "https:") throw new ConnectError("unsafe_url", "Only https:// links can be imported.");
  if (u.username || u.password) throw new ConnectError("unsafe_url", "Links with a user name or password are not accepted.");
  if (u.port && u.port !== "443") throw new ConnectError("unsafe_url", "Only the standard https port is accepted.");
  if (/^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[")) throw new ConnectError("unsafe_url", "IP-address links are not accepted; use the file's normal https link.");
  if (!host.includes(".") || /(^|\.)(localhost|local|internal|intranet|lan|home|corp)$/.test(host)) throw new ConnectError("unsafe_url", "Internal addresses are not accepted.");
  const self = new URL(brand.siteUrl).hostname.replace(/^www\./, "");
  if (host === self || host.endsWith(`.${self}`) || host.endsWith(".workers.dev")) throw new ConnectError("unsafe_url", "Links to this site itself are not imported.");
  const env = await getEnv();
  if (!hostAllowed(host, env.CONNECT_ALLOWED_HOSTS ?? "")) throw new ConnectError("host_not_allowed", `Imports from ${host} are not allowed.`);
  return u;
}

/** Follows redirects by hand so every hop is checked again. */
export async function safeFetch(start: URL, accept: string): Promise<Response> {
  let url = start;
  for (let hop = 0; hop <= LIMITS.redirects; hop++) {
    let res: Response;
    try {
      res = await fetch(url.toString(), { redirect: "manual", headers: { Accept: accept, "User-Agent": "KERENS-MediaConnect/1.0" }, signal: AbortSignal.timeout(LIMITS.downloadSeconds * 1000) });
    } catch (e) {
      throw new ConnectError("download_failed", `Could not reach ${url.hostname} (${e instanceof Error ? e.message : "network error"}).`, 502);
    }
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get("location");
      if (!loc) break;
      url = await checkImportUrl(new URL(loc, url).toString());
      continue;
    }
    if (!res.ok || !res.body) throw new ConnectError("download_failed", `The link answered ${res.status}. It may have expired.`, 502);
    return res;
  }
  throw new ConnectError("download_failed", "Too many redirects.", 502);
}

/* ───────────── File checks ───────────── */
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const tag = (b: Uint8Array, i: number, n = 4) => String.fromCharCode(...b.subarray(i, i + n));

export function sniffImage(b: Uint8Array): { mime: string; w: number; h: number } | null {
  if (b.length > 24 && b[0] === 0x89 && tag(b, 1, 3) === "PNG") return { mime: "image/png", w: u32(b, 16), h: u32(b, 20) };
  if (b.length > 30 && tag(b, 0) === "RIFF" && tag(b, 8) === "WEBP") {
    const t = tag(b, 12);
    if (t === "VP8 ") return { mime: "image/webp", w: u16le(b, 26) & 0x3fff, h: u16le(b, 28) & 0x3fff };
    if (t === "VP8L") { const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { mime: "image/webp", w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 }; }
    if (t === "VP8X") return { mime: "image/webp", w: (b[24] | (b[25] << 8) | (b[26] << 16)) + 1, h: (b[27] | (b[28] << 8) | (b[29] << 16)) + 1 };
    return { mime: "image/webp", w: 0, h: 0 };
  }
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { mime: "image/jpeg", h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
    return { mime: "image/jpeg", w: 0, h: 0 };
  }
  return null;
}

export function sniffVideo(b: Uint8Array): string | null {
  if (b.length >= 12 && tag(b, 4) === "ftyp") return tag(b, 8) === "qt  " ? "video/quicktime" : "video/mp4";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "video/webm";
  return null;
}

/** Width × height of the video track, from the MP4 "tkhd" box (rotation respected). */
export function mp4Size(b: Uint8Array): { w: number; h: number } | null {
  for (let i = 4; i + 92 < b.length; i++) {
    if (b[i] !== 0x74 || tag(b, i) !== "tkhd") continue;
    let p = i + 4;
    const v1 = b[p] === 1;
    p += 4 + (v1 ? 32 : 20) + 16;
    const a = u32(b, p) | 0, bb = u32(b, p + 4) | 0;
    const w = Math.round(u32(b, p + 36) / 65536), h = Math.round(u32(b, p + 40) / 65536);
    if (w > 0 && h > 0) return a === 0 && Math.abs(bb) === 0x10000 ? { w: h, h: w } : { w, h };
  }
  return null;
}

/* ───────────── Storing ───────────── */
export type Stored = { src: string; bytes: number; sha256: string; mime: string; w: number; h: number; drop: () => Promise<void> };

async function readCapped(body: ReadableStream<Uint8Array>, max: number, onChunk: (c: Uint8Array) => Promise<void> | void) {
  const reader = body.getReader();
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel().catch(() => {}); throw new ConnectError("too_large", `The file is larger than ${Math.round(max / 1048576)} MB.`, 413); }
    await onChunk(value);
  }
  if (!size) throw new ConnectError("empty_file", "The file is empty.");
  return size;
}

async function storeVideo(body: ReadableStream<Uint8Array>): Promise<Stored> {
  const env = await getEnv();
  const id = newId(14);
  const hash = createHash("sha256");
  let buf = new Uint8Array(VIDEO_PART), fill = 0, parts = 0;
  let head: Uint8Array | null = null;
  const flush = async () => {
    if (!fill) return;
    const chunk = buf.slice(0, fill);
    if (!parts) head = chunk.slice(0, Math.min(chunk.length, 4 << 20));
    await putVideoPart(id, parts++, chunk.buffer);
    fill = 0;
  };
  const drop = async () => { await Promise.all([env.MEDIA.delete(`v/${id}`), ...Array.from({ length: Math.max(parts, 6) }, (_, n) => env.MEDIA.delete(`v/${id}/${n}`))]); };
  try {
    const size = await readCapped(body, LIMITS.videoBytes, async (value) => {
      hash.update(value);
      let off = 0;
      while (off < value.length) {
        const n = Math.min(value.length - off, VIDEO_PART - fill);
        buf.set(value.subarray(off, off + n), fill);
        fill += n; off += n;
        if (fill === VIDEO_PART) { await flush(); buf = new Uint8Array(VIDEO_PART); }
      }
    });
    const tail = fill ? buf.slice(Math.max(0, fill - (4 << 20)), fill) : new Uint8Array((await getVideoPart(id, parts - 1))!).slice(-(4 << 20));
    await flush();
    const mime = sniffVideo(head!);
    if (!mime) throw new ConnectError("not_a_video", "The file is not an MP4 / MOV / WebM video.", 415);
    const dims = mime === "video/webm" ? null : mp4Size(head!) ?? mp4Size(tail);
    const src = await finishVideo(id, parts, size, mime);
    return { src, bytes: size, sha256: hash.digest("hex"), mime, w: dims?.w ?? 0, h: dims?.h ?? 0, drop };
  } catch (e) {
    await drop().catch(() => {});
    throw e;
  }
}

async function storeImage(body: ReadableStream<Uint8Array>): Promise<Stored> {
  const chunks: Uint8Array[] = [];
  const size = await readCapped(body, LIMITS.imageBytes, (c) => { chunks.push(c); });
  const bytes = new Uint8Array(size);
  let o = 0;
  for (const c of chunks) { bytes.set(c, o); o += c.length; }
  return storeImageBytes(bytes);
}

/** Keeps an image byte for byte in KV (p/<id>), with a 640px copy for lists. */
export async function storeImageBytes(bytes: Uint8Array<ArrayBuffer>): Promise<Stored> {
  const env = await getEnv();
  const size = bytes.length;
  if (!size) throw new ConnectError("empty_file", "The file is empty.");
  if (size > LIMITS.imageBytes) throw new ConnectError("too_large", `The file is larger than ${Math.round(LIMITS.imageBytes / 1048576)} MB.`, 413);
  const info = sniffImage(bytes);
  if (!info) throw new ConnectError("not_an_image", "The file is not a JPEG / PNG / WebP image.", 415);
  const key = `p/${newId(14)}`;
  // The original is kept byte for byte; a 640px copy for lists and thumbnails is made by Cloudflare Images.
  await env.MEDIA.put(key, bytes, { metadata: { type: info.mime } });
  let thumb: ArrayBuffer | null = null;
  try {
    if (!env.IMAGES) throw new Error("no images binding");
    const out = await env.IMAGES.input(new Blob([bytes]).stream()).transform({ width: 640 }).output({ format: "image/jpeg", quality: 82 });
    thumb = await out.response().arrayBuffer();
  } catch { /* no resizer here (local dev): the original also serves as the small copy */ }
  await env.MEDIA.put(`${key}-t`, thumb ?? bytes, { metadata: { type: thumb ? "image/jpeg" : info.mime } });
  return {
    src: `/media/${key}`, bytes: size, sha256: createHash("sha256").update(bytes).digest("hex"), mime: info.mime, w: info.w, h: info.h,
    drop: async () => { await Promise.all([env.MEDIA.delete(key), env.MEDIA.delete(`${key}-t`)]); },
  };
}

/* ───────────── Imports ───────────── */
export interface ImportInput {
  item_id?: unknown; kind?: unknown; url?: unknown; model_id?: unknown; note?: unknown; generator?: unknown;
  ai_generated?: unknown; idempotency_key?: unknown;
}
export interface Job { id: string; item_id: string; kind: string; source_url: string; model_id: string; origin: string; idem_key: string; status: "running" | "done" | "duplicate" | "failed"; error: string; asset_id: string; created_at: string; finished_at: string }
export const getJob = (id: string) => first<Job>("SELECT * FROM media_jobs WHERE id = ?", id);
export const listJobs = (itemId?: string, limit = 50) =>
  itemId ? all<Job>("SELECT * FROM media_jobs WHERE item_id = ? ORDER BY created_at DESC LIMIT ?", itemId, limit) : all<Job>("SELECT * FROM media_jobs ORDER BY created_at DESC LIMIT ?", limit);

const str = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");

/**
 * Import one image or video for an item, from a link (`url`) or from bytes sent in the request (`body`).
 * Always ends as a preview. Duplicates (same link, same key, or same file bytes) point to the existing media.
 */
export async function importMedia(origin: Origin, input: ImportInput, body?: ReadableStream<Uint8Array> | null): Promise<Job> {
  const itemId = parseItemId(input.item_id);
  const kind = input.kind === "image" || input.kind === "video" ? input.kind : null;
  if (!kind) throw new ConnectError("bad_kind", 'kind must be "image" or "video".');
  const item = await getItem(itemId);
  if (!item) throw new ConnectError("item_not_found", `No item ${siteId(itemId)}.`, 404);
  const modelRaw = str(input.model_id, 20) || item.house_model || "";
  const model = modelRaw ? await getModel(modelRaw) : null;
  if (modelRaw && !model) throw new ConnectError("model_not_found", `No house model ${modelRaw}.`, 404);
  const idem = str(input.idempotency_key, 100);
  const rawUrl = str(input.url, 2000);
  if (!body && !rawUrl) throw new ConnectError("no_source", "Send url (a direct https link to the file).");
  const url = body ? null : await checkImportUrl(rawUrl);

  if (idem) {
    const prev = await first<Job>("SELECT * FROM media_jobs WHERE origin = ? AND idem_key = ? AND status != 'failed' ORDER BY created_at DESC", origin, idem);
    if (prev) return prev;
  }
  const job: Job = { id: `job_${newId(12)}`, item_id: itemId, kind, source_url: url?.toString() ?? "", model_id: model?.id ?? "", origin, idem_key: idem, status: "running", error: "", asset_id: "", created_at: now(), finished_at: "" };
  const finish = async (status: Job["status"], assetId = "", error = "") => {
    Object.assign(job, { status, asset_id: assetId, error, finished_at: now() });
    await run("UPDATE media_jobs SET status=?, asset_id=?, error=?, finished_at=? WHERE id=?", status, assetId, error, job.finished_at, job.id);
    return job;
  };
  await run(
    "INSERT INTO media_jobs (id, item_id, kind, source_url, model_id, origin, idem_key, status, error, asset_id, created_at, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'running', '', '', ?, '')",
    job.id, itemId, kind, job.source_url, job.model_id, origin, idem, job.created_at,
  );

  // Same link already imported for this item: nothing to download.
  if (url) {
    const dup = await first<{ id: string }>("SELECT id FROM media_assets WHERE item_id = ? AND kind = ? AND source_url = ? AND status != 'rejected'", itemId, kind, url.toString());
    if (dup) return finish("duplicate", dup.id);
  }
  try {
    const stream = body ?? (await safeFetch(url!, kind === "video" ? "video/*,application/octet-stream" : "image/*")).body!;
    const stored = kind === "video" ? await storeVideo(stream) : await storeImage(stream);
    // Same bytes already on this item (a set may share a look across its pieces, so other items are fine).
    const twin = await first<{ id: string }>("SELECT id FROM media_assets WHERE item_id = ? AND sha256 = ? AND status != 'rejected'", itemId, stored.sha256);
    if (twin) { await stored.drop().catch(() => {}); return finish("duplicate", twin.id); }
    const assetId = `med_${newId(12)}`;
    const ai = input.ai_generated === false ? 0 : 1;
    await run(
      `INSERT INTO media_assets (id, item_id, kind, src, poster, w, h, bytes, sha256, mime, model_id, status, origin, source_url, ai_generated, generator, note, created_at, updated_at, decided_at)
       VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, 'preview', ?, ?, ?, ?, ?, ?, ?, '')`,
      assetId, itemId, kind, stored.src, stored.w, stored.h, stored.bytes, stored.sha256, stored.mime, job.model_id, origin, job.source_url, ai, str(input.generator, 80), str(input.note, 2000), now(), now(),
    );
    return finish("done", assetId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Import failed.";
    await finish("failed", "", msg);
    if (e instanceof ConnectError) throw Object.assign(e, { job });
    throw Object.assign(new ConnectError("import_failed", msg, 500), { job });
  }
}

/* ───────────── Preview links ───────────── */
async function previewSecret() {
  const env = await getEnv();
  const k = [env.CONNECT_KEY_CHATGPT, env.CONNECT_KEY_CLAUDE].filter((x) => x && x.length >= 32).join("|");
  return k ? createHmac("sha256", k).update("kerens-preview-v1").digest() : null;
}
const PREVIEW_DAYS = 14;
/** A link that shows the item page with this (unpublished) media, for 14 days, without signing in. */
export async function previewUrl(a: Pick<MediaAsset, "id" | "item_id">) {
  const base = `${brand.siteUrl}/product/item-${a.item_id}?media=${a.id}`;
  const secret = await previewSecret();
  if (!secret) return base;
  const exp = Math.floor(Date.now() / 1000) + PREVIEW_DAYS * 86400;
  const sig = createHmac("sha256", secret).update(`${a.id}.${exp}`).digest("base64url").slice(0, 32);
  return `${base}&t=${exp}.${sig}`;
}
export async function previewTokenOk(assetId: string, t: string) {
  const m = /^(\d{10})\.([A-Za-z0-9_-]{32})$/.exec(t);
  if (!m || Number(m[1]) < Date.now() / 1000) return false;
  const secret = await previewSecret();
  if (!secret) return false;
  const want = createHmac("sha256", secret).update(`${assetId}.${m[1]}`).digest("base64url").slice(0, 32);
  return same(want, m[2]);
}

/* ───────────── Admin decisions (admin app only, never the API) ───────────── */
export async function approveAsset(id: string) {
  const a = await getAsset(id);
  if (!a) throw new ConnectError("not_found", "המדיה לא נמצאה");
  const item = await getItem(a.item_id);
  if (!item) throw new ConnectError("not_found", "הפריט לא נמצא");
  if (a.kind === "image") {
    if (!item.images.includes(a.src)) await run("UPDATE items SET images = ?, updated_at = ? WHERE id = ?", JSON.stringify([...item.images, a.src]), now(), item.id);
  } else {
    await setItemVideo(item.id, { src: a.src, poster: a.poster, w: a.w, h: a.h, published: true, source: a.origin });
  }
  await run("UPDATE media_assets SET status = 'approved', decided_at = ?, updated_at = ? WHERE id = ?", now(), now(), id);
  await logConnect("admin", "approve_publish", a.item_id, true, { asset: id, kind: a.kind });
  return a;
}
export async function rejectAsset(id: string) {
  const a = await getAsset(id);
  if (!a) throw new ConnectError("not_found", "המדיה לא נמצאה");
  if (a.status !== "preview") throw new ConnectError("bad_state", "אפשר לדחות רק מדיה שממתינה לאישור");
  await run("UPDATE media_assets SET status = 'rejected', decided_at = ?, updated_at = ? WHERE id = ?", now(), now(), id);
  await logConnect("admin", "reject", a.item_id, true, { asset: id, kind: a.kind });
}
/** Still frame and size for an imported video (made in the admin's browser). */
export async function setAssetPoster(id: string, poster: string, w: number, h: number) {
  const p = photoPath(poster);
  if (!p) throw new ConnectError("bad_poster", "bad poster");
  const n = (x: number) => Math.max(0, Math.min(8000, Math.round(x || 0)));
  await run("UPDATE media_assets SET poster = ?, w = CASE WHEN w > 0 THEN w ELSE ? END, h = CASE WHEN h > 0 THEN h ELSE ? END, updated_at = ? WHERE id = ?", p, n(w), n(h), now(), id);
}
/** Which house model is in a photo / video of the item (gallery media get a record when first tagged). */
export async function setMediaModel(itemId: string, kind: "image" | "video", src: string, modelId: string) {
  if (modelId && !(await getModel(modelId))) throw new ConnectError("model_not_found", "הדוגמנית לא נמצאה");
  const ok = kind === "image" ? /^\/media\/p\/[a-z0-9]+$|^\/images\//.test(src) : /^\/media\/v\/[a-z0-9]+$/.test(src);
  if (!ok) throw new ConnectError("bad_src", "bad media");
  const hit = await first<{ id: string }>("SELECT id FROM media_assets WHERE src = ?", src);
  if (hit) await run("UPDATE media_assets SET model_id = ?, updated_at = ? WHERE id = ?", modelId, now(), hit.id);
  else
    await run(
      `INSERT INTO media_assets (id, item_id, kind, src, model_id, status, origin, ai_generated, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'approved', 'admin', -1, ?, ?)`,
      `med_${newId(12)}`, itemId, kind, src, modelId, now(), now(),
    );
  await logConnect("admin", "tag_model", itemId, true, { src, model: modelId });
}
export async function setItemHouseModel(itemId: string, modelId: string) {
  if (modelId && !(await getModel(modelId))) throw new ConnectError("model_not_found", "הדוגמנית לא נמצאה");
  await run("UPDATE items SET house_model = ?, updated_at = ? WHERE id = ?", modelId, now(), itemId);
  await logConnect("admin", "choose_model", itemId, true, { model: modelId });
}

/* ───────────── What the API shows ───────────── */
export async function assetView(a: MediaAsset, item?: Item | null) {
  return {
    id: a.id, item_id: siteId(a.item_id), kind: a.kind, status: a.status, on_site: item ? onSite(a, item) : undefined,
    url: abs(a.src), poster_url: a.poster ? abs(a.poster) : null, width: a.w || null, height: a.h || null, bytes: a.bytes || null,
    sha256: a.sha256 || null, mime: a.mime || null, model_id: a.model_id || null, origin: a.origin, generator: a.generator || null,
    ai_generated: a.ai_generated === 1 ? true : a.ai_generated === 0 ? false : null, created_at: a.created_at,
    preview_url: a.status === "preview" ? await previewUrl(a) : null,
  };
}
export async function jobView(j: Job) {
  const a = j.asset_id ? await getAsset(j.asset_id) : null;
  return {
    job_id: j.id, status: j.status, item_id: j.item_id ? siteId(j.item_id) : null, kind: j.kind, source_url: j.source_url || null,
    model_id: j.model_id || null, error: j.error || null, created_at: j.created_at, finished_at: j.finished_at || null,
    ...(j.status === "duplicate" ? { duplicate_of: j.asset_id } : {}),
    asset: a ? await assetView(a, await getItem(a.item_id)) : null,
    next: j.status === "done" ? "Saved as a preview. Send the preview_url to Ben / Keren for approval; only they can publish." : j.status === "duplicate" ? "This file was already imported; the existing media is returned." : null,
  };
}
export function modelView(m: HouseModel) {
  return { id: m.id, name: m.name, notes: m.notes, active: m.active, face_url: m.face ? abs(m.face) : null, body_url: m.body ? abs(m.body) : null, reference_urls: m.refs.map(abs) };
}
export function itemSummary(it: Item, pending = 0) {
  return {
    id: siteId(it.id), title: it.title, designer: it.designer, category: it.category, size: it.size, color: it.color, status: it.status,
    url: it.status === "published" ? `${brand.siteUrl}/product/item-${it.id}` : null, house_model: it.house_model || null,
    photos: it.images.length, has_video: !!it.video?.published, pending_media: pending,
  };
}
export async function itemDetail(it: Item) {
  const assets = await listAssets(it.id);
  const modelOf = (src: string) => assets.find((a) => a.src === src)?.model_id || null;
  return {
    ...itemSummary(it, assets.filter((a) => a.status === "preview").length),
    description: it.description, condition: it.condition,
    photos: it.images.map((src, i) => ({ position: i + 1, url: abs(src), model_id: modelOf(src) })),
    reference_photos: it.info_images.map((src) => ({ url: abs(src), note: "label / detail photo (not shown on the site)" })),
    video: it.video?.published ? { url: abs(it.video.src), poster_url: it.video.poster ? abs(it.video.poster) : null, width: it.video.w, height: it.video.h, model_id: modelOf(it.video.src) } : null,
    media: await Promise.all(assets.map((a) => assetView(a, it))),
  };
}
export async function listItemSummaries(status: string) {
  const [items, pending] = await Promise.all([listAllItems(), pendingCounts()]);
  const pick = status === "all" ? items.filter((i) => i.status !== "archived") : items.filter((i) => i.status === (status || "published"));
  return pick.map((i) => itemSummary(i, pending[i.id] ?? 0));
}
