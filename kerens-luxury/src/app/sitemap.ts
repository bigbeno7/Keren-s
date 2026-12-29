import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";
import { getCatalog, indexableCategories } from "@/server/catalog";

// Built per request: items come from the admin app's database.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const u = (path: string) => `${brand.siteUrl}${path}`;
  const now = new Date();
  const live = (await getCatalog()).filter((p) => p.live);
  return [
    { url: u("/"), lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: u("/collection"), lastModified: now, changeFrequency: "daily", priority: 0.9 },
    ...(await indexableCategories()).map((c) => ({ url: u(`/collection?category=${c.id}`), lastModified: now, changeFrequency: "weekly" as const, priority: 0.7 })),
    { url: u("/designers"), changeFrequency: "weekly", priority: 0.5 },
    { url: u("/lend"), changeFrequency: "monthly", priority: 0.4 },
    { url: u("/terms"), changeFrequency: "monthly", priority: 0.3 },
    { url: u("/privacy"), changeFrequency: "yearly", priority: 0.2 },
    { url: u("/site-terms"), changeFrequency: "yearly", priority: 0.2 },
    { url: u("/fitting"), changeFrequency: "monthly", priority: 0.6 },
    { url: u("/blessing"), changeFrequency: "yearly", priority: 0.3 },
    ...live.map((p) => ({ url: u(`/product/${p.slug}`), lastModified: now, changeFrequency: "weekly" as const, priority: 0.8, images: p.images.slice(0, 3).map((i) => u(i)) })),
  ];
}
