"use client";

import { applySetPrices } from "@/lib/sets";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import type { Customer, Item } from "@/server/repo";
import { createRentalAction, checkConflictsAction } from "@/app/admin/actions";
import { rental as terms } from "@/config/brand";
import { addDays, formatDate } from "@/lib/rental";
import { formatPrice, cn } from "@/lib/format";
import { CustomerForm } from "./CustomerForm";
import { Card, Field, inputCls, btnPrimary, btnGhost } from "./ui";

export function RentalForm({ customers, items, preselectCustomer, preselectEvent, preselectItems, leadId, setPrices = {} }: {
  customers: Customer[];
  items: Item[];
  preselectCustomer?: string;
  /** Filled in when the rental is opened from an inquiry (lead). */
  preselectEvent?: string;
  preselectItems?: string[];
  leadId?: string;
  setPrices?: Record<string, number>;
}) {
  const router = useRouter();
  const [custs, setCusts] = useState(customers);
  const [customerId, setCustomerId] = useState(preselectCustomer ?? "");
  const [q, setQ] = useState("");
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [selected, setSelected] = useState<string[]>((preselectItems ?? []).filter((id) => items.some((i) => i.id === id)));
  const [itemQ, setItemQ] = useState("");
  const [event, setEvent] = useState(preselectEvent ?? "");
  const [pickup, setPickup] = useState("");
  const [ret, setRet] = useState("");
  const [total, setTotal] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<{ item_id: string; number: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const customer = custs.find((c) => c.id === customerId);
  const filteredCusts = q.trim() ? custs.filter((c) => c.name.includes(q.trim()) || c.phone.includes(q.replace(/\D/g, ""))) : custs.slice(0, 6);
  const filteredItems = itemQ.trim() ? items.filter((i) => `${i.title} ${i.designer} ${i.size}`.toLowerCase().includes(itemQ.trim().toLowerCase())) : items;

  // Default pickup = evening before, return = day after (per the terms).
  useEffect(() => {
    if (!event) return;
    setPickup(addDays(event, -1));
    setRet(addDays(event, 1));
  }, [event]);

  const extraDays = pickup && event ? Math.max(0, Math.round((Date.parse(addDays(event, -1)) - Date.parse(pickup)) / 86_400_000)) : 0;
  // Full-outfit price when all pieces of a set are selected together.
  const priced = useMemo(() => applySetPrices(items.filter((i) => selected.includes(i.id)).map((i) => ({
    id: i.id,
    price: i.rental_price,
    set: i.set_id,
    setSize: i.set_id ? items.filter((o) => o.set_id === i.set_id).length : 1,
    setPrice: i.set_id ? setPrices[i.set_id] ?? 0 : 0,
  }))), [items, selected, setPrices]);
  const suggested = useMemo(
    () => priced.reduce((s, l) => s + l.final, 0) + selected.length * extraDays * terms.extraDayFee,
    [priced, selected, extraDays],
  );

  useEffect(() => {
    if (!selected.length || !pickup || !ret) { setBusy([]); return; }
    let live = true;
    checkConflictsAction(selected, pickup, ret).then((r) => live && setBusy(r));
    return () => { live = false; };
  }, [selected, pickup, ret]);

  function submit() {
    setError(null);
    start(async () => {
      const r = await createRentalAction({
        customer_id: customerId,
        event_date: event,
        pickup_date: pickup,
        return_date: ret,
        lines: priced.map((l) => ({ item_id: l.id, price: l.final })),
        total: total === "" ? suggested : Number(total),
        notes,
        lead_id: leadId,
      });
      if (!r.ok) { setError(r.error); return; }
      router.push(`/admin/rentals/${r.data}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {/* 1. Customer */}
      <Card>
        <p className="mb-3 text-[0.9rem] text-mocha">1 · לקוחה</p>
        {customer ? (
          <div className="flex items-center justify-between rounded-xl bg-cream px-4 py-3">
            <span>{customer.name} <bdi dir="ltr" className="ms-2 text-[0.92rem] text-taupe">{customer.phone}</bdi></span>
            <button type="button" onClick={() => setCustomerId("")} className="text-[0.9rem] underline underline-offset-4">החלפה</button>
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
      </Card>

      {/* 2. Dates */}
      <Card className="space-y-3">
        <p className="text-[0.9rem] text-mocha">2 · תאריכים</p>
        <Field label="תאריך האירוע"><input type="date" value={event} onChange={(e) => setEvent(e.target.value)} className={inputCls} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="איסוף"><input type="date" value={pickup} max={event || undefined} onChange={(e) => setPickup(e.target.value)} className={inputCls} /></Field>
          <Field label="החזרה"><input type="date" value={ret} min={event || undefined} onChange={(e) => setRet(e.target.value)} className={inputCls} /></Field>
        </div>
        {event && <p className="text-[0.88rem] text-taupe">איסוף {pickup && formatDate(pickup)} · החזרה {ret && formatDate(ret)} {extraDays > 0 && `· ${extraDays} ימים נוספים`}</p>}
      </Card>

      {/* 3. Items */}
      <Card>
        <p className="mb-3 text-[0.9rem] text-mocha">3 · פריטים {selected.length > 0 && `(${selected.length})`}</p>
        <input value={itemQ} onChange={(e) => setItemQ(e.target.value)} type="search" placeholder="חיפוש פריט" className={inputCls} />
        {items.length === 0 && <p className="mt-3 text-[0.92rem] text-taupe">עוד אין פריטים. מוסיפים קודם פריט בלשונית "פריטים".</p>}
        <ul className="mt-3 grid grid-cols-3 gap-2">
          {filteredItems.map((it) => {
            const on = selected.includes(it.id);
            const clash = busy.find((b) => b.item_id === it.id);
            return (
              <li key={it.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelected((s) => (on ? s.filter((x) => x !== it.id) : [...s, it.id]))}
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
                  {clash && <p className="bg-[#f4dcd3] px-1.5 py-1 text-[0.76rem] text-[#7a3a24]">תפוס (השכרה #{clash.number})</p>}
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      {/* 4. Price */}
      <Card className="space-y-3">
        <p className="text-[0.9rem] text-mocha">4 · מחיר והערות</p>
        <Field label="סה״כ לתשלום (₪)" hint={`מחושב: ${formatPrice(suggested)} — אפשר לשנות (הנחה, תוספת)`}>
          <input value={total} onChange={(e) => setTotal(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder={String(suggested)} dir="ltr" className={inputCls} />
        </Field>
        <Field label="הערות"><textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="תיקון אורך, איסוף ע״י אמא…" className={cn(inputCls, "h-auto py-3")} /></Field>
      </Card>

      {error && <p role="alert" className="rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.9rem] text-[#7a3a24]">{error}</p>}
      <button type="button" onClick={submit} disabled={pending || !customerId || !selected.length || !event || busy.length > 0} className={cn(btnPrimary, "w-full")}>
        {pending ? "שומרת…" : `שריון השכרה · ${formatPrice(total === "" ? suggested : Number(total))}`}
      </button>
    </div>
  );
}
