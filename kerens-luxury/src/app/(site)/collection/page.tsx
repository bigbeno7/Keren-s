import type { Metadata } from "next";
import { Suspense } from "react";
import { CollectionView } from "@/components/collection/CollectionView";
import { categories } from "@/data/catalog";
import { getCatalog, indexableCategories } from "@/server/catalog";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Filters render on the same page, so every filtered URL points Google at one address:
// a category page only when it shows a real subset, otherwise /collection.
// An empty category is kept out of the index.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams;
  const cat = typeof sp.category === "string" ? sp.category : "";
  const title = "שמלות ערב ופריטי יוקרה להשכרה";
  if (cat && categories.some((c) => c.id === cat)) {
    const own = (await indexableCategories()).find((c) => c.id === cat);
    if (own) return { title: `${own.he} להשכרה`, alternates: { canonical: `/collection?category=${cat}` } };
    const live = (await getCatalog()).filter((p) => p.live && p.category === cat);
    if (!live.length) return { title, alternates: { canonical: "/collection" }, robots: { index: false, follow: true } };
  }
  return { title, alternates: { canonical: "/collection" } };
}

export default function CollectionPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <CollectionView />
    </Suspense>
  );
}
