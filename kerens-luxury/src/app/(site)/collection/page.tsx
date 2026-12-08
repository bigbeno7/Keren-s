import type { Metadata } from "next";
import { Suspense } from "react";
import { CollectionView } from "@/components/collection/CollectionView";

export const metadata: Metadata = { title: "שמלות ערב ופריטי יוקרה להשכרה" };

export default function CollectionPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <CollectionView />
    </Suspense>
  );
}
