import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { listCustomers, listSubscribers } from "@/server/repo";
import { AddButton, Card, Empty, PageTitle, inputCls } from "@/components/admin/ui";

export const metadata = { title: "לקוחות" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const { q = "" } = await searchParams;
  const [customers, subs] = await Promise.all([listCustomers(q), listSubscribers()]);
  return (
    <>
      <PageTitle title="לקוחות" sub={`${customers.length} ${q ? "תוצאות" : "לקוחות"}`} action={<AddButton href="/admin/customers/new" label="לקוחה" />} />
      <Link href="/admin/subscribers" className="mb-3 flex items-center justify-between rounded-xl bg-cream px-4 py-3 text-[0.92rem]">
        <span>רשימת תפוצה במייל</span><span className="text-taupe">{subs.length} כתובות ←</span>
      </Link>
      <form className="mb-4">
        <input name="q" defaultValue={q} type="search" placeholder="חיפוש לפי שם או טלפון" className={inputCls} />
      </form>
      {customers.length === 0 ? (
        <Empty title={q ? "לא נמצאו לקוחות" : "עוד אין לקוחות"}>
          <p>לקוחות נוספות כאן אוטומטית כשהן שולחות בקשה מהאתר, או ידנית בכפתור למעלה.</p>
        </Empty>
      ) : (
        <ul className="space-y-2">
          {customers.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/customers/${c.id}`}>
                <Card className="flex items-center justify-between py-3.5">
                  <span>{c.name}</span>
                  <bdi dir="ltr" className="text-[0.92rem] text-taupe tabular-nums">{c.phone}</bdi>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
