import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { listRentals } from "@/server/repo";
import { AddButton, Empty, PageTitle, SearchBox, tabCls } from "@/components/admin/ui";
import { RentalCard } from "@/components/admin/RentalCard";

export const metadata = { title: "השכרות" };

const tabs = [
  { id: "active", he: "פעילות" },
  { id: "request", he: "בקשות מהאתר" },
  { id: "done", he: "הסתיימו" },
] as const;

export default async function RentalsPage({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  await requireAdmin();
  const { f = "active", q = "" } = await searchParams;
  const filter = (tabs.find((t) => t.id === f)?.id ?? "active") as (typeof tabs)[number]["id"];
  const searching = !!q.trim();
  const rentals = await listRentals(filter, q);
  return (
    <>
      <PageTitle title="השכרות" sub={searching ? `${rentals.length} תוצאות בכל ההשכרות` : undefined} action={<AddButton href="/admin/rentals/new" label="השכרה" />} />
      <SearchBox q={q} placeholder="חיפוש: לקוחה, טלפון, מס׳ השכרה או פריט" keep={{ f: filter }} />
      {!searching && (
        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
          {tabs.map((t) => (
            <Link key={t.id} href={`/admin/rentals?f=${t.id}`} className={tabCls(filter === t.id)}>{t.he}</Link>
          ))}
        </div>
      )}
      {rentals.length === 0 ? (
        searching ? (
          <Empty title="לא נמצאו השכרות"><p>אפשר לחפש לפי שם, טלפון, מספר השכרה (למשל 12) או שם פריט.</p></Empty>
        ) : (
          <Empty title={filter === "active" ? "אין השכרות פעילות" : filter === "request" ? "אין בקשות שממתינות" : "עוד אין השכרות שהסתיימו"}>
            {filter === "request" && <p>בקשות שלקוחות שולחות מהאתר יופיעו כאן לאישור.</p>}
            {filter === "active" && (
              <>
                <p>השכרה חדשה נפתחת מכרטיס לקוחה, מפנייה — או מכאן.</p>
                <div className="mt-4 flex justify-center"><AddButton href="/admin/rentals/new" label="השכרה חדשה" /></div>
              </>
            )}
          </Empty>
        )
      ) : (
        <ul className="space-y-2">{rentals.map((r) => <li key={r.id}><RentalCard r={r} /></li>)}</ul>
      )}
    </>
  );
}
