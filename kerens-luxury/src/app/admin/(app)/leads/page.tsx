import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { listLeads } from "@/server/repo";
import { AddButton, Empty, PageTitle } from "@/components/admin/ui";
import { LeadCard } from "@/components/admin/LeadCard";
import { nowIL } from "@/lib/fitting";
import { cn } from "@/lib/format";

export const metadata = { title: "פניות" };

const tabs = [
  { id: "open", he: "פתוחות" },
  { id: "closed", he: "נסגרו" },
] as const;

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  await requireAdmin();
  const { f = "open" } = await searchParams;
  const filter = f === "closed" ? "closed" : "open";
  const leads = await listLeads(filter);
  const now = nowIL();
  return (
    <>
      <PageTitle title="פניות ומדידות" sub="לקוחות שפנו ועוד לא בחרו פריט" action={<AddButton href="/admin/leads/new" label="פנייה" />} />
      <Link href="/admin/leads/new" className="mb-4 flex items-center justify-between rounded-xl bg-cream px-4 py-3 text-[0.92rem]">
        <span>לקוחה כתבה בוואטסאפ? מדביקים את ההודעה והפנייה נפתחת</span><span className="text-taupe">←</span>
      </Link>
      <div className="mb-4 flex gap-2">
        {tabs.map((t) => (
          <Link key={t.id} href={`/admin/leads?f=${t.id}`} className={cn("rounded-full border px-4 py-1.5 text-[0.92rem]", filter === t.id ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>
            {t.he}
          </Link>
        ))}
      </div>
      {leads.length === 0 ? (
        <Empty title={filter === "open" ? "אין פניות פתוחות" : "עוד אין פניות סגורות"}>
          {filter === "open" && <p>לקוחה כתבה בוואטסאפ או באינסטגרם? פותחים לה פנייה, קובעים מדידה, וכשהיא בוחרת פריט, הופכים את הפנייה להשכרה.</p>}
        </Empty>
      ) : (
        <ul className="space-y-2">{leads.map((l) => <li key={l.id}><LeadCard l={l} now={now} /></li>)}</ul>
      )}
    </>
  );
}
