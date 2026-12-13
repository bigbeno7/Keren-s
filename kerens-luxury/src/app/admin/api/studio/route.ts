import { isAdmin } from "@/server/auth";
import { cutoutBytes, aiStudioBytes, StudioError, VIEWS, type View } from "@/server/studio";
import { artDirection, type Editorial } from "@/server/editorial";
import { identityPaths } from "@/server/house-models";
import { ConnectError } from "@/server/connect";

/**
 * POST { path, mode, notes, facts } → the generated image as binary (PNG cut-out or JPEG), or { error }.
 * The on-model shot also carries the Hebrew editor's note in the X-Editorial header (base64 JSON).
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "צריך להתחבר מחדש" }, { status: 401 });
  const { path, mode, notes, facts, info, refs, view: v, model } = (await req.json().catch(() => ({}))) as { path?: string; mode?: string; notes?: string; facts?: string; info?: unknown; refs?: unknown; view?: string; model?: string };
  const refPaths = Array.isArray(refs) ? refs.filter((p): p is string => typeof p === "string" && /^\/media\/p\/[a-z0-9]+$/.test(p) && p !== path).slice(0, 3) : [];
  const view: View = VIEWS.includes(v as View) ? (v as View) : "front";
  const infoPaths = Array.isArray(info) ? info.filter((p): p is string => typeof p === "string" && /^\/media\/p\/[a-z0-9]+$/.test(p)) : [];
  if (!path || !/^\/media\/p\/[a-z0-9]+$/.test(path)) return Response.json({ error: "תמונה לא תקינה" }, { status: 400 });
  const n = typeof notes === "string" ? notes : "";
  try {
    if (mode === "clean") return new Response(await cutoutBytes(path), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
    // A chosen house model: her identity photos must all be there, or nothing is made.
    const who = mode === "ai_model" && typeof model === "string" && model ? await identityPaths(model) : undefined;
    if (mode === "ai_studio" || mode === "ai_model") return streamed(path, mode, n, typeof facts === "string" ? facts.slice(0, 600) : "", infoPaths, view, refPaths, who);
    return Response.json({ error: "מצב לא מוכר" }, { status: 400 });
  } catch (e) {
    if (e instanceof StudioError || e instanceof ConnectError) return Response.json({ error: e.message }, { status: 422 });
    console.error("studio", mode, e);
    return Response.json({ error: mode === "clean" ? "הסרת הרקע לא הצליחה. נסי שוב, או נסי סטודיו AI." : `יצירת התמונה לא הצליחה. נסי שוב. (${detail(e)})` }, { status: 500 });
  }
}

/**
 * AI shots take a minute or more; iPhone Safari drops a request that receives nothing for ~60s
 * ("Load failed"). So the answer is streamed: a newline every few seconds keeps the connection
 * alive, and the last line is JSON — { image: base64 jpeg, editorial? } or { error }.
 */
function streamed(path: string, mode: "ai_studio" | "ai_model", notes: string, facts: string, infoPaths: string[], view: View, refPaths: string[], who?: { name: string; paths: string[] }) {
  const enc = new TextEncoder();
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const w = writable.getWriter();
  const ping = setInterval(() => { w.write(enc.encode("\n")).catch(() => {}); }, 5000);
  const done = async (v: object) => {
    clearInterval(ping);
    try { await w.write(enc.encode(JSON.stringify(v) + "\n")); await w.close(); } catch { /* client gone */ }
  };
  (async () => {
    try {
      let direction = "";
      let editorial: Editorial | null = null;
      if (mode === "ai_model") {
        // Creative-director pass first; if it fails for a non-account reason, fall back to the plain on-model prompt.
        try {
          const d = await artDirection(path, notes, facts, infoPaths, view, who?.name ?? "");
          direction = d.prompt;
          editorial = d.note;
        } catch (e) {
          if (e instanceof StudioError) throw e;
          console.error("editorial", e);
        }
      }
      const bytes = await aiStudioBytes(path, mode, notes, direction, view, { refs: refPaths, facts, model: who });
      await done({ image: Buffer.from(bytes).toString("base64"), editorial });
    } catch (e) {
      if (!(e instanceof StudioError)) console.error("studio", mode, e);
      await done({ error: e instanceof StudioError ? e.message : `יצירת התמונה לא הצליחה. נסי שוב. (${detail(e)})` });
    }
  })();
  w.write(enc.encode("\n")).catch(() => {});
  return new Response(readable, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}

const detail = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 100);
