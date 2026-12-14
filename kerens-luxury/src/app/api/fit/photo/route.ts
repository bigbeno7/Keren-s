import { currentTryon, tryonOpen } from "@/server/tryon-cookies";
import { saveSessionPhoto } from "@/server/tryon";
import { StudioError } from "@/server/studio";

/** POST her photo as raw bytes (resized in the browser). */
export async function POST(req: Request) {
  const me = await currentTryon();
  if (!me) return Response.json({ error: "צריך להיכנס שוב" }, { status: 401 });
  if (!(await tryonOpen())) return Response.json({ error: "תא המדידה סגור כרגע." }, { status: 403 });
  try {
    const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
    await saveSessionPhoto(me, await req.arrayBuffer(), type);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof StudioError ? e.message : "העלאת התמונה לא הצליחה" }, { status: 400 });
  }
}
