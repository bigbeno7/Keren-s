import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRental, listItems, setPrices, getCustomer } from "@/server/repo";
import { RentalForm } from "@/components/admin/RentalForm";
import { PageTitle, Empty } from "@/components/admin/ui";

export const metadata = { title: "עריכת השכרה" };

export default async function EditRentalPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const r = await getRental(id);
  if (!r) notFound();
  if (r.status === "returned" || r.status === "cancelled") {
    return (
      <>
        <PageTitle title={`השכרה #${r.number}`} />
        <Empty title="ההשכרה הסתיימה"><p>אי אפשר לערוך השכרה שהוחזרה או בוטלה. <Link href={`/admin/rentals/${id}`} className="underline">חזרה להשכרה</Link></p></Empty>
      </>
    );
  }
  const [items, prices, customer] = await Promise.all([listItems(), setPrices(), getCustomer(r.customer_id)]);
  // A piece that was archived meanwhile still belongs to this rental.
  // Pieces already in the rental keep the price agreed with her, even if the catalog price changed since.
  const agreed = Object.fromEntries(r.lines.map((l) => [l.item_id, l.list_price]));
  const all = [...items, ...r.lines.map((l) => l.item).filter((i): i is NonNullable<typeof i> => !!i && !items.some((x) => x.id === i.id))]
    .map((i) => (agreed[i.id] ? { ...i, rental_price: agreed[i.id] } : i));
  return (
    <>
      <PageTitle title={`עריכת השכרה #${r.number}`} sub="שינוי פריטים, תאריכים, ימים נוספים ומחיר" />
      <RentalForm
        mode="edit"
        customers={customer ? [customer] : []}
        items={all}
        setPrices={prices}
        initial={{
          rentalId: r.id, status: r.status, customer_id: r.customer_id,
          event_date: r.event_date, pickup_date: r.pickup_date, return_date: r.return_date,
          item_ids: r.lines.map((l) => l.item_id),
          adjustment: r.adjustment, adjustment_note: r.adjustment_note,
          deposit: r.deposit_amount >= 0 ? r.deposit_amount : null,
          use_credit: r.credit_used > 0, notes: r.notes, total: r.total, hold_taken: !!r.deposit_held,
        }}
      />
    </>
  );
}
