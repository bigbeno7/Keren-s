import { isAdmin } from "@/server/auth";
import { newId } from "@/server/db";
import { putVideoPart, finishVideo, importVideoFromUrl } from "@/server/media";

/**
 * Item video upload, in parts of up to 16 MB (raw bytes, no multipart):
 *   POST ?part=0                 → starts a video, returns { id }
 *   POST ?id=…&part=n            → stores part n
 *   POST ?id=…&done=1&parts=N&size=…&type=video/mp4 (empty body) → checks the parts, returns { path }
 *   POST ?import=1 with JSON { url }  → downloads the video from that link to our storage, returns { path }
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "צריך להתחבר מחדש" }, { status: 401 });
  const u = new URL(req.url);
  try {
    if (u.searchParams.get("import") === "1") {
      const { url } = (await req.json()) as { url?: string };
      const out = await importVideoFromUrl(String(url ?? ""));
      return Response.json({ path: out.path, size: out.size });
    }
    if (u.searchParams.get("done") === "1") {
      const path = await finishVideo(u.searchParams.get("id") ?? "", Number(u.searchParams.get("parts")), Number(u.searchParams.get("size")), u.searchParams.get("type") ?? "");
      return Response.json({ path });
    }
    const id = u.searchParams.get("id") || newId(14);
    await putVideoPart(id, Number(u.searchParams.get("part") ?? -1), await req.arrayBuffer());
    return Response.json({ id });
  } catch (e) {
    console.error("video upload", e);
    return Response.json({ error: e instanceof Error ? e.message : "שגיאה בשמירת הווידאו" }, { status: 500 });
  }
}
