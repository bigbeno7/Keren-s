import { isAdmin } from "@/server/auth";
import { getItem } from "@/server/repo";
import { publishFacebook, publishInstagram, recordPost, SocialError } from "@/server/social";
import { brand } from "@/config/brand";

type Net = "instagram" | "facebook";

/** POST { itemId, images (4:5 JPEG paths), caption, networks } → per-network results. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "צריך להתחבר מחדש" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { itemId?: string; images?: unknown; caption?: unknown; networks?: unknown };
  const item = b.itemId ? await getItem(b.itemId) : null;
  if (!item) return Response.json({ error: "הפריט לא נמצא" }, { status: 404 });
  const images = (Array.isArray(b.images) ? b.images : []).filter((p): p is string => typeof p === "string" && /^\/media\/p\/[a-z0-9]+$/.test(p)).slice(0, 10);
  if (!images.length) return Response.json({ error: "בחרי לפחות תמונה אחת" }, { status: 400 });
  const caption = typeof b.caption === "string" ? b.caption.slice(0, 2200) : "";
  const nets = (Array.isArray(b.networks) ? b.networks : []).filter((n): n is Net => n === "instagram" || n === "facebook");
  if (!nets.length) return Response.json({ error: "בחרי איפה לפרסם" }, { status: 400 });
  const urls = images.map((p) => `${brand.siteUrl}${p}`);

  const results: { network: Net; ok: boolean; permalink?: string; error?: string }[] = [];
  for (const n of nets) {
    try {
      const r = n === "instagram" ? await publishInstagram(urls, caption) : await publishFacebook(urls, caption);
      await recordPost(item.id, n, r.id, r.permalink, caption);
      results.push({ network: n, ok: true, permalink: r.permalink });
    } catch (e) {
      console.error("publish", n, e);
      results.push({ network: n, ok: false, error: e instanceof SocialError ? e.message : `הפרסום נכשל (${(e instanceof Error ? e.message : String(e)).slice(0, 100)})` });
    }
  }
  return Response.json({ results });
}
