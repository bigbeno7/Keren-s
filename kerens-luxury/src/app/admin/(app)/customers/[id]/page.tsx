import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle, Phone } from "lucide-react";
import { getCustomer, rentalsForCustomer, leadsForCustomer, listCustomers } from "@/server/repo";
import { CustomerTools } from "@/components/admin/CustomerTools";
import { creditsFor } from "@/server/rentals";
import { LeadCard } from "@/components/admin/LeadCard";
import { CustomerForm } from "@/components/admin/CustomerForm";
import { Card, Chip, PageTitle, btnGhost, AddButton } from "@/components/admin/ui";
import { rentalStatus, paymentStatus } from "@/components/admin/labels";
import { waTo } from "@/components/admin/wa";
import { greetingMessage } from "@/lib/fitting";
import { formatDate, formatDateY, todayIL } from "@/lib/rental";
import { formatPrice } from "@/lib/format";

export const metadata = { title: "לקוחה" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [c, rentals, leads, credits, all] = await Promise.all([getCustomer(id), rentalsForCustomer(id), leadsForCustomer(id), creditsFor(id), listCustomers()]);
  if (!c) notFound();
  const today = todayIL();
  const active = credits.filter((x) => x.expires_at >= today && x.left > 0);
  const creditLeft = active.reduce((s, x) => s + x.left, 0);
  const wa = c.phone ? waTo(c.phone, greetingMessage(c.name.split(" ")[0])) : null;
  // Money actually kept: payments minus refunds, on every rental (a cancelled one may have kept its payment).
  const spent = rentals.reduce((s, r) => s + r.paid, 0);
  return (
    <>
      <PageTitle title={c.name} sub={`${rentals.length} השכרות · שולם ${formatPrice(spent)}`} action={<AddButton href={`/admin/rentals/new?customer=${c.id}`} label="השכרה" />} />
      {creditLeft > 0 && (
        <p className="mb-4"><Chip tone="bg-[#e3e9dd] text-[#3d5230]">זיכוי פעיל {formatPrice(creditLeft)} עד {formatDateY(active[0].expires_at)}</Chip></p>
      )}
      {c.phone && (
        <div className="mb-5 grid grid-cols-2 gap-2">
          <a href={`tel:${c.phone}`} className={btnGhost}><Phone strokeWidth={1.4} className="h-4 w-4" /> חיוג</a>
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={btnGhost}><MessageCircle strokeWidth={1.4} className="h-4 w-4" /> וואטסאפ</a>}
        </div>
      )}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[1.1rem]">פניות ומדידות</h2>
        <Link href={`/admin/leads/new?customer=${c.id}`} className="text-[0.9rem] underline underline-offset-4">+ פנייה</Link>
      </div>
      {leads.length === 0 ? (
        <p className="mb-8 text-[0.95rem] text-taupe">אין פניות.</p>
      ) : (
        <ul className="mb-8 space-y-2">{leads.map((l) => <li key={l.id}><LeadCard l={l} /></li>)}</ul>
      )}
      <h2 className="mb-3 text-[1.1rem]">השכרות</h2>
      {rentals.length === 0 ? (
        <p className="mb-8 text-[0.95rem] text-taupe">עוד אין השכרות.</p>
      ) : (
        <ul className="mb-8 space-y-2">
          {rentals.map((r) => (
            <li key={r.id}>
              <Link href={`/admin/rentals/${r.id}`}>
                <Card className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.92rem]">#{r.number} · {formatDate(r.event_date)}</span>
                    <Chip tone={rentalStatus[r.status].tone}>{rentalStatus[r.status].he}</Chip>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[0.88rem] text-taupe">
                    <span className="line-clamp-1">{r.lines.map((l) => l.item?.title).filter(Boolean).join(", ")}</span>
                    <Chip tone={paymentStatus[r.payment_status].tone}>{paymentStatus[r.payment_status].he}</Chip>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mb-3 text-[1.1rem]">פרטים</h2>
      <CustomerForm customer={c} />
      <CustomerTools customer={c} others={all} canDelete={!rentals.length && !leads.length && !credits.length} />
    </>
  );
}
