"use client";

import { runAction } from "./useAct";
import { Alert } from "./Alert";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import type { Customer, Item, Clash } from "@/server/repo";
import { checkConflictsAction } from "@/app/admin/actions";
import { createRentalAction, updateRentalDetailsAction, creditInfoAction } from "@/app/admin/rental-actions";
import { rental as terms } from "@/config/brand";
import { addDays, formatDate, formatDateY, priceRental, extraDaysOf, daysBetween, todayIL, isShabbat, shabbatHe, basePickup, pickupDate, returnDate, returnDatePlus } from "@/lib/rental";
import { setSizes } from "@/lib/sets";
import { searchCustomers } from "@/lib/search";
import { formatPrice, cn } from "@/lib/format";
import { CustomerForm } from "./CustomerForm";
import { Card, Field, inputCls, btnPrimary, btnGhost, Chip, Choice, alertCls, noteCls } from "./ui";

const blockHe: Record<string, string> = { cleaning: "בניקוי", repair: "בתיקון", damaged: "פגום", other: "חסום" };

export interface RentalFormInitial {
  rentalId: string;
  status: string;
  customer_id: string;
  event_date: string;
  pickup_date: string;
  return_date: string;
  item_ids: string[];
  adjustment: number;
  adjustment_note: string;
  /** null = follows the total */
  deposit: number | null;
  use_credit: boolean;
  notes: string;
  /** Saved total, to show when the recomputed price differs */
  total: number;
  /** The hold was taken at pickup: a fixed sum, not edited here */
  hold_taken?: boolean;
}

/**
 * New rental, or editing one (mode="edit": customer locked; pieces locked once picked up).
 * The price is shown as a receipt: pieces, full-outfit discount, extra days, Keren's discount or
 * extra charge (with a reason), store credit, and the security hold. The server recomputes it.
 */
/** Prefill from a photographed paper contract (new rental only). */
export interface PaperPrefill { photo: string; pickup: string; ret: string; notes: string; deposit: number; total: number }

export function RentalForm({ customers, items, preselectCustomer, preselectEvent, preselectItems, leadId, setPrices = {}, mode = "create", initial, paper }: {
  customers: Customer[];
  items: Item[];
  preselectCustomer?: string;
  preselectEvent?: string;
  preselectItems?: string[];
  leadId?: string;
  setPrices?: Record<string, number>;
  mode?: "create" | "edit";
  initial?: RentalFormInitial;
  paper?: PaperPrefill;
}) {
  const router = useRouter();
  const edit = mode === "edit" && !!initial;
  const [custs, setCusts] = useState(customers);
  const [customerId, setCustomerId] = useState(initial?.customer_id ?? preselectCustomer ?? "");
  const [q, setQ] = useState("");
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [selected, setSelected] = useState<string[]>((initial?.item_ids ?? preselectItems ?? []).filter((id) => items.some((i) => i.id === id)));
  const [itemQ, setItemQ] = useState("");
  const [event, setEvent] = useState(initial?.event_date ?? preselectEvent ?? "");
  const [pickup, setPickup] = useState(initial?.pickup_date ?? (paper?.pickup || (preselectEvent ? basePickup(preselectEvent) : "")));
  const [ret, setRet] = useState(initial?.return_date ?? (paper?.ret || (preselectEvent ? returnDate(preselectEvent) : "")));
  // Dates read off a paper contract may be any day: show them as typed dates.
  const [manualDates, setManualDates] = useState(!!(paper && (paper.pickup || paper.ret)));
  const [adjSign, setAdjSign] = useState<"-" | "+">((initial?.adjustment ?? 0) > 0 ? "+" : "-");
  const [adjAmount, setAdjAmount] = useState(initial?.adjustment ? String(Math.abs(initial.adjustment)) : "");
  const [adjNote, setAdjNote] = useState(initial?.adjustment_note ?? "");
  const [deposit, setDeposit] = useState(initial?.deposit != null ? String(initial.deposit) : paper?.deposit ? String(paper.deposit) : "");
  const [useCredit, setUseCredit] = useState(initial?.use_credit ?? false);
  const [credit, setCredit] = useState<{ available: number; expires: string }>({ available: 0, expires: "" });
  const [notes, setNotes] = useState(initial?.notes ?? paper?.notes ?? "");
  const [busy, setBusy] = useState<Clash[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const itemsLocked = edit && initial?.status === "picked_up";

  const customer = custs.find((c) => c.id === customerId);
  const filteredCusts = searchCustomers(custs, q);
  const filteredItems = itemQ.trim() ? items.filter((i) => `${i.title} ${i.designer} ${i.size}`.toLowerCase().includes(itemQ.trim().toLowerCase())) : items;

  // Store credit of the chosen customer.
  useEffect(() => {
    let live = true;
    if (!customerId) { setCredit({ available: 0, expires: "" }); return; }
    creditInfoAction(customerId, initial?.rentalId ?? "").then((c) => live && setCredit(c));
    return () => { live = false; };
  }, [customerId, initial?.rentalId]);

  // New event date → pickup and return move with it, keeping any extra days Keren chose.
  // First date (or nothing chosen yet) → the terms' defaults: evening before, the day after.
  function changeEvent(v: string) {
    const prev = event;
    setEvent(v);
    if (!v) return;
    const shift = prev && pickup && ret ? daysBetween(prev, v) : null;
    // Keep the same number of extra days around the new date (never landing on Shabbat).
    const before = shift !== null ? extraDaysOf(prev, pickup, ret) : { early: 0, late: 0 };
    setPickup(shift !== null && pickup === prev ? (isShabbat(v) ? basePickup(v) : v) : pickupDate(v, before.early));
    setRet(returnDatePlus(v, before.late));
  }

  const x = event && pickup && ret ? extraDaysOf(event, pickup, ret) : { early: 0, late: 0, total: 0 };
  const sizes = useMemo(() => setSizes(items), [items]);
  const chosen = useMemo(() => items.filter((i) => selected.includes(i.id)), [items, selected]);
  const adjustment = (adjSign === "-" ? -1 : 1) * (Number(adjAmount) || 0);
  const price = useMemo(() => priceRental(
    chosen.map((i) => ({ item_id: i.id, list_price: i.rental_price, set: i.set_id, setSize: i.set_id ? sizes[i.set_id] ?? 1 : 1, setPrice: i.set_id ? setPrices[i.set_id] ?? 0 : 0 })),
    { extraDays: x.total, adjustment, creditAvailable: credit.available, useCredit: useCredit && credit.available > 0, deposit: deposit === "" ? null : Number(deposit) },
  ), [chosen, sizes, setPrices, x.total, adjustment, credit.available, useCredit, deposit]);

  // Pieces missing for a full-outfit price.
  const setHints = useMemo(() => {
    const out: Item[] = [];
    for (const sid of new Set(chosen.map((i) => i.set_id).filter(Boolean))) {
      if (!(setPrices[sid] > 0)) continue;
      const missing = items.filter((o) => o.set_id === sid && !selected.includes(o.id));
      if (missing.length) out.push(...missing);
    }
    return out;
  }, [chosen, items, selected, setPrices]);

  useEffect(() => {
    if (!selected.length || !pickup || !ret) { setBusy([]); return; }
    let live = true;
    checkConflictsAction(selected, pickup, ret, initial?.rentalId).then((r) => live && setBusy(r));
    return () => { live = false; };
  }, [selected, pickup, ret, initial?.rentalId]);

  const overMax = x.early > terms.maxExtraDays || x.late > terms.maxExtraDays;
  const needNote = (adjustment !== 0 || overMax) && !adjNote.trim();
  const shabbatBad = (!!pickup && isShabbat(pickup)) || (!!ret && isShabbat(ret));
  const datesBad = !!(event && pickup && ret && (pickup > event || event > ret));
  const pastPickup = !!pickup && pickup < todayIL() && (!edit || initial?.pickup_date !== pickup);
  const missing = [
    !customerId && "לקוחה",
    !event && "תאריך אירוע",
    datesBad && "תאריכים לא בסדר",
    shabbatBad && "איסוף/החזרה בשבת",
    !selected.length && "פריט",
    busy.length > 0 && "פריט תפוס",
    needNote && "סיבה להנחה/תוספת",
  ].filter(Boolean) as string[];

  function submit() {
    setError(null);
    const body = {
      event_date: event, pickup_date: pickup, return_date: ret, item_ids: selected,
      adjustment, adjustment_note: adjNote, deposit: deposit === "" ? null : Number(deposit), use_credit: useCredit && credit.available > 0, notes,
    };
    start(async () => {
      if (edit) {
        const r = await runAction(() => updateRentalDetailsAction(initial!.rentalId, body));
        if (!r.ok) { setError(r.error); return; }
        router.push(`/admin/rentals/${initial!.rentalId}`);
      } else {
        const r = await runAction(() => createRentalAction({ ...body, customer_id: customerId, lead_id: leadId, paper_photo: paper?.photo }));
        if (!r.ok) { setError(r.error); return; }
        router.push(`/admin/rentals/${r.data}?new=1`);
      }
      router.refresh();
    });
  }

  // Shabbat: no pickup or return on a Saturday; the defaults move to Friday / Sunday at no charge.
  const pickupOptions = event ? [
    ...(isShabbat(event) ? [] : [{ id: "0", he: "ביום האירוע", date: event }]),
    { id: "1", he: basePickup(event) === addDays(event, -1) ? "ערב לפני" : "שישי (שבת סגור)", date: basePickup(event) },
    ...Array.from({ length: terms.maxExtraDays }, (_, i) => ({ id: String(i + 2), he: `+${i + 1} ${i ? "ימים" : "יום"}`, date: pickupDate(event, i + 1) })),
  ] : [];
  const returnOptions = event ? [
    { id: "0", he: returnDate(event) === addDays(event, 1) ? "למחרת" : "ראשון (שבת סגור)", date: returnDate(event) },
    ...Array.from({ length: terms.maxExtraDays }, (_, i) => ({ id: String(i + 1), he: `+${i + 1} ${i ? "ימים" : "יום"}`, date: returnDatePlus(event, i + 1) })),
  ] : [];
  const pickupChoice = pickupOptions.find((o) => o.date === pickup)?.id ?? "";
  const returnChoice = returnOptions.find((o) => o.date === ret)?.id ?? "";

  return (
    <div className="space-y-5">
      {/* 1. Customer */}
      <Card>
        <p className="mb-3 text-[0.9rem] text-mocha">1 · לקוחה</p>
        {customer ? (
          <div className="flex items-center justify-between rounded-xl bg-cream px-4 py-3">
            <span>{customer.name} <bdi dir="ltr" className="ms-2 text-[0.92rem] text-taupe">{customer.phone}</bdi></span>
            {!edit && <button type="button" onClick={() => setCustomerId("")} className="inline-flex min-h-11 items-center px-2 text-[0.9rem] underline underline-offset-4">החלפה</button>}
          </div>
        ) : addingCustomer ? (
          <CustomerForm onSaved={(id, name, phone) => { setCusts((c) => [{ id, name, phone, email: "", notes: "", created_at: "" }, ...c]); setCustomerId(id); setAddingCustomer(false); }} />
        ) : (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="חיפוש לקוחה לפי שם או טלפון" className={inputCls} />
            <ul className="mt-2 divide-y divide-espresso/8">
              {filteredCusts.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setCustomerId(c.id)} className="flex w-full items-center justify-between py-3 text-start">
                    <span>{c.name}</span><bdi dir="ltr" className="text-[0.9rem] text-taupe">{c.phone}</bdi>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setAddingCustomer(true)} className={cn(btnGhost, "mt-2 w-full")}>+ לקוחה חדשה</button>
          </>
        )}
        {customer && credit.available > 0 && (
          <p className="mt-2"><Chip tone="bg-[#e3e9dd] text-[#3d5230]">זיכוי פעיל {formatPrice(credit.available)}{credit.expires && ` עד ${formatDateY(credit.expires)}`}</Chip></p>
        )}
      </Card>

      {/* 2. Dates */}
      <Card className="space-y-3">
        <p className="text-[0.9rem] text-mocha">2 · תאריכים</p>
        <Field label="תאריך האירוע"><input type="date" value={event} onChange={(e) => changeEvent(e.target.value)} className={inputCls} /></Field>
        {event && !manualDates && (
          <>
            <div>
              <p className="mb-1.5 text-[0.9rem] text-mocha">איסוף</p>
              <Choice label="איסוף" value={pickupChoice} options={pickupOptions} onChange={(id) => setPickup(pickupOptions.find((o) => o.id === id)!.date)} />
              <p className="mt-1 text-[0.82rem] text-taupe">כל יום איסוף מוקדם: {formatPrice(terms.extraDayFee)} לפריט (עד {terms.maxExtraDays} ימים)</p>
            </div>
            <div>
              <p className="mb-1.5 text-[0.9rem] text-mocha">החזרה</p>
              <Choice label="החזרה" value={returnChoice} options={returnOptions} onChange={(id) => setRet(returnOptions.find((o) => o.id === id)!.date)} />
              {x.late > 0 && <p className="mt-1 text-[0.82rem] text-[#6b4a12]">החזרה מאוחרת מתואמת = יום נוסף ({formatPrice(terms.extraDayFee)} ליום לכל פריט)</p>}
            </div>
            <button type="button" onClick={() => setManualDates(true)} className="inline-flex min-h-11 items-center px-2 text-[0.88rem] text-mocha underline underline-offset-4">עקיפה ידנית (תאריכים אחרים)</button>
          </>
        )}
        {event && manualDates && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="איסוף"><input type="date" value={pickup} max={event} onChange={(e) => setPickup(e.target.value)} className={inputCls} /></Field>
              <Field label="החזרה"><input type="date" value={ret} min={event} onChange={(e) => setRet(e.target.value)} className={inputCls} /></Field>
            </div>
            {shabbatBad && <p className={noteCls}>{shabbatHe} — בחרי יום אחר לאיסוף ולהחזרה.</p>}
            {overMax && <p className={noteCls}>יותר מ-{terms.maxExtraDays} ימים נוספים — חריגה מהתקנון. כתבי סיבה בשדה &quot;סיבה&quot; למטה.</p>}
          </>
        )}
        {event && pickup && ret && (
          <p className="text-[0.88rem] text-taupe">
            איסוף {formatDate(pickup)} · החזרה {formatDate(ret)}{x.total > 0 && ` · ${x.total} ${x.total === 1 ? "יום נוסף" : "ימים נוספים"}`}
          </p>
        )}
        {datesBad && <p role="alert" className={alertCls}>האיסוף צריך להיות עד יום האירוע, וההחזרה ביום האירוע או אחריו.</p>}
        {pastPickup && !datesBad && <p className={noteCls}>שימי לב: תאריך האיסוף כבר עבר ({daysBetween(pickup, todayIL())} ימים). אפשר לשמור אם זו השכרה שכבר קרתה.</p>}
      </Card>

      {/* 3. Items */}
      <Card>
        <p className="mb-3 text-[0.9rem] text-mocha">3 · פריטים {selected.length > 0 && `(${selected.length})`}</p>
        {itemsLocked ? (
          <p className="text-[0.9rem] text-taupe">הפריטים כבר אצל הלקוחה — אפשר לשנות כאן רק תאריכים ומחיר.</p>
        ) : (
          <>
            <input value={itemQ} onChange={(e) => setItemQ(e.target.value)} type="search" placeholder="חיפוש פריט" className={inputCls} />
            {items.length === 0 && <p className="mt-3 text-[0.92rem] text-taupe">עוד אין פריטים. מוסיפים קודם פריט בלשונית &quot;פריטים&quot;.</p>}
            {setHints.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {setHints.map((m) => (
                  <button key={m.id} type="button" onClick={() => setSelected((s) => [...s, m.id])} className="h-10 rounded-full border border-dashed border-espresso/30 bg-cream px-3 text-[0.88rem]">
                    + הוספת {m.title} למחיר חליפה
                  </button>
                ))}
              </div>
            )}
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {filteredItems.map((it) => {
                const on = selected.includes(it.id);
                const clash = busy.find((b) => b.item_id === it.id);
                return (
                  <li key={it.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSelected((s) => (on ? s.filter((y) => y !== it.id) : [...s, it.id]))}
                      className={cn("relative block w-full overflow-hidden rounded-xl border-2 text-start", on ? (clash ? "border-[#b4553a]" : "border-espresso") : "border-transparent")}
                    >
                      <div className="aspect-[4/5] bg-cream">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {it.images[0] && <img src={`${it.images[0]}?w=640`} alt="" className="h-full w-full object-cover" loading="lazy" />}
                      </div>
                      {on && (
                        <span className={cn("absolute top-1.5 left-1.5 grid h-6 w-6 place-items-center rounded-full text-ivory", clash ? "bg-[#b4553a]" : "bg-espresso")}>
                          {clash ? <X className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                        </span>
                      )}
                      <p className="line-clamp-1 px-1.5 pt-1 text-[0.82rem]">{it.title}</p>
                      <p className="px-1.5 pb-1.5 text-[0.8rem] text-taupe tabular-nums">{formatPrice(it.rental_price)}{it.size && ` · ${it.size}`}</p>
                      {clash && <p className="bg-[#f4dcd3] px-1.5 py-1 text-[0.76rem] text-[#7a3a24]">{clash.number ? `תפוס (השכרה #${clash.number})` : blockHe[clash.reason] ?? "חסום"}</p>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>

      {/* 4. Price — a receipt */}
      <Card className="space-y-3">
        <p className="text-[0.9rem] text-mocha">4 · מחיר</p>
        <dl className="space-y-1.5 text-[0.92rem]">
          {chosen.map((i) => (
            <div key={i.id} className="flex justify-between gap-3"><dt className="truncate">{i.title}{i.size && <span className="text-taupe"> · {i.size}</span>}</dt><dd className="tabular-nums">{formatPrice(i.rental_price)}</dd></div>
          ))}
          {price.setDiscount > 0 && <div className="flex justify-between text-[#3d5230]"><dt>הנחת חליפה מלאה</dt><dd className="tabular-nums">−{formatPrice(price.setDiscount)}</dd></div>}
          {price.extras > 0 && (
            <div className="flex justify-between"><dt>ימים נוספים: {price.extraDays} × {formatPrice(price.extraDayFee)}{chosen.length > 1 && ` × ${chosen.length} פריטים`}</dt><dd className="tabular-nums">{formatPrice(price.extras)}</dd></div>
          )}
        </dl>
        <div className="space-y-2 rounded-xl bg-cream p-3">
          <p className="text-[0.9rem] text-mocha">הנחה / תוספת</p>
          <div className="flex gap-2">
            <Choice label="סוג" value={adjSign} options={[{ id: "-", he: "הנחה" }, { id: "+", he: "תוספת" }]} onChange={setAdjSign} />
            <input value={adjAmount} onChange={(e) => setAdjAmount(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="0" dir="ltr" aria-label="סכום ההנחה או התוספת" className={cn(inputCls, "h-11 flex-1")} />
          </div>
          {(adjustment !== 0 || overMax) && (
            <input value={adjNote} onChange={(e) => setAdjNote(e.target.value)} placeholder="סיבה (חובה) — למשל: לקוחה חוזרת" aria-label="סיבה" className={cn(inputCls, "h-11", needNote && "border-[#b4553a]")} />
          )}
        </div>
        <div className="flex items-baseline justify-between border-t border-espresso/10 pt-3 text-[1.05rem]"><span>סה״כ</span><span className="tabular-nums">{formatPrice(price.total)}</span></div>
        {paper && paper.total > 0 && paper.total !== price.total && (
          <p className={noteCls}>בחוזה המודפס: {formatPrice(paper.total)} · לפי המערכת: {formatPrice(price.total)}. אם סיכמתן על {formatPrice(paper.total)} — הוסיפי הנחה/תוספת של {formatPrice(Math.abs(paper.total - price.total))} עם סיבה.</p>
        )}
        {edit && initial!.total !== price.total && (
          <p className={noteCls}>עד עכשיו: {formatPrice(initial!.total)} · אחרי השמירה: {formatPrice(price.total)}. אם צריך את המחיר הקודם — הוסיפי הנחה/תוספת עם סיבה.</p>
        )}
        {credit.available > 0 && (
          <label className="flex items-center gap-3 rounded-xl bg-[#e3e9dd] px-4 py-3 text-[0.92rem] text-[#3d5230]">
            <input type="checkbox" checked={useCredit} onChange={(e) => setUseCredit(e.target.checked)} className="h-5 w-5 accent-[#2a1d15]" />
            שימוש בזיכוי (עד {formatPrice(credit.available)})
          </label>
        )}
        {price.creditUsed > 0 && (
          <div className="space-y-1 text-[0.92rem]">
            <div className="flex justify-between text-[#3d5230]"><span>מזיכוי</span><span className="tabular-nums">−{formatPrice(price.creditUsed)}</span></div>
            <div className="flex justify-between"><span>לתשלום</span><span className="tabular-nums">{formatPrice(price.toPay)}</span></div>
          </div>
        )}
        {initial?.hold_taken ? (
          <p className="text-[0.9rem] text-mocha">מסגרת ביטחון: נלקחה באיסוף{initial.deposit != null ? ` — ${formatPrice(initial.deposit)}` : ""}. היא לא משתנה בעריכה.</p>
        ) : (
          <Field label="מסגרת ביטחון (₪)" hint={`נלקחת באיסוף. לפי התקנון: בגובה סכום ההשכרה — ${formatPrice(price.total)}. אפשר לשנות.`}>
            <input value={deposit} onChange={(e) => setDeposit(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder={String(price.total)} dir="ltr" className={inputCls} />
          </Field>
        )}
        <Field label="הערות"><textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="תיקון אורך, איסוף ע״י אמא…" className={cn(inputCls, "h-auto py-3")} /></Field>
      </Card>

      {error && <Alert>{error}</Alert>}
      <div>
        <button type="button" onClick={submit} disabled={pending || missing.length > 0} className={cn(btnPrimary, "w-full")}>
          {pending ? "שומרת…" : edit ? `שמירת השינויים · ${formatPrice(price.total)}` : `שריון השכרה · ${formatPrice(price.total)}`}
        </button>
        {missing.length > 0 && <p className="mt-2 text-center text-[0.88rem] text-taupe">חסר: {missing.join(" · ")}</p>}
      </div>
    </div>
  );
}
