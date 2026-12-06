import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRental, getSettings } from "@/server/repo";
import { RentalActions } from "@/components/admin/RentalActions";
import { Card, Chip, PageTitle } from "@/components/admin/ui";
import { rentalStatus, paymentStatus } from "@/components/admin/labels";
import { formatDate } from "@/lib/rental";
import { formatPrice } from "@/lib/format";

export const metadata = { title: "השכרה" };

export default async function RentalPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [r, settings] = await Promise.all([getRental(id), getSettings()]);
  if (!r) notFound();
  return (
    <>
      <PageTitle title={`השכרה #${r.number}`} sub={r.source === "site" ? "בקשה מהאתר" : undefined} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Chip tone={rentalStatus[r.status].tone}>{rentalStatus[r.status].he}</Chip>
        <Chip tone={paymentStatus[r.payment_status].tone}>{paymentStatus[r.payment_status].he}</Chip>
      </div>
      <Card className="mb-4">
        {r.customer && (
          <Link href={`/admin/customers/${r.customer.id}`} className="flex items-center justify-between border-b border-espresso/8 pb-3">
            <span className="text-[1.05rem]">{r.customer.name}</span>
            <bdi dir="ltr" className="text-[0.85rem] text-taupe">{r.customer.phone}</bdi>
          </Link>
        )}
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 pt-3 text-[0.9rem]">
          <dt className="text-taupe">אירוע</dt><dd>{formatDate(r.event_date)}</dd>
          <dt className="text-taupe">איסוף</dt><dd>{formatDate(r.pickup_date)}</dd>
          <dt className="text-taupe">החזרה</dt><dd>{formatDate(r.return_date)}</dd>
        </dl>
        <ul className="mt-4 space-y-2">
          {r.lines.map((l) => (
            <li key={l.item_id} className="flex items-center gap-3">
              <div className="h-16 w-13 shrink-0 overflow-hidden rounded-lg bg-cream" style={{ width: 52 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {l.item?.images[0] && <img src={`${l.item.images[0]}?w=640`} alt="" className="h-full w-full object-cover" />}
              </div>
              <Link href={l.item ? `/admin/items/${l.item.id}` : "#"} className="flex-1 text-[0.9rem]">{l.item?.title ?? "פריט שנמחק"}{l.item?.size && <span className="text-taupe"> · {l.item.size}</span>}</Link>
              <span className="text-[0.85rem] tabular-nums">{formatPrice(l.price)}</span>
            </li>
          ))}
        </ul>
        {r.notes && <p className="mt-4 rounded-xl bg-cream px-3 py-2 text-[0.85rem] text-mocha">{r.notes}</p>}
      </Card>
      <RentalActions r={r} paymentLink={settings.payment_link} paymentNote={settings.payment_note} />
    </>
  );
}
