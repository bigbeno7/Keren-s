import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { listCustomers } from "@/server/repo";
import { AddButton, Card, Empty, PageTitle, inputCls } from "@/components/admin/ui";

export const metadata = { title: "לקוחות" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const { q = "" } = await searchParams;
  const customers = await listCustomers(q);
  return (
    <>
      <PageTitle title="לקוחות" sub={`${customers.length} ${q ? "תוצאות" : "לקוחות"}`} action={<AddButton href="/admin/customers/new" label="לקוחה" />} />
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
