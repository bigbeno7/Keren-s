import { isAdmin } from "@/server/auth";
import { getItem } from "@/server/repo";
import { writeCaption } from "@/server/describe";
import { brand } from "@/config/brand";

/** POST { itemId } → { caption } (AI when an OpenAI key is set, otherwise a template). */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "צריך להתחבר מחדש" }, { status: 401 });
  const { itemId } = (await req.json().catch(() => ({}))) as { itemId?: string };
  const item = itemId ? await getItem(itemId) : null;
  if (!item) return Response.json({ error: "הפריט לא נמצא" }, { status: 404 });
  const caption = await writeCaption(
    { id: item.id, title: item.title, designer: item.designer, size: item.size, rentalPrice: item.rental_price, description: item.description, images: item.images },
    brand.siteUrl.replace(/^https?:\/\//, ""),
    brand.whatsapp,
  );
  return Response.json({ caption });
}
