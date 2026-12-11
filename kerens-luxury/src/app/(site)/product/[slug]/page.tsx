import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDesigner } from "@/data/catalog";
import { ProductView } from "@/components/product/ProductView";
import { getCatalog } from "@/server/catalog";
import { brand } from "@/config/brand";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = (await getCatalog()).find((x) => x.slug === slug);
  if (!p) return {};
  const title = `${getDesigner(p.designer).name} — ${p.nameHe} להשכרה`;
  return {
    title,
    description: p.storyHe,
    alternates: { canonical: `/product/${p.slug}` },
    openGraph: { title, description: p.storyHe, // ?w=828 serves the small stored copy: WhatsApp drops preview images that are too large.
    images: p.images.slice(0, 1).map((url) => ({ url: url.startsWith("/media/p/") ? `${url}?w=828` : url, alt: p.nameHe })) },
    ...(p.live ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const products = await getCatalog();
  const p = products.find((x) => x.slug === slug);
  if (!p) notFound();
  const set = products.filter((x) => p.setIds?.includes(x.id));
  const others = products.filter((x) => x.id !== p.id && !p.setIds?.includes(x.id));
  const related = [
    ...others.filter((x) => x.designer === p.designer),
    ...others.filter((x) => x.category === p.category && x.designer !== p.designer),
  ].slice(0, 4);
  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${getDesigner(p.designer).name} ${p.nameHe}`,
    description: p.storyHe,
    image: p.images.map((i) => `${brand.siteUrl}${i}`),
    brand: { "@type": "Brand", name: getDesigner(p.designer).name },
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
      {p.live && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />}
      <ProductView p={p} related={related} set={set} />
    </>
  );
}
