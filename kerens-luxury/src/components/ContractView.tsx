import { brand } from "@/config/brand";
import { formatDate, chargeKindHe } from "@/lib/rental";
import { conditionOutHe, type ContractSnapshot } from "@/lib/contract";
import { termsDraftNoteHe } from "@/lib/terms";
import { formatPrice } from "@/lib/format";

const at = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** The rental contract as frozen in its snapshot. Used by the customer's signing page and the admin print view. */
export function ContractView({ s, signed }: { s: ContractSnapshot; signed?: { at: string; name: string; ip?: string } }) {
  const row = "flex justify-between gap-4 py-1";
  return (
    <div className="space-y-7 text-[0.95rem] leading-[1.75]">
      <header>
        <p className="latin text-[0.8rem] tracking-[0.3em] text-taupe">{brand.name}</p>
        <h1 className="display mt-2 text-[2rem]">חוזה השכרה #{s.number}</h1>
        <p className="mt-3 bg-cream px-3 py-2 text-[0.85rem] text-mocha">{termsDraftNoteHe}. נוסח לדוגמה — הסכומים והתנאים כפופים לאישור סופי.</p>
      </header>

      <section>
        <h2 className="mb-2 text-[1.1rem]">הצדדים</h2>
        <p>המשכירה: {brand.name} (קרן)</p>
        <p>השוכרת: {s.customer.name}{s.customer.phone && <> · <bdi dir="ltr">{s.customer.phone}</bdi></>}</p>
      </section>

      <section>
        <h2 className="mb-2 text-[1.1rem]">מועדים</h2>
        <p>תאריך האירוע: {formatDate(s.event_date)}</p>
        <p>איסוף: {formatDate(s.pickup_date)}</p>
        <p>החזרה: {formatDate(s.return_date)}, בין השעות <bdi dir="ltr">{s.return_window}</bdi></p>
      </section>

      <section>
        <h2 className="mb-2 text-[1.1rem]">הפריטים ומצבם במסירה</h2>
        <ul className="divide-y divide-espresso/10 border-y border-espresso/10">
          {s.lines.map((l) => (
            <li key={l.item_id} className="py-2">
              <div className="flex justify-between gap-4">
                <span>{l.title}{l.size && ` · מידה ${l.size}`} <span className="latin text-[0.8rem] text-taupe">KR-{l.item_id.toUpperCase()}</span></span>
                <span className="tabular-nums">{formatPrice(l.list_price)}</span>
              </div>
              <p className="text-[0.85rem] text-mocha">מצב במסירה: {l.condition_out ? `${conditionOutHe[l.condition_out] ?? l.condition_out}${l.notes_out ? ` — ${l.notes_out}` : ""}` : "ייבדק במסירה"}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-[1.1rem]">סכומים</h2>
        <div className="tabular-nums">
          <div className={row}><span>מחיר הפריטים</span><span>{formatPrice(s.full)}</span></div>
          {s.set_discount > 0 && <div className={row}><span>הנחת חליפה מלאה</span><span>−{formatPrice(s.set_discount)}</span></div>}
          {s.extras > 0 && <div className={row}><span>ימים נוספים ({s.extra_days} × {formatPrice(s.extra_day_fee)}{s.lines.length > 1 && ` × ${s.lines.length}`})</span><span>{formatPrice(s.extras)}</span></div>}
          {s.adjustment !== 0 && <div className={row}><span>{s.adjustment < 0 ? "הנחה" : "תוספת"}{s.adjustment_note && ` (${s.adjustment_note})`}</span><span>{s.adjustment < 0 ? "−" : ""}{formatPrice(Math.abs(s.adjustment))}</span></div>}
          <div className={`${row} border-t border-espresso/15 pt-2 text-[1.05rem]`}><span>סה״כ השכרה</span><span>{formatPrice(s.total)}</span></div>
          {s.credit_used > 0 && <div className={row}><span>מתוכו מזיכוי קיים</span><span>{formatPrice(s.credit_used)}</span></div>}
          <div className={row}><span>מסגרת ביטחון באיסוף</span><span>{formatPrice(s.deposit)}</span></div>
        </div>
        {s.charges.length > 0 && (
          <>
            <h3 className="mt-3 text-[1rem]">חיובים נוספים</h3>
            {s.charges.map((c, i) => <div key={i} className={row}><span>{chargeKindHe[c.kind] ?? "חיוב"}{c.note && ` (${c.note})`}</span><span className="tabular-nums">{formatPrice(c.amount)}</span></div>)}
          </>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-[1.1rem]">תנאי ההשכרה</h2>
        {s.terms.map((t, i) => (
          <div key={t.title} className="mt-4">
            <h3 className="text-[1rem]">{i + 1}. {t.title}</h3>
            <ul className="mt-1 list-disc space-y-1 ps-5 text-mocha">{t.items.map((x, j) => <li key={j}>{x}</li>)}</ul>
          </div>
        ))}
        <p className="mt-4 text-[0.8rem] text-taupe">גרסת תקנון: <bdi dir="ltr">{s.version}</bdi></p>
      </section>

      {signed && (
        <section className="border-t border-espresso/15 pt-4">
          <p>נחתם בטלפון ע״י <b>{signed.name}</b> · {at(signed.at)}</p>
          {signed.ip && <p className="text-[0.8rem] text-taupe">כתובת IP: <bdi dir="ltr">{signed.ip}</bdi></p>}
        </section>
      )}
    </div>
  );
}
