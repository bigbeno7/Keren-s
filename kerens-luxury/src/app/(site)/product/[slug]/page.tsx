import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDesigner } from "@/data/catalog";
import { ProductView } from "@/components/product/ProductView";
import { getCatalog } from "@/server/catalog";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = (await getCatalog()).find((x) => x.slug === slug);
  if (!p) return {};
  return { title: `${getDesigner(p.designer).name} — ${p.nameHe}`, description: p.storyHe };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const products = await getCatalog();
  const p = products.find((x) => x.slug === slug);
  if (!p) notFound();
  const related = [
    ...products.filter((x) => x.id !== p.id && x.designer === p.designer),
    ...products.filter((x) => x.id !== p.id && x.category === p.category && x.designer !== p.designer),
  ].slice(0, 4);
  return <ProductView p={p} related={related} />;
}
