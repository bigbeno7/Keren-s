import { getEnv } from "@/server/env";

/** The home-film videos (files in public/videos). Served through here because Safari on phones plays a
 *  video only when the server answers byte ranges with 206, and the static-file layer answers 200. */
const FILES = new Set(["show-teaser.mp4", "show-teaser-tall.mp4", "show-film.mp4"]);
const CACHE = "public, max-age=86400";

async function source(req: Request, name: string, range: string | null): Promise<Response> {
  const url = new URL(`/videos/${name}`, req.url);
  const init = range ? { headers: { Range: range } } : undefined;
  let assets: Fetcher | undefined;
  try { assets = (await getEnv()).ASSETS; } catch { assets = undefined; }
  const res = assets ? await assets.fetch(url, init) : null;
  return res && res.status !== 404 ? res : fetch(url, init); // `next dev` has no built assets
}

export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!FILES.has(name)) return new Response("Not found", { status: 404 });
  const range = req.headers.get("range");
  const res = await source(req, name, range);
  if (!res.ok) return new Response("Not found", { status: 404 });
  const head = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": CACHE };
  if (res.status === 206) {
    const h = new Headers(res.headers);
    Object.entries(head).forEach(([k, v]) => h.set(k, v));
    return new Response(res.body, { status: 206, headers: h });
  }
  const m = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  if (!m || (!m[1] && !m[2])) {
    const h = new Headers(head);
    const len = res.headers.get("content-length");
    if (len) h.set("Content-Length", len);
    return new Response(res.body, { headers: h });
  }
  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  let start: number, end: number;
  if (m[1]) { start = Number(m[1]); end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1; }
  else { start = Math.max(0, size - Number(m[2])); end = size - 1; }
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...head, "Content-Range": `bytes */${size}` } });
  const body = buf.slice(start, end + 1);
  return new Response(body, { status: 206, headers: { ...head, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(body.byteLength) } });
}
