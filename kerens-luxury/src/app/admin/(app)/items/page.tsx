import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { listAllItems, nextBookingByItem, type ItemStatus, type Item } from "@/server/repo";
import { pendingCounts } from "@/server/connect";
import { AddButton, Chip, Empty, PageTitle, SearchBox, tabCls } from "@/components/admin/ui";
import { itemStatus } from "@/components/admin/labels";
import { categories } from "@/data/catalog";
import { formatDate, todayIL } from "@/lib/rental";
import { formatPrice } from "@/lib/format";

export const metadata = { title: "פריטים" };

const tabs: { id: ItemStatus | "all"; he: string; empty: React.ReactNode }[] = [
  { id: "all", he: "הכול", empty: "מצלמים פריט, ממלאים שם ומחיר — והוא עולה לאתר." },
  { id: "published", he: "באתר", empty: "אין פריטים באתר כרגע. פריט עולה לאתר כשהסטטוס שלו \"מפורסם\"." },
  { id: "draft", he: "טיוטות", empty: "טיוטות הן פריטים שעוד לא באתר — למשל בלי תמונה או מחיר." },
  { id: "archived", he: "ארכיון", empty: "אין פריטים בארכיון." },
];

const fold = (s: string) => s.toLowerCase().replace(/[\u0591-\u05C7]/g, "");
/** Title, designer, size, colour, category or the site id (KR-…). Every typed word must match. */
function matches(it: Item, q: string) {
  const cat = categories.find((c) => c.id === it.category)?.he ?? "";
  const hay = fold(`${it.title} ${it.designer} ${it.size} ${it.color} ${cat} kr-${it.id}`);
  return fold(q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

export default async function ItemsPage({ searchParams }: { searchParams: Promise<{ s?: string; q?: string; size?: string }> }) {
  await requireAdmin();
  const { s = "all", q = "", size = "" } = await searchParams;
  const today = todayIL();
  const [all, next, pending] = await Promise.all([listAllItems(), nextBookingByItem(today), pendingCounts()]);
  const waiting = Object.values(pending).reduce((a, b) => a + b, 0);
  const tab = tabs.find((t) => t.id === s) ?? tabs[0];
  const inTab = tab.id === "all" ? all.filter((i) => i.status !== "archived") : all.filter((i) => i.status === tab.id);
  const sizes = [...new Set(inTab.map((i) => i.size.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he", { numeric: true }));
  const items = inTab.filter((i) => (!q.trim() || matches(i, q)) && (!size || i.size.trim() === size));
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams(Object.entries({ s: tab.id, q, size, ...o }).filter(([, v]) => v)).toString();
  return (
    <>
      <PageTitle title="פריטים" sub={`${all.filter((i) => i.status === "published").length} באתר · ${all.length} סה״כ`} action={<AddButton href="/admin/items/new" label="פריט" />} />
      {waiting > 0 && (
        <Link href="/admin/connect" className="mb-3 flex min-h-12 items-center justify-between rounded-xl bg-[#f3e3c3] px-4 py-3 text-[0.92rem] text-[#6b4a12]">
          <span>{waiting === 1 ? "מדיה חדשה ממתינה לאישור" : `${waiting} תמונות וסרטונים ממתינים לאישור`}</span><span>←</span>
        </Link>
      )}
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        {tabs.map((t) => (
          <Link key={t.id} href={`/admin/items?s=${t.id}`} className={tabCls(tab.id === t.id)}>{t.he}</Link>
        ))}
      </div>
      <SearchBox q={q} placeholder="חיפוש: שם, מעצב, צבע, מידה או KR-…" keep={{ s: tab.id, ...(size ? { size } : {}) }} />
      {sizes.length > 1 && (
        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4" aria-label="מידה">
          <Link href={qs({ size: "" })} className={tabCls(!size)}>כל המידות</Link>
          {sizes.map((z) => <Link key={z} href={qs({ size: z })} className={tabCls(size === z)}><bdi>{z}</bdi></Link>)}
        </div>
      )}
      {items.length === 0 ? (
        q || size ? (
          <Empty title="לא נמצאו פריטים"><p>נסי מילה אחרת, או <Link href={`/admin/items?s=${tab.id}`} className="underline underline-offset-4">הצגת הכול</Link>.</p></Empty>
        ) : (
          <Empty title={tab.id === "archived" ? "הארכיון ריק" : "אין פריטים כאן עדיין"}><p>{tab.empty}</p></Empty>
        )
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map((it) => {
            const b = next[it.id];
            return (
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
                    {b && (
                      <p className="mt-1 truncate text-[0.8rem] text-mocha">
                        {b.status === "picked_up" ? `אצל לקוחה · עד ${formatDate(b.return_date)}` : `${b.status === "request" ? "בקשה" : "מושכר"} ${formatDate(b.pickup_date)}–${formatDate(b.return_date)}`}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
