import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRental } from "@/server/repo";
import { currentContract, listCharges } from "@/server/rentals";
import { contractSnapshotFor } from "@/server/contract";
import { ContractView } from "@/components/ContractView";
import { PrintButton } from "@/components/admin/PrintButton";
import { noteCls } from "@/components/admin/ui";
import type { ContractSnapshot } from "@/lib/contract";

export const metadata = { title: "חוזה השכרה" };

/** Print view: the browser's print dialog saves it as PDF (no paid service). */
export default async function ContractPrintPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const r = await getRental(id);
  if (!r) notFound();
  const c = await currentContract(id);
  let s: ContractSnapshot | null = null;
  try { s = c ? (JSON.parse(c.snapshot) as ContractSnapshot) : null; } catch { s = null; }
  const preview = !s;
  if (!s) s = contractSnapshotFor(r, await listCharges(id));
  return (
    <>
      <style>{`@media print { header, nav, .no-print { display: none !important } main { padding: 0 !important; max-width: none !important } body { background: #fff } }`}</style>
      <div className="no-print mb-4 flex items-center justify-between gap-2">
        <Link href={`/admin/rentals/${id}`} className="text-[0.92rem] underline underline-offset-4">→ חזרה להשכרה</Link>
        <PrintButton />
      </div>
      {preview && <p className={`${noteCls} no-print mb-4`}>עוד לא הופק חוזה — זו תצוגה של החוזה כפי שייראה עכשיו.</p>}
      {r.contract.state.startsWith("stale") ? (
        <p className="no-print mb-4 rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.92rem] text-[#7a3a24]">זה החוזה הקודם — הוא לא תואם להשכרה כפי שהיא עכשיו (פריטים, תאריכים או סכום השתנו). הפיקי חוזה מעודכן מעמוד ההשכרה.</p>
      ) : c && !c.signed_at && <p className={`${noteCls} no-print mb-4`}>החוזה נשלח וממתין לחתימה.</p>}
      <div className="rounded-2xl bg-white p-5 print:p-0">
        <ContractView s={s} signed={c?.signed_at ? { at: c.signed_at, name: c.signed_name, ip: c.signed_ip } : undefined} />
        {!c?.signed_at && (
          <div className="mt-10 grid grid-cols-2 gap-8 text-[0.9rem]">
            <p className="border-t border-espresso/40 pt-2">חתימת השוכרת</p>
            <p className="border-t border-espresso/40 pt-2">תאריך</p>
          </div>
        )}
      </div>
    </>
  );
}
