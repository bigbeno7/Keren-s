import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { Camera, CalendarPlus, MessageSquareHeart, UserPlus } from "lucide-react";
import { dashboard, ensureLeadToken, type LeadFull, type RentalFull } from "@/server/repo";
import { nextBookings, creditsExpiring, openBlocks } from "@/server/rentals";
import { Card } from "@/components/admin/ui";
import { RentalCard } from "@/components/admin/RentalCard";
import { LeadCard } from "@/components/admin/LeadCard";
import { CallButtons, LeadWaButton, CloseLeadButton, CloseTodayButton } from "@/components/admin/LeadQuick";
import { nowIL, reminderMessage, followUpMessage, thinkingMessage, noShowMessage, splitFitting } from "@/lib/fitting";
import { addDays, formatDate, formatDateY } from "@/lib/rental";
import { brand } from "@/config/brand";
import { formatPrice } from "@/lib/format";

export const metadata = { title: "ראשי" };

/** Today in Israel, regardless of the server's time zone. */
const todayIL = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());

const firstOf = (l: LeadFull) => (l.contact_name || l.customer?.name || "").split(" ")[0];
const linkOf = async (l: LeadFull) => `${brand.siteUrl}/i/${l.token || (await ensureLeadToken(l.id))}`;

/** One line of today's agenda: time, who, what to prepare. */
type AgendaRow = { at: string; kind: "fitting" | "pickup" | "return"; lead?: LeadFull; rental?: RentalFull };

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
  const tomorrow = addDays(today, 1);
  // Fittings: past without an outcome / today / tomorrow / later this week.
  const overdue = d.fittings.filter((l) => l.fitting_at < now);
  const todayF = d.fittings.filter((l) => l.fitting_at >= now && l.fitting_at.slice(0, 10) === today);
  const tomorrowF = d.fittings.filter((l) => l.fitting_at.slice(0, 10) === tomorrow);
  const laterF = d.fittings.filter((l) => l.fitting_at.slice(0, 10) > tomorrow);
  const agenda: AgendaRow[] = [
    ...todayF.map((l) => ({ at: splitFitting(l.fitting_at).time, kind: "fitting" as const, lead: l })),
    ...d.pickups.filter((r) => r.pickup_date === today).map((r) => ({ at: "", kind: "pickup" as const, rental: r })),
    ...d.returns.filter((r) => r.return_date === today).map((r) => ({ at: "", kind: "return" as const, rental: r })),
  ].sort((a, b) => (a.at || "99").localeCompare(b.at || "99"));
  const links = new Map(await Promise.all([...tomorrowF, ...d.follow, ...todayF].map(async (l) => [l.id, await linkOf(l)] as const)));
  const ageDays = (iso: string) => Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  const hour = Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Jerusalem", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const hello = hour < 12 ? "בוקר טוב" : hour < 18 ? "צהריים טובים" : "ערב טוב";
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h1 className="display text-[2rem]">{hello}, קרן</h1>
        <Link href="/admin/help" aria-label="עזרה ומדריכים" title="עזרה ומדריכים" className="mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full border border-espresso/15 bg-white text-[1.05rem] text-mocha active:bg-cream">?</Link>
      </div>
      <p className="text-[0.95rem] text-taupe">
        {d.counts.active} השכרות פעילות · {d.counts.published} פריטים באתר · {d.counts.customers} לקוחות
      </p>

      <div className="mt-5 grid grid-cols-2 gap-2">
        {[
          { href: "/admin/rentals/new", he: "השכרה חדשה", icon: CalendarPlus },
          { href: "/admin/leads/new", he: "פנייה חדשה", icon: MessageSquareHeart },
          { href: "/admin/customers/new", he: "לקוחה חדשה", icon: UserPlus },
          { href: "/admin/items/new", he: "פריט חדש", icon: Camera },
        ].map((a) => (
          <Link key={a.href} href={a.href}>
            <Card className="flex items-center justify-center gap-2.5 py-3.5 text-center text-[0.92rem] active:bg-cream">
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

      <section className="mt-7">
        <h2 className="mb-2.5 flex items-center gap-2 text-[1.05rem]">
          היום
          {agenda.length > 0 && <span className="rounded-full bg-espresso px-2 py-0.5 text-[0.8rem] text-ivory">{agenda.length}</span>}
        </h2>
        {agenda.length === 0 ? <p className="text-[0.92rem] text-taupe">אין מדידות, איסופים או החזרות היום.</p> : (
          <ul className="space-y-2">
            {agenda.map((a) => a.lead ? (
              <li key={a.lead.id}>
                <Card className="flex items-center gap-3 py-3">
                  <span className="latin w-14 shrink-0 text-[1.15rem] tabular-nums">{a.at}</span>
                  <Link href={`/admin/leads/${a.lead.id}`} className="min-w-0 flex-1">
                    <p className="truncate text-[0.95rem]">מדידה · {a.lead.customer?.name ?? "—"}</p>
                    <p className="truncate text-[0.85rem] text-taupe">{a.lead.pieces.length ? `להכין: ${a.lead.pieces.map((p) => p.title).join(", ")}` : a.lead.wanted || "לא נבחרו פריטים להכין"}</p>
                  </Link>
                  <CallButtons phone={a.lead.customer?.phone ?? ""} text={`היי ${firstOf(a.lead)}, כאן קרן 🤍 מחכה לך למדידה ב-${a.at}. את בדרך?`} />
                </Card>
              </li>
            ) : a.rental ? (
              <li key={a.kind + a.rental.id}><RentalCard r={a.rental} show={a.kind === "pickup" ? "pickup" : "return"} /></li>
            ) : null)}
          </ul>
        )}
        <div className="mt-2"><CloseTodayButton date={today} /></div>
      </section>

      {overdue.length > 0 && (
        <Section title="מדידות שעברו · מה הוחלט?" empty="" count={overdue.length}>
          {overdue.map((l) => <li key={l.id}><LeadCard l={l} now={now} /></li>)}
        </Section>
      )}

      <Section title="מדידות מחר" empty="אין מדידות מחר." count={tomorrowF.length}>
        {tomorrowF.map((l) => (
          <li key={l.id}>
            <Card className="flex items-center gap-3 py-3">
              <span className="latin w-14 shrink-0 text-[1.15rem] tabular-nums">{splitFitting(l.fitting_at).time}</span>
              <Link href={`/admin/leads/${l.id}`} className="min-w-0 flex-1 truncate text-[0.95rem]">{l.customer?.name ?? "—"}</Link>
              <LeadWaButton id={l.id} phone={l.customer?.phone ?? ""} what="reminder" label="תזכורת" done={l.reminded_at ? "נשלחה ✓" : undefined}
                text={reminderMessage(firstOf(l), l.fitting_at, links.get(l.id) ?? "")} />
            </Card>
          </li>
        ))}
      </Section>

      {d.follow.length > 0 && (
        <Section title="לחזור אליהן" empty="" count={d.follow.length}>
          {d.follow.map((l) => (
            <li key={l.id}>
              <Card className="py-3">
                <Link href={`/admin/leads/${l.id}`} className="block">
                  <p className="truncate text-[0.95rem]">{l.customer?.name ?? "—"}</p>
                  <p className="truncate text-[0.85rem] text-taupe">
                    {l.outcome === "no_show" ? "לא הגיעה למדידה" : l.outcome === "came" ? "הייתה במדידה, חושבת" : l.link_sent_at ? `הקישור נשלח לפני ${ageDays(l.link_sent_at)} ימים · ${l.opened_at ? "נפתח" : "לא נפתח"}` : "לחזור אליה"}
                    {l.wanted && ` · ${l.wanted}`}
                  </p>
                </Link>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <LeadWaButton id={l.id} phone={l.customer?.phone ?? ""} what="followup" label="הודעת המשך"
                    text={(l.outcome === "no_show" ? noShowMessage : l.outcome === "came" ? thinkingMessage : followUpMessage)(firstOf(l), links.get(l.id) ?? "")} />
                  <CloseLeadButton id={l.id} />
                </div>
              </Card>
            </li>
          ))}
        </Section>
      )}

      <Section title="פניות בלי מדידה" empty="כל הפניות טופלו." count={d.leads.length}>
        {d.leads.map((l) => <li key={l.id}><LeadCard l={l} now={now} /></li>)}
      </Section>
      <Section title="בקשות חדשות מהאתר" empty="אין בקשות שממתינות." count={d.requests.length}>
        {d.requests.map((r) => {
          // Requests hold the pieces on the public calendar: old ones need a decision.
          const waiting = ageDays(r.created_at);
          return <li key={r.id}><RentalCard r={r} note={waiting >= 2 ? `ממתינה ${waiting} ימים · לאשר או לבטל` : undefined} /></li>;
        })}
      </Section>
      <Section title="איסופים מחר" empty="אין איסופים מחר." count={d.pickups.filter((r) => r.pickup_date !== today).length}>
        {d.pickups.filter((r) => r.pickup_date !== today).map((r) => <li key={r.id}><RentalCard r={r} show="pickup" /></li>)}
      </Section>
      <Section title="החזרות מחר" empty="אין החזרות מחר." count={d.returns.filter((r) => r.return_date !== today).length}>
        {d.returns.filter((r) => r.return_date !== today).map((r) => <li key={r.id}><RentalCard r={r} show="return" /></li>)}
      </Section>
      {laterF.length > 0 && (
        <details className="mt-7">
          <summary className="flex h-11 cursor-pointer items-center gap-2 text-[1.05rem]">
            מדידות בהמשך השבוע <span className="rounded-full bg-linen px-2 py-0.5 text-[0.8rem]">{laterF.length}</span>
          </summary>
          <ul className="mt-2 space-y-2">{laterF.map((l) => <li key={l.id}><LeadCard l={l} now={now} /></li>)}</ul>
        </details>
      )}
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
