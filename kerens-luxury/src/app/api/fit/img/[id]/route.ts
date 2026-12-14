import { currentTryon } from "@/server/tryon-cookies";
import { getImage } from "@/server/tryon";
import { getPhoto } from "@/server/media";
import { isAdmin } from "@/server/auth";

/**
 * Fitting-room images are private: only the woman who made them (her cookie) or the admin.
 *   /api/fit/img/<image id>        → the result
 *   /api/fit/img/me?k=photo        → her own uploaded photo
 *   /api/fit/img/<image id>?k=photo → admin: the photo that image was made from
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const wantPhoto = new URL(req.url).searchParams.get("k") === "photo";
  const me = await currentTryon();
  let key = "";
  if (id === "me") {
    key = me?.photo ?? "";
  } else {
    const img = await getImage(id);
    if (img && (await isAdmin() || (me && img.session_id === me.id))) key = wantPhoto ? img.photo : img.result;
  }
  if (!key) return new Response("Not found", { status: 404 });
  const got = await getPhoto(key);
  if (!got?.value) return new Response("Not found", { status: 404 });
  return new Response(got.value, {
    headers: { "Content-Type": got.metadata?.type ?? "image/jpeg", "Cache-Control": "private, no-store", "Content-Disposition": "inline", "X-Robots-Tag": "noindex" },
  });
}
