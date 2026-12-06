import { isAdmin } from "@/server/auth";
import { transcribe, StudioError } from "@/server/studio";

/** POST raw audio (the phone's recording) → { text } in Hebrew. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "צריך להתחבר מחדש" }, { status: 401 });
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!type.startsWith("audio/") && type !== "video/mp4") return Response.json({ error: "סוג הקלטה לא נתמך" }, { status: 400 });
  const audio = await req.arrayBuffer();
  if (!audio.byteLength) return Response.json({ error: "ההקלטה ריקה" }, { status: 400 });
  if (audio.byteLength > 20 * 1024 * 1024) return Response.json({ error: "ההקלטה ארוכה מדי" }, { status: 413 });
  try {
    return Response.json({ text: await transcribe(audio, type) });
  } catch (e) {
    if (e instanceof StudioError) return Response.json({ error: e.message }, { status: 422 });
    console.error("transcribe", e);
    return Response.json({ error: `התמלול לא הצליח. נסי שוב או כתבי את ההנחיות. (${detail(e)})` }, { status: 500 });
  }
}

const detail = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 100);
