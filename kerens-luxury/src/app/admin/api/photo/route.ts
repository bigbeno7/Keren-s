import { isAdmin } from "@/server/auth";
import { putPhotoBytes } from "@/server/media";

/**
 * POST raw image bytes (Content-Type: image/jpeg).
 *   ?kind=full            → stores a new photo, returns { path }
 *   ?kind=thumb&path=...  → stores the thumbnail of that photo
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "צריך להתחבר מחדש" }, { status: 401 });
  const u = new URL(req.url);
  const kind = u.searchParams.get("kind") === "thumb" ? "thumb" : "full";
  const path = u.searchParams.get("path") ?? "";
  if (kind === "thumb" && !/^\/media\/p\/[a-z0-9]+$/.test(path)) return Response.json({ error: "bad path" }, { status: 400 });
  try {
    const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
    const out = await putPhotoBytes(await req.arrayBuffer(), type, kind, kind === "thumb" ? path.replace(/^\/media\//, "") : undefined);
    return Response.json({ path: out });
  } catch (e) {
    console.error("photo upload", e);
    return Response.json({ error: e instanceof Error ? e.message : "שגיאה בשמירת התמונה" }, { status: 500 });
  }
}
