import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { listRentals } from "@/server/repo";
import { AddButton, Empty, PageTitle } from "@/components/admin/ui";
import { RentalCard } from "@/components/admin/RentalCard";
import { cn } from "@/lib/format";

export const metadata = { title: "השכרות" };

const tabs = [
  { id: "active", he: "פעילות" },
  { id: "request", he: "בקשות מהאתר" },
  { id: "done", he: "הסתיימו" },
] as const;

export default async function RentalsPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  await requireAdmin();
  const { f = "active" } = await searchParams;
  const filter = (tabs.find((t) => t.id === f)?.id ?? "active") as (typeof tabs)[number]["id"];
  const rentals = await listRentals(filter);
  return (
    <>
      <PageTitle title="השכרות" action={<AddButton href="/admin/rentals/new" label="השכרה" />} />
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {tabs.map((t) => (
          <Link key={t.id} href={`/admin/rentals?f=${t.id}`} className={cn("rounded-full border px-4 py-1.5 text-[0.85rem] whitespace-nowrap", filter === t.id ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>
            {t.he}
          </Link>
        ))}
      </div>
      {rentals.length === 0 ? (
        <Empty title="אין כאן השכרות">{filter === "request" && <p>בקשות שלקוחות שולחות מהאתר יופיעו כאן לאישור.</p>}</Empty>
      ) : (
        <ul className="space-y-2">{rentals.map((r) => <li key={r.id}><RentalCard r={r} /></li>)}</ul>
      )}
    </>
  );
}
