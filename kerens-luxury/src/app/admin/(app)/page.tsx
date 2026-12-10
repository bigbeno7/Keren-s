import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { Camera, CalendarPlus, MessageSquareHeart } from "lucide-react";
import { dashboard } from "@/server/repo";
import { nextBookings, creditsExpiring, openBlocks } from "@/server/rentals";
import { Card } from "@/components/admin/ui";
import { RentalCard } from "@/components/admin/RentalCard";
import { LeadCard } from "@/components/admin/LeadCard";
import { nowIL } from "@/lib/fitting";
import { addDays, formatDate, formatDateY } from "@/lib/rental";
import { formatPrice } from "@/lib/format";

export const metadata = { title: "ראשי" };

/** Today in Israel, regardless of the server's time zone. */
const todayIL = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());

function Section({ title, empty, children, count }: { title: string; empty: string; children: React.ReactNode; count: number }) {
  return (
    <section className="mt-7">
      <h2 className="mb-2.5 flex items-center gap-2 text-[1.05rem]">
        {title}
        {count > 0 && <span className="rounded-full bg-espresso px-2 py-0.5 text-[0.8rem] text-ivory">{count}</span>}
      </h2>
      {count === 0 ? <p className="text-[0.92rem] text-taupe">{empty}</p> : <ul className="space-y-2">{children}</ul>}
    </section>
  );
}

export default async function Dashboard() {
  await requireAdmin();
  const today = todayIL();
  const d = await dashboard(today, addDays(today, 1), addDays(today, 8));
  const [credits, blocks, waiting] = await Promise.all([
    creditsExpiring(today, addDays(today, 30)).catch(() => []),
    openBlocks().catch(() => []),
    // Late pieces someone else picks up within two days.
    Promise.all(d.late.map((r) => nextBookings(r.lines.map((l) => l.item_id), today, r.id).then((w) => w.filter((x) => x.pickup_date <= addDays(today, 2))))),
  ]);
  const now = nowIL();
  const hour = Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Jerusalem", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const hello = hour < 12 ? "בוקר טוב" : hour < 18 ? "צהריים טובים" : "ערב טוב";
  return (
    <>
      <h1 className="display text-[2rem]">{hello}, קרן</h1>
      <p className="text-[0.95rem] text-taupe">
        {d.counts.active} השכרות פעילות · {d.counts.published} פריטים באתר · {d.counts.customers} לקוחות
      </p>

      <div className="mt-5 grid grid-cols-3 gap-2">
        {[
          { href: "/admin/items/new", he: "פריט חדש", icon: Camera },
          { href: "/admin/rentals/new", he: "השכרה חדשה", icon: CalendarPlus },
          { href: "/admin/leads/new", he: "פנייה חדשה", icon: MessageSquareHeart },
        ].map((a) => (
          <Link key={a.href} href={a.href}>
            <Card className="flex flex-col items-center gap-2 py-4 text-center text-[0.9rem] active:bg-cream">
              <a.icon strokeWidth={1.3} className="h-6 w-6" />
              {a.he}
            </Card>
          </Link>
        ))}
      </div>

      {d.late.length > 0 && (
        <Section title="באיחור" empty="" count={d.late.length}>
          {d.late.map((r, i) => (
            <li key={r.id}>
              <RentalCard r={r} show="late" today={today} note={waiting[i].map((w) => `השכרה #${w.number} אוספת את ${r.lines.find((l) => l.item_id === w.item_id)?.item?.title ?? "הפריט"} ב${formatDate(w.pickup_date)}`).join(" · ") || undefined} />
            </li>
          ))}
        </Section>
      )}
      {d.noShow.length > 0 && (
        <Section title="לא נאספו" empty="" count={d.noShow.length}>
          {d.noShow.map((r) => <li key={r.id}><RentalCard r={r} show="noshow" today={today} /></li>)}
        </Section>
      )}

      <Section title="מדידות השבוע" empty="אין מדידות קבועות בשבוע הקרוב." count={d.fittings.length}>
        {d.fittings.map((l) => <li key={l.id}><LeadCard l={l} now={now} /></li>)}
      </Section>
      <Section title="פניות בלי מדידה" empty="כל הפניות טופלו." count={d.leads.length}>
        {d.leads.map((l) => <li key={l.id}><LeadCard l={l} /></li>)}
      </Section>
      <Section title="בקשות חדשות מהאתר" empty="אין בקשות שממתינות." count={d.requests.length}>
        {d.requests.map((r) => <li key={r.id}><RentalCard r={r} /></li>)}
      </Section>
      <Section title="איסופים היום ומחר" empty="אין איסופים ביומיים הקרובים." count={d.pickups.length}>
        {d.pickups.map((r) => <li key={r.id}><RentalCard r={r} show="pickup" /></li>)}
      </Section>
      <Section title="החזרות היום ומחר" empty="אין החזרות ביומיים הקרובים." count={d.returns.length}>
        {d.returns.map((r) => <li key={r.id}><RentalCard r={r} show="return" /></li>)}
      </Section>
      <Section title="ממתינות לתשלום" empty="הכול שולם 🤍" count={d.unpaid.length}>
        {d.unpaid.map((r) => <li key={r.id}><RentalCard r={r} /></li>)}
      </Section>
      {d.holds.length > 0 && (
        <Section title="מסגרות ביטחון לסגירה" empty="" count={d.holds.length}>
          {d.holds.map((r) => <li key={r.id}><RentalCard r={r} show="return" /></li>)}
        </Section>
      )}
      {blocks.length > 0 && (
        <Section title="בניקוי / בתיקון" empty="" count={blocks.length}>
          {blocks.map((b) => (
            <li key={b.id}>
              <Link href={`/admin/items/${b.item_id}`}>
                <Card className="flex items-center justify-between gap-3 py-3 text-[0.9rem]">
                  <span className="truncate">{b.title}</span>
                  <span className="shrink-0 text-taupe">{({ cleaning: "בניקוי", repair: "בתיקון", damaged: "פגום" } as Record<string, string>)[b.reason] ?? "חסום"} מ{formatDate(b.from_date)}</span>
                </Card>
              </Link>
            </li>
          ))}
        </Section>
      )}
      {credits.length > 0 && (
        <Section title="זיכויים שפגים בחודש הקרוב" empty="" count={credits.length}>
          {credits.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/customers/${c.customer_id}`}>
                <Card className="flex items-center justify-between gap-3 py-3 text-[0.9rem]">
                  <span className="truncate">{c.name}</span>
                  <span className="shrink-0 tabular-nums text-taupe">{formatPrice(c.left)} עד {formatDateY(c.expires_at)}</span>
                </Card>
              </Link>
            </li>
          ))}
        </Section>
      )}
    </>
  );
}
