import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { listCustomers, listSubscribers, lastActivityByCustomer } from "@/server/repo";
import { formatDateY } from "@/lib/rental";
import { AddButton, Card, Empty, PageTitle, SearchBox } from "@/components/admin/ui";

export const metadata = { title: "לקוחות" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const { q = "" } = await searchParams;
  const [customers, subs, last] = await Promise.all([listCustomers(q), listSubscribers(), lastActivityByCustomer()]);
  return (
    <>
      <PageTitle title="לקוחות" sub={`${customers.length} ${q ? "תוצאות" : "לקוחות"}`} action={<AddButton href="/admin/customers/new" label="לקוחה" />} />
      <Link href="/admin/subscribers" className="mb-3 flex items-center justify-between rounded-xl bg-cream px-4 py-3 text-[0.92rem]">
        <span>רשימת תפוצה במייל</span><span className="text-taupe">{subs.length} כתובות ←</span>
      </Link>
      <SearchBox q={q} placeholder="חיפוש לפי שם או טלפון" />
      {customers.length === 0 ? (
        <Empty title={q ? "לא נמצאו לקוחות" : "עוד אין לקוחות"}>
          <p>לקוחות נוספות כאן אוטומטית כשהן שולחות בקשה מהאתר, או ידנית בכפתור למעלה.</p>
        </Empty>
      ) : (
        <ul className="space-y-2">
          {customers.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/customers/${c.id}`}>
                <Card className="flex items-center justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="block truncate">{c.name}</span>
                    {last[c.id] && <span className="block text-[0.82rem] text-taupe">פעילות אחרונה {formatDateY(last[c.id])}</span>}
                  </span>
                  <bdi dir="ltr" className="shrink-0 text-[0.92rem] text-taupe tabular-nums">{c.phone}</bdi>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
