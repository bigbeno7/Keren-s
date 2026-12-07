import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { listAllItems, type ItemStatus } from "@/server/repo";
import { AddButton, Chip, Empty, PageTitle } from "@/components/admin/ui";
import { itemStatus } from "@/components/admin/labels";
import { formatPrice, cn } from "@/lib/format";

export const metadata = { title: "פריטים" };

const tabs: { id: ItemStatus | "all"; he: string }[] = [
  { id: "all", he: "הכול" },
  { id: "published", he: "באתר" },
  { id: "draft", he: "טיוטות" },
  { id: "archived", he: "ארכיון" },
];

export default async function ItemsPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  await requireAdmin();
  const { s = "all" } = await searchParams;
  const all = await listAllItems();
  const items = s === "all" ? all.filter((i) => i.status !== "archived") : all.filter((i) => i.status === s);
  return (
    <>
      <PageTitle title="פריטים" sub={`${all.filter((i) => i.status === "published").length} באתר · ${all.length} סה״כ`} action={<AddButton href="/admin/items/new" label="פריט" />} />
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {tabs.map((t) => (
          <Link key={t.id} href={`/admin/items?s=${t.id}`} className={cn("rounded-full border px-4 py-1.5 text-[0.92rem] whitespace-nowrap", s === t.id ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>
            {t.he}
          </Link>
        ))}
      </div>
      {items.length === 0 ? (
        <Empty title="אין פריטים כאן עדיין">
          <p>מצלמים פריט, ממלאים שם ומחיר — והוא עולה לאתר.</p>
        </Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map((it) => (
            <li key={it.id}>
              <Link href={`/admin/items/${it.id}`} className="block overflow-hidden rounded-2xl border border-espresso/8 bg-white">
                <div className="relative aspect-[4/5] bg-cream">
                  {it.images[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`${it.images[0]}?w=640`} alt="" className="h-full w-full object-cover" loading="lazy" />
                  )}
                  <span className="absolute top-2 right-2"><Chip tone={itemStatus[it.status].tone}>{itemStatus[it.status].he}</Chip></span>
                </div>
                <div className="p-3">
                  <p className="line-clamp-1 text-[0.92rem]">{it.title}</p>
                  <p className="mt-0.5 flex justify-between text-[0.88rem] text-taupe">
                    <span className="tabular-nums">{formatPrice(it.rental_price)}</span>
                    {it.size && <bdi>{it.size}</bdi>}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
