import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDesigner } from "@/data/catalog";
import { ProductView } from "@/components/product/ProductView";
import { getCatalog, itemToProduct } from "@/server/catalog";
import { getItem } from "@/server/repo";
import { isAdmin } from "@/server/auth";
import { getAsset, previewTokenOk } from "@/server/connect";
import { brand } from "@/config/brand";
import type { Product } from "@/data/types";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string; media?: string; t?: string }> };

/**
 * `?preview=1`, for the admin only: the item as it would look with its video before the video is
 * published (and a draft item before it goes live). Nobody else sees anything different.
 */
async function previewOf(slug: string, sp: Props["searchParams"]): Promise<{ p: Product; kind: "video" | "item" | "media" } | null> {
  const q = await sp;
  if ((q.preview !== "1" && !q.media) || !slug.startsWith("item-")) return null;
  const itemId = slug.slice(5);
  // ?media=<id>: one imported (unpublished) image or video — for the admin, or with a signed link (&t=, 14 days).
  const asset = q.media && /^med_[a-z0-9]+$/.test(q.media) ? await getAsset(q.media) : null;
  if (q.media && (!asset || asset.item_id !== itemId || asset.status === "rejected")) return null;
  if (!(asset && q.t && (await previewTokenOk(asset.id, q.t))) && !(await isAdmin())) return null;
  const it = await getItem(itemId);
  if (!it) return null;
  const live = (await getCatalog()).find((x) => x.slug === slug);
  const base = live ?? itemToProduct(it);
  if (asset) {
    const p: Product = asset.kind === "video"
      ? { ...base, video: { src: asset.src, poster: asset.poster, w: asset.w, h: asset.h } }
      : { ...base, images: base.images.includes(asset.src) ? base.images : [...base.images.slice(0, 1), asset.src, ...base.images.slice(1)] };
    return { p, kind: "media" };
  }
  const p: Product = it.video ? { ...base, video: { src: it.video.src, poster: it.video.poster, w: it.video.w, h: it.video.h } } : base;
  return { p, kind: it.video && !it.video.published ? "video" : "item" };
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const sq = await searchParams;
  if (sq.preview || sq.media) return { title: "תצוגה מקדימה", robots: { index: false, follow: false } };
  const p = (await getCatalog()).find((x) => x.slug === slug);
  if (!p) return {};
  const maison = getDesigner(p.designer).name;
  const title = `${maison ? `${maison} — ` : ""}${p.nameHe} להשכרה`;
  return {
    title,
    description: p.storyHe,
    alternates: { canonical: `/product/${p.slug}` },
    openGraph: { title, description: p.storyHe, // ?w=828 serves the small stored copy: WhatsApp drops preview images that are too large.
    images: p.images.slice(0, 1).map((url) => ({ url: url.startsWith("/media/p/") ? `${url}?w=828` : url, alt: p.nameHe })) },
    ...(p.live ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const products = await getCatalog();
  const pv = await previewOf(slug, searchParams);
  const p = pv?.p ?? products.find((x) => x.slug === slug);
  if (!p) notFound();
  const set = products.filter((x) => p.setIds?.includes(x.id));
  const others = products.filter((x) => x.id !== p.id && !p.setIds?.includes(x.id));
  const related = [
    ...others.filter((x) => p.designer && x.designer === p.designer),
    ...others.filter((x) => x.category === p.category && !(p.designer && x.designer === p.designer)),
  ].slice(0, 4);
  const maison = getDesigner(p.designer).name;
  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${maison} ${p.nameHe}`.trim(),
    description: p.storyHe,
    image: p.images.map((i) => `${brand.siteUrl}${i}`),
    ...(maison ? { brand: { "@type": "Brand", name: maison } } : {}),
    sku: p.id,
    ...(p.colorHe ? { color: p.colorHe } : {}),
    ...(p.size ? { size: p.size } : {}),
    // A rental offer (lease out), not a sale.
    offers: {
      "@type": "Offer",
      businessFunction: "http://purl.org/goodrelations/v1#LeaseOut",
      price: p.rentalPrice,
      priceCurrency: "ILS",
      availability: "https://schema.org/InStock",
      url: `${brand.siteUrl}/product/${p.slug}`,
      seller: { "@id": `${brand.siteUrl}/#business` },
    },
  };
  return (
    <>
      {p.live && !pv && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />}
      <ProductView p={p} related={related} set={set} preview={pv?.kind} />
    </>
  );
}
