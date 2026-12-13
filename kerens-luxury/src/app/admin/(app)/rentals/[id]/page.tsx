import { requireAdmin } from "@/server/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRental, getSettings, depositOf, leadForRental } from "@/server/repo";
import { listPayments, listCharges, listPhotos, listEvents, nextBookings, lateHolders, blocksOverlapping, rentalBlocks } from "@/server/rentals";
import { BlockRow } from "@/components/admin/BlockRow";
import { RentalActions } from "@/components/admin/RentalActions";
import { Card, Chip, PageTitle, noteCls, alertCls } from "@/components/admin/ui";
import { rentalStatus, paymentStatus } from "@/components/admin/labels";
import { formatDate, todayIL, daysBetween, balanceOf, addDays } from "@/lib/rental";
import { contractStateHe, conditionOutHe, conditionInHe } from "@/lib/contract";
import { formatPrice } from "@/lib/format";

export const metadata = { title: "השכרה" };

const when = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export default async function RentalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const [r, settings, payments, charges, photos, events, lead] = await Promise.all([getRental(id), getSettings(), listPayments(id), listCharges(id), listPhotos(id), listEvents(id), leadForRental(id)]);
  if (!r) notFound();
  const today = todayIL();
  const ids = r.lines.map((l) => l.item_id);
  const daysLate = r.status === "picked_up" && r.return_date < today ? daysBetween(r.return_date, today) : 0;
  // Who is waiting for these pieces / who still has them.
  const upcoming = r.status === "confirmed" || r.status === "request";
  const [waiting, holders, blocked] = await Promise.all([
    r.status === "picked_up" ? nextBookings(ids, today, r.id) : Promise.resolve([]),
    upcoming ? lateHolders(ids, today, r.id) : Promise.resolve([]),
    // A piece sent to cleaning / repair after it was booked here (blocks added on a return).
    upcoming ? blocksOverlapping(ids, r.pickup_date, r.return_date) : r.status === "returned" ? rentalBlocks(r.id) : Promise.resolve([]),
  ]);
  const soon = waiting.filter((w) => w.pickup_date <= addDays(today, 2));
  const title = (itemId: string) => r.lines.find((l) => l.item_id === itemId)?.item?.title ?? "הפריט";
  const counts = (stage: "pickup" | "return") => Object.fromEntries(ids.map((i) => [i, photos.filter((p) => p.item_id === i && p.stage === stage).length]));
  const extras = r.extra_days * r.extra_day_fee * r.lines.length;
  const balance = balanceOf(r, r.charges);

  return (
    <>
      <PageTitle title={`השכרה #${r.number}`} sub={r.source === "site" ? "בקשה מהאתר" : undefined} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Chip tone={rentalStatus[r.status].tone}>{rentalStatus[r.status].he}</Chip>
        {r.status !== "cancelled" && <Chip tone={paymentStatus[r.payment_status].tone}>{paymentStatus[r.payment_status].he}</Chip>}
        {r.status !== "cancelled" && r.status !== "request" && <Chip tone={contractStateHe[r.contract.state].tone}>{contractStateHe[r.contract.state].he}</Chip>}
        {daysLate > 0 && <Chip tone="bg-[#f4dcd3] text-[#7a3a24]">באיחור {daysLate} ימים</Chip>}
      </div>
      {r.status === "cancelled" && lead && (lead.status === "new" || lead.status === "fitting") && (
        <p className={`${noteCls} mb-3`}>הפנייה שלה נפתחה מחדש — <Link href={`/admin/leads/${lead.id}`} className="underline underline-offset-4">לפנייה</Link> (לקבוע מדידה או להציע פריט אחר)</p>
      )}
      {soon.map((w) => (
        <p key={w.id + w.item_id} className={`${alertCls} mb-3`}>
          <Link href={`/admin/rentals/${w.id}`} className="underline underline-offset-4">השכרה #{w.number}</Link> אוספת את {title(w.item_id)} ב{formatDate(w.pickup_date)}
        </p>
      ))}
      {holders.map((h) => (
        <p key={h.id + h.item_id} className={`${noteCls} mb-3`}>
          {title(h.item_id)} עוד אצל לקוחה אחרת — <Link href={`/admin/rentals/${h.id}`} className="underline underline-offset-4">השכרה #{h.number}</Link>, היה אמור לחזור ב{formatDate(h.return_date)}
        </p>
      ))}
      {blocked.length > 0 && (
        <div className="mb-3 space-y-2">
          {upcoming && <p className={alertCls}>פריט בהשכרה הזאת חסום בתאריכים שלה — לא יהיה זמין לאיסוף. כשהוא מוכן, סמני „חזר למלאי”.</p>}
          {blocked.map((b) => <BlockRow key={b.id} b={b} title={title(b.item_id)} />)}
        </div>
      )}
      <Card className="mb-4">
        {r.customer && (
          <Link href={`/admin/customers/${r.customer.id}`} className="flex items-center justify-between border-b border-espresso/8 pb-3">
            <span className="text-[1.05rem]">{r.customer.name}</span>
            <bdi dir="ltr" className="text-[0.92rem] text-taupe">{r.customer.phone}</bdi>
          </Link>
        )}
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 pt-3 text-[0.9rem]">
          <dt className="text-taupe">אירוע</dt><dd>{formatDate(r.event_date)}</dd>
          <dt className="text-taupe">איסוף</dt><dd>{formatDate(r.pickup_date)}{r.picked_up_at && <span className="text-taupe"> · נמסר {when(r.picked_up_at)}</span>}</dd>
          <dt className="text-taupe">החזרה</dt><dd>{formatDate(r.return_date)}{r.returned_at && <span className="text-taupe"> · הוחזר {when(r.returned_at)}</span>}</dd>
        </dl>
        <ul className="mt-4 space-y-3">
          {r.lines.map((l) => (
            <li key={l.item_id} className="flex items-start gap-3">
              <div className="h-16 shrink-0 overflow-hidden rounded-lg bg-cream" style={{ width: 52 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {l.item?.images[0] && <img src={`${l.item.images[0]}?w=640`} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1 text-[0.9rem]">
                <Link href={l.item ? `/admin/items/${l.item.id}` : "#"}>{l.item?.title ?? "פריט שנמחק"}{l.item?.size && <span className="text-taupe"> · {l.item.size}</span>}</Link>
                {(l.condition_out || l.condition_in) && (
                  <p className="text-[0.82rem] text-taupe">
                    {l.condition_out && `במסירה: ${conditionOutHe[l.condition_out] ?? l.condition_out}${l.notes_out ? ` (${l.notes_out})` : ""}`}
                    {l.condition_out && l.condition_in && " · "}
                    {l.condition_in && `בהחזרה: ${conditionInHe[l.condition_in] ?? l.condition_in}${l.notes_in ? ` (${l.notes_in})` : ""}`}
                  </p>
                )}
              </div>
              <span className="text-[0.92rem] tabular-nums">
                {l.list_price > l.price && <s className="me-1 text-taupe">{formatPrice(l.list_price)}</s>}
                {formatPrice(l.price)}
              </span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 border-t border-espresso/8 pt-3 text-[0.9rem]">
          {r.set_discount > 0 && <div className="flex justify-between text-[#3d5230]"><dt>הנחת חליפה מלאה</dt><dd className="tabular-nums">−{formatPrice(r.set_discount)} (כלול)</dd></div>}
          {extras > 0 && <div className="flex justify-between"><dt>ימים נוספים: {r.extra_days} × {formatPrice(r.extra_day_fee)}{r.lines.length > 1 && ` × ${r.lines.length}`}</dt><dd className="tabular-nums">{formatPrice(extras)}</dd></div>}
          {r.adjustment !== 0 && <div className="flex justify-between"><dt>{r.adjustment < 0 ? "הנחה" : "תוספת"}{r.adjustment_note && <span className="text-taupe"> · {r.adjustment_note}</span>}</dt><dd className="tabular-nums">{r.adjustment < 0 ? "−" : "+"}{formatPrice(Math.abs(r.adjustment))}</dd></div>}
          <div className="flex justify-between text-[1rem]"><dt>סה״כ השכרה</dt><dd className="tabular-nums">{formatPrice(r.total)}</dd></div>
          <div className="flex justify-between text-taupe"><dt>מסגרת ביטחון</dt><dd className="tabular-nums">{formatPrice(depositOf(r))}</dd></div>
        </dl>
        {r.notes && <p className="mt-4 rounded-xl bg-cream px-3 py-2 text-[0.92rem] text-mocha">{r.notes}</p>}
      </Card>

      <RentalActions
        r={r}
        hold={depositOf(r)}
        balance={balance}
        payments={payments}
        charges={charges}
        photoCounts={{ pickup: counts("pickup"), return: counts("return") }}
        paymentLink={settings.payment_link}
        paymentNote={settings.payment_note}
        advanceSetting={settings.advance_amount}
        today={today}
        daysLate={daysLate}
        isNew={isNew === "1"}
      />

      {photos.length > 0 && (
        <Card className="mt-4 space-y-3">
          <p className="text-[0.9rem] text-mocha">צילומי מצב</p>
          {(["contract", "pickup", "return"] as const).map((stage) => {
            const list = photos.filter((p) => p.stage === stage);
            if (!list.length) return null;
            return (
              <div key={stage}>
                <p className="mb-1.5 text-[0.85rem] text-taupe">{stage === "contract" ? "חוזה נייר" : stage === "pickup" ? "במסירה" : "בהחזרה"}</p>
                <ul className="grid grid-cols-4 gap-2">
                  {list.map((p) => (
                    <li key={p.id}>
                      <a href={p.url} target="_blank" rel="noopener" className="block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`${p.url}?w=640`} alt={title(p.item_id)} className="aspect-square w-full rounded-lg object-cover" loading="lazy" />
                        <span className="mt-0.5 block truncate text-[0.72rem] text-taupe">{when(p.created_at)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </Card>
      )}

      {events.length > 0 && (
        <details className="mt-4 rounded-2xl border border-espresso/8 bg-white p-4">
          <summary className="cursor-pointer text-[0.9rem] text-mocha">היסטוריה ({events.length})</summary>
          <ul className="mt-3 space-y-2 text-[0.86rem]">
            {events.map((e) => (
              <li key={e.id} className="flex gap-3"><span className="shrink-0 text-taupe tabular-nums">{when(e.created_at)}</span><span>{e.text}</span></li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
