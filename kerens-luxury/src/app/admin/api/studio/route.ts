import { isAdmin } from "@/server/auth";
import { cutoutBytes, aiStudioBytes, StudioError } from "@/server/studio";
import { artDirection, type Editorial } from "@/server/editorial";

/**
 * POST { path, mode, notes, facts } → the generated image as binary (PNG cut-out or JPEG), or { error }.
 * The on-model shot also carries the Hebrew editor's note in the X-Editorial header (base64 JSON).
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "צריך להתחבר מחדש" }, { status: 401 });
  const { path, mode, notes, facts } = (await req.json().catch(() => ({}))) as { path?: string; mode?: string; notes?: string; facts?: string };
  if (!path || !/^\/media\/p\/[a-z0-9]+$/.test(path)) return Response.json({ error: "תמונה לא תקינה" }, { status: 400 });
  const n = typeof notes === "string" ? notes : "";
  try {
    if (mode === "clean") return new Response(await cutoutBytes(path), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
    if (mode === "ai_studio") return new Response(await aiStudioBytes(path, mode, n), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
    if (mode === "ai_model") {
      // Creative-director pass first; if it fails for a non-account reason, fall back to the plain on-model prompt.
      let direction = "";
      let note: Editorial | null = null;
      try {
        const d = await artDirection(path, n, typeof facts === "string" ? facts.slice(0, 600) : "");
        direction = d.prompt;
        note = d.note;
      } catch (e) {
        if (e instanceof StudioError) throw e;
        console.error("editorial", e);
      }
      const headers: Record<string, string> = { "Content-Type": "image/jpeg", "Cache-Control": "no-store" };
      if (note) headers["X-Editorial"] = Buffer.from(JSON.stringify(note), "utf8").toString("base64");
      return new Response(await aiStudioBytes(path, mode, n, direction), { headers });
    }
    return Response.json({ error: "מצב לא מוכר" }, { status: 400 });
  } catch (e) {
    if (e instanceof StudioError) return Response.json({ error: e.message }, { status: 422 });
    console.error("studio", mode, e);
    return Response.json({ error: mode === "clean" ? "הסרת הרקע לא הצליחה. נסי שוב, או נסי סטודיו AI." : `יצירת התמונה לא הצליחה. נסי שוב. (${detail(e)})` }, { status: 500 });
  }
}

const detail = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 100);
