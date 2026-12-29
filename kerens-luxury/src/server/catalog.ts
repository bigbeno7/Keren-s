import "server-only";
import type { CategoryId, ConditionId, Product } from "@/data/types";
import { products as samples } from "@/data/products";
import { categories, conditions, designerSlug } from "@/data/catalog";
import { all } from "./db";
import { listItems, getSettings, setPrices, type Item } from "./repo";
import { setSizes } from "@/lib/sets";

const CATS = categories.map((c) => c.id) as string[];
const CONDS = conditions.map((c) => c.id) as string[];

export function itemToProduct(it: Item, held: [string, string][] = [], setIds: string[] = [], setPrice = 0, setSize = 0): Product {
  const days = Math.max(0, Math.floor((Date.now() - Date.parse(it.created_at)) / 86_400_000));
  return {
    id: `KR-${it.id.toUpperCase()}`,
    slug: `item-${it.id}`,
    designer: designerSlug(it.designer),
    nameHe: it.title,
    category: (CATS.includes(it.category) ? it.category : "ready-to-wear") as CategoryId,
    condition: (CONDS.includes(it.condition) ? it.condition : "excellent") as ConditionId,
    rentalPrice: it.rental_price,
    price: 0, // the piece's value stays private (admin only)
    year: "",
    colorHe: it.color,
    materialHe: "",
    size: it.size || undefined,
    includesHe: [],
    conditionNotesHe: "",
    storyHe: it.description,
    images: it.images.length ? it.images : ["/images/story-rack.jpg"],
    ...(it.real_images.length ? { realImages: it.real_images } : {}),
    // Only a published video reaches the site; previews are added by the item page for the admin (?preview=1).
    ...(it.video?.published ? { video: { src: it.video.src, poster: it.video.poster, w: it.video.w, h: it.video.h } } : {}),
    addedDaysAgo: days,
    live: true,
    held,
    ...(setIds.length ? { setIds, setPrice, ...(setSize ? { setSize } : {}) } : {}),
  };
}

/**
 * The public catalog: Keren's published pieces (plus the sample inventory only if
 * enabled in Settings, or while nothing is published). Falls back to samples only if the database is unavailable.
 */
export async function getCatalog(): Promise<Product[]> {
  try {
    const [items, settings, ranges, prices, sizes] = await Promise.all([
      listItems("published"),
      getSettings(),
      all<{ item_id: string; pickup_date: string; return_date: string }>(
        `SELECT ri.item_id, r.pickup_date, r.return_date FROM rentals r JOIN rental_items ri ON ri.rental_id = r.id
         WHERE r.status IN ('request','confirmed','picked_up') AND r.return_date >= date('now')
         UNION ALL
         SELECT item_id, from_date, to_date FROM item_blocks WHERE removed_at = '' AND to_date >= date('now')`,
      ),
      setPrices().catch(() => ({}) as Record<string, number>),
      listItems().then(setSizes).catch(() => ({}) as Record<string, number>),
    ]);
    const live = items.map((it) =>
      itemToProduct(
        it,
        ranges.filter((r) => r.item_id === it.id).map((r) => [r.pickup_date, r.return_date] as [string, string]),
        it.set_id ? items.filter((o) => o.set_id === it.set_id && o.id !== it.id).map((o) => `KR-${o.id.toUpperCase()}`) : [],
        it.set_id ? prices[it.set_id] ?? 0 : 0,
        it.set_id ? sizes[it.set_id] ?? 0 : 0,
      ),
    );
    // Samples only when Keren asks for them, or while nothing real is published yet.
    if (!live.length) return samples;
    return settings.samples_on === "1" ? [...live, ...samples] : live;
  } catch (e) {
    console.error("catalog: database unavailable, showing samples", e);
    return samples;
  }
}

/** Categories worth their own search result: they have live items and are not the whole collection. */
export async function indexableCategories() {
  const live = (await getCatalog()).filter((p) => p.live);
  return categories.filter((c) => {
    const n = live.filter((p) => p.category === c.id).length;
    return n > 0 && n < live.length;
  });
}
