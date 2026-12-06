import { isAdmin } from "@/server/auth";
import { cutoutBytes, aiStudioBytes, StudioError } from "@/server/studio";

/** POST { path, mode } → the generated image as binary (PNG cut-out or JPEG), or { error }. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "צריך להתחבר מחדש" }, { status: 401 });
  const { path, mode, notes } = (await req.json().catch(() => ({}))) as { path?: string; mode?: string; notes?: string };
  if (!path || !/^\/media\/p\/[a-z0-9]+$/.test(path)) return Response.json({ error: "תמונה לא תקינה" }, { status: 400 });
  try {
    if (mode === "clean") return new Response(await cutoutBytes(path), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
    if (mode === "ai_studio" || mode === "ai_model") return new Response(await aiStudioBytes(path, mode, typeof notes === "string" ? notes : ""), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
    return Response.json({ error: "מצב לא מוכר" }, { status: 400 });
  } catch (e) {
    if (e instanceof StudioError) return Response.json({ error: e.message }, { status: 422 });
    console.error("studio", mode, e);
    return Response.json({ error: mode === "clean" ? "הסרת הרקע לא הצליחה. נסי שוב, או נסי סטודיו AI." : `יצירת התמונה לא הצליחה. נסי שוב. (${detail(e)})` }, { status: 500 });
  }
}

const detail = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 100);
