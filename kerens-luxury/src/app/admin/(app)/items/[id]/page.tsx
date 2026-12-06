import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getItem, rentalsForItem, getInternal } from "@/server/repo";
import { postsForItem } from "@/server/social";
import { SocialCard } from "@/components/admin/SocialCard";
import { ItemForm } from "@/components/admin/ItemForm";
import { Card, Chip, PageTitle } from "@/components/admin/ui";
import { rentalStatus } from "@/components/admin/labels";
import { formatDate } from "@/lib/rental";

export const metadata = { title: "עריכת פריט" };

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [item, rentals, posts, token, pageId, igId] = await Promise.all([getItem(id), rentalsForItem(id), postsForItem(id), getInternal("meta_token"), getInternal("meta_page_id"), getInternal("meta_ig_id")]);
  if (!item) notFound();
  return (
    <>
      <PageTitle
        title={item.title}
        sub={`מספר פריט KR-${item.id.toUpperCase()}`}
        action={item.status === "published" ? <Link href={`/product/item-${item.id}`} target="_blank" className="text-[0.85rem] underline underline-offset-4">באתר ↗</Link> : undefined}
      />
      <ItemForm item={item} />
      {item.images.length > 0 && (
        <SocialCard
          itemId={item.id}
          images={item.images}
          published={item.status === "published"}
          connected={{ facebook: !!token && !!pageId, instagram: !!token && !!igId }}
          posts={posts.map((p) => ({ network: p.network, permalink: p.permalink, created_at: p.created_at }))}
        />
      )}
      <h2 className="mt-10 mb-3 text-[1.1rem]">היסטוריית השכרות</h2>
      {rentals.length === 0 ? (
        <p className="text-[0.88rem] text-taupe">עוד לא הושכר.</p>
      ) : (
        <ul className="space-y-2">
          {rentals.map((r) => (
            <li key={r.id}>
              <Link href={`/admin/rentals/${r.id}`}>
                <Card className="flex items-center justify-between gap-3 py-3">
                  <span className="text-[0.9rem]">{r.customer?.name ?? "—"} · {formatDate(r.event_date)}</span>
                  <Chip tone={rentalStatus[r.status].tone}>{rentalStatus[r.status].he}</Chip>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
