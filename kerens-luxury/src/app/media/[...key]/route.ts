import { getPhoto, getVideoManifest, getVideoPart } from "@/server/media";

const LONG = "public, max-age=31536000, immutable";

/** Serves photos uploaded from the admin app. `?w=` ≤ 828 → the 640px thumbnail. Videos: `/media/v/<id>`. */
export async function GET(req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const base = key.join("/");
  const vid = /^v\/([a-z0-9]+)$/.exec(base);
  if (vid) return video(req, vid[1]);
  if (!/^p\/[a-z0-9]+$/.test(base)) return new Response("Not found", { status: 404 });
  const w = Number(new URL(req.url).searchParams.get("w") || 0);
  let got = w && w <= 828 ? await getPhoto(`${base}-t`) : null;
  if (!got?.value) got = await getPhoto(base);
  if (!got?.value) return new Response("Not found", { status: 404 });
  return new Response(got.value, {
    headers: {
      "Content-Type": got.metadata?.type ?? "image/jpeg",
      "Cache-Control": LONG,
    },
  });
}

/**
 * A video stored in parts. Phones (Safari) only play videos that answer byte ranges, so a Range request
 * gets 206 with at most the rest of one stored part; a plain request streams every part in order.
 */
async function video(req: Request, id: string) {
  const m = await getVideoManifest(id);
  if (!m) return new Response("Not found", { status: 404 });
  const head = { "Content-Type": m.type, "Accept-Ranges": "bytes", "Cache-Control": LONG };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start: number, end: number;
    if (range[1]) { start = Number(range[1]); end = range[2] ? Number(range[2]) : m.size - 1; }
    else { start = Math.max(0, m.size - Number(range[2])); end = m.size - 1; }
    if (start >= m.size || start > end) return new Response(null, { status: 416, headers: { ...head, "Content-Range": `bytes */${m.size}` } });
    end = Math.min(end, m.size - 1);
    const n = Math.floor(start / m.part);
    end = Math.min(end, (n + 1) * m.part - 1); // one part per answer; the player asks again for the rest
    const part = await getVideoPart(id, n);
    if (!part) return new Response("Not found", { status: 404 });
    const body = part.slice(start - n * m.part, end - n * m.part + 1);
    return new Response(body, { status: 206, headers: { ...head, "Content-Range": `bytes ${start}-${end}/${m.size}`, "Content-Length": String(body.byteLength) } });
  }
  let n = 0;
  const stream = new ReadableStream<Uint8Array>({
    async pull(ctl) {
      if (n >= m.parts) { ctl.close(); return; }
      const part = await getVideoPart(id, n++);
      if (!part) { ctl.error(new Error("missing part")); return; }
      ctl.enqueue(new Uint8Array(part));
    },
  });
  return new Response(stream, { headers: { ...head, "Content-Length": String(m.size) } });
}
