import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRental } from "@/server/repo";
import { listPayments, listCharges } from "@/server/rentals";
import { PrintButton } from "@/components/admin/PrintButton";
import { brand } from "@/config/brand";
import { balanceOf, chargeKindHe, formatDate, paymentKindHe, paymentMethodHe } from "@/lib/rental";
import { formatPrice } from "@/lib/format";

export const metadata = { title: "אישור תשלום" };

const day = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", year: "numeric" }).format(new Date(iso));

/**
 * A payment confirmation (not a tax invoice — invoicing is Keren's decision, so no tax wording here).
 * Printed or saved as PDF from the browser.
 */
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [r, payments, charges] = await Promise.all([getRental(id), listPayments(id), listCharges(id)]);
  if (!r) notFound();
  const money = payments.filter((p) => !p.removed_at && p.kind !== "deposit_hold" && p.kind !== "deposit_release");
  const balance = balanceOf(r, r.charges);
  const row = "flex justify-between gap-4 py-1";
  return (
    <>
      <style>{`@media print { header, nav, .no-print { display: none !important } main { padding: 0 !important; max-width: none !important } body { background: #fff } }`}</style>
      <div className="no-print mb-4 flex items-center justify-between gap-2">
        <Link href={`/admin/rentals/${id}`} className="text-[0.92rem] underline underline-offset-4">→ חזרה להשכרה</Link>
        <PrintButton />
      </div>
      <div className="space-y-6 rounded-2xl bg-white p-5 text-[0.95rem] print:p-0">
        <header>
          <p className="latin text-[0.8rem] tracking-[0.3em] text-taupe">{brand.name}</p>
          <h1 className="display mt-2 text-[1.8rem]">אישור תשלום</h1>
          <p className="text-[0.9rem] text-mocha">(אינו חשבונית מס)</p>
        </header>
        <section>
          <p>השכרה #{r.number} · {r.customer?.name}</p>
          <p className="text-mocha">אירוע: {formatDate(r.event_date)}</p>
          <p className="text-mocha">{r.lines.map((l) => l.item?.title).filter(Boolean).join(", ")}</p>
        </section>
        <section className="tabular-nums">
          <div className={row}><span>השכרה</span><span>{formatPrice(r.total)}</span></div>
          {charges.map((c) => <div key={c.id} className={row}><span>{chargeKindHe[c.kind] ?? "חיוב"}{c.note && ` (${c.note})`}</span><span>{formatPrice(c.amount)}</span></div>)}
          {r.credit_used > 0 && <div className={row}><span>שולם מזיכוי</span><span>−{formatPrice(r.credit_used)}</span></div>}
        </section>
        <section>
          <h2 className="mb-1 text-[1.05rem]">תשלומים</h2>
          {money.length === 0 && <p className="text-taupe">לא נרשמו תשלומים.</p>}
          {money.map((p) => (
            <div key={p.id} className={`${row} tabular-nums`}>
              <span>{day(p.created_at)} · {paymentKindHe[p.kind] ?? "תשלום"}{p.method && ` · ${paymentMethodHe[p.method] ?? p.method}`}</span>
              <span>{p.amount < 0 ? "−" : ""}{formatPrice(Math.abs(p.amount))}</span>
            </div>
          ))}
          <div className={`${row} mt-2 border-t border-espresso/15 pt-2 text-[1.05rem] tabular-nums`}>
            {r.status === "cancelled" && balance >= 0
              ? <span>ההשכרה בוטלה — אין יתרה לתשלום</span>
              : <><span>{balance > 0 ? "נשאר לתשלום" : balance < 0 ? "להחזר" : "שולם במלואו"}</span><span>{balance ? formatPrice(Math.abs(balance)) : "✓"}</span></>}
          </div>
        </section>
        <p className="text-[0.8rem] text-taupe">הופק {day(new Date().toISOString())}</p>
      </div>
    </>
  );
}
