import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { listLeads, countLeads, type LeadFilter } from "@/server/repo";
import { AddButton, Empty, PageTitle } from "@/components/admin/ui";
import { LeadCard } from "@/components/admin/LeadCard";
import { nowIL } from "@/lib/fitting";
import { cn } from "@/lib/format";

export const metadata = { title: "פניות" };

const tabs: { id: LeadFilter; he: string; empty: string }[] = [
  { id: "open", he: "פתוחות", empty: "אין פניות פתוחות" },
  { id: "unseen", he: "חדש", empty: "אין חדש. הכול נקרא 🤍" },
  { id: "soon", he: "מדידות קרובות", empty: "אין מדידות קבועות" },
  { id: "decide", he: "מה הוחלט?", empty: "אין מדידות שמחכות להחלטה" },
  { id: "follow", he: "לחזור אליהן", empty: "אין למי לחזור היום" },
  { id: "closed", he: "נסגרו", empty: "עוד אין פניות סגורות" },
];

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  await requireAdmin();
  const { f = "open" } = await searchParams;
  const filter = tabs.find((t) => t.id === f)?.id ?? "open";
  const now = nowIL();
  const [leads, counts] = await Promise.all([listLeads(filter, now), countLeads(now)]);
  return (
    <>
      <PageTitle title="פניות ומדידות" sub="לקוחות שפנו ועוד לא בחרו פריט" action={<AddButton href="/admin/leads/new" label="פנייה" />} />
      <Link href="/admin/leads/new" className="mb-4 flex items-center justify-between rounded-xl bg-cream px-4 py-3 text-[0.92rem]">
        <span>לקוחה כתבה בוואטסאפ? מדביקים את ההודעה והפנייה נפתחת</span><span className="text-taupe">←</span>
      </Link>
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {tabs.map((t) => (
          <Link key={t.id} href={`/admin/leads?f=${t.id}`} className={cn("flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[0.92rem]", filter === t.id ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>
            {t.he}
            {t.id !== "closed" && (counts[t.id] ?? 0) > 0 && <span className={cn("tabular-nums text-[0.8rem]", filter === t.id ? "text-ivory/70" : "text-taupe")}>{counts[t.id]}</span>}
          </Link>
        ))}
      </div>
      {leads.length === 0 ? (
        <Empty title={tabs.find((t) => t.id === filter)!.empty}>
          {filter === "open" && <p>לקוחה כתבה בוואטסאפ או באינסטגרם? פותחים לה פנייה, קובעים מדידה, וכשהיא בוחרת פריט, הופכים את הפנייה להשכרה.</p>}
        </Empty>
      ) : (
        <ul className="space-y-2">{leads.map((l) => <li key={l.id}><LeadCard l={l} now={now} /></li>)}</ul>
      )}
    </>
  );
}
