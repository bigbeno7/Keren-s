import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLead, listCustomers, listItems, ensureLeadToken, markLeadSeen, leadIsUnseen, leadsForCustomer } from "@/server/repo";
import { brand } from "@/config/brand";
import { LeadForm } from "@/components/admin/LeadForm";
import { LeadActions } from "@/components/admin/LeadActions";
import { Card, Chip, PageTitle } from "@/components/admin/ui";
import { leadStatus } from "@/components/admin/labels";
import { formatDate } from "@/lib/rental";
import { formatFitting, nowIL } from "@/lib/fitting";

export const metadata = { title: "פנייה" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [l, customers, items] = await Promise.all([getLead(id), listCustomers(), listItems()]);
  if (!l) notFound();
  const token = await ensureLeadToken(l.id);
  const fresh = leadIsUnseen(l) && !!l.customer_action;
  await markLeadSeen(l.id);
  const others = (await leadsForCustomer(l.customer_id)).filter((x) => x.id !== l.id && (x.status === "new" || x.status === "fitting"));
  const outcomeHe = l.outcome === "no_show" ? "לא הגיעה למדידה" : l.outcome === "came" ? "הגיעה למדידה" : "";
  return (
    <>
      <PageTitle title={l.customer?.name ?? "פנייה"} sub={`פנתה ${formatDate(l.created_at.slice(0, 10))}${l.source ? ` · ${l.source}` : ""}`} />
      <div className="mb-4"><Chip tone={leadStatus[l.status].tone}>{leadStatus[l.status].he}</Chip></div>
      {l.customer_action && (
        <p className={`mb-4 rounded-xl px-4 py-3 text-[0.92rem] ${fresh ? "bg-[#dfe6ef] text-[#2f4560]" : "bg-cream text-mocha"}`}>
          {fresh && "חדש: "}{(l.contact_name || l.customer?.name || "").split(" ")[0]} {l.customer_action} (דרך הקישור האישי)
        </p>
      )}
      <Card className="mb-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-[0.9rem]">
          <dt className="text-taupe">מחפשת</dt><dd>{l.wanted || "—"}</dd>
          <dt className="text-taupe">אירוע</dt><dd>{l.event_date ? formatDate(l.event_date) : "—"}</dd>
          <dt className="text-taupe">מדידה</dt><dd>{l.fitting_at ? formatFitting(l.fitting_at) : "עוד לא נקבעה"}</dd>
          {outcomeHe && <><dt className="text-taupe">תוצאה</dt><dd>{outcomeHe}</dd></>}
          {l.status === "lost" && l.lost_reason && <><dt className="text-taupe">סיבה</dt><dd>{l.lost_reason}</dd></>}
          {l.follow_up_at && l.status === "new" && <><dt className="text-taupe">לחזור</dt><dd>{formatDate(l.follow_up_at)}</dd></>}
        </dl>
        {l.customer && <Link href={`/admin/customers/${l.customer.id}`} className="mt-3 inline-block text-[0.9rem] underline underline-offset-4">לכרטיס הלקוחה</Link>}
      </Card>
      <LeadActions l={l} link={`${brand.siteUrl}/i/${token}`} now={nowIL()} others={others.map((o) => ({ id: o.id, created_at: o.created_at }))} />
      <h2 className="mb-3 text-[1.1rem]">עריכה</h2>
      <LeadForm key={l.updated_at} lead={l} customers={customers} items={items} />
    </>
  );
}
