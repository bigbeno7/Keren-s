import type { Metadata } from "next";
import { getCatalog } from "@/server/catalog";
import { getDesigner } from "@/data/catalog";
import { FittingView } from "@/components/FittingView";

export const metadata: Metadata = {
  title: "קביעת מדידה בשואורום",
  description: "רוצה למדוד לפני האירוע? ממלאות כמה פרטים וקרן חוזרת אלייך בוואטסאפ לתיאום מדידה בשואורום ביד בנימין.",
  alternates: { canonical: "/fitting" },
};

export default async function FittingPage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  const { item } = await searchParams;
  const p = item ? (await getCatalog()).find((x) => x.live && x.id === item) : undefined;
  return (
    <FittingView
      item={p ? { code: p.id, name: [getDesigner(p.designer).name, p.nameHe].filter(Boolean).join(" · "), image: p.images[0], size: p.size } : undefined}
    />
  );
}
