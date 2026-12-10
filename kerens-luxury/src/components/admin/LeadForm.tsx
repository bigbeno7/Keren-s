"use client";

import { Alert } from "./Alert";
import { runAction } from "./useAct";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check } from "lucide-react";
import type { Customer, Item, Lead } from "@/server/repo";
import { saveLeadAction } from "@/app/admin/actions";
import { splitFitting } from "@/lib/fitting";
import { searchCustomers } from "@/lib/search";
import { formatPrice, cn } from "@/lib/format";
import { CustomerForm } from "./CustomerForm";
import { leadSources } from "./labels";
import { Card, Field, inputCls, btnPrimary, btnGhost } from "./ui";

/** Values read from a pasted WhatsApp message; the form starts with them. */
export interface LeadDraft {
  customerId?: string;
  name?: string;
  phone?: string;
  email?: string;
  wanted?: string;
  event_date?: string;
  source?: string;
  notes?: string;
  items?: string[];
}

export function LeadForm({ lead, customers, items, preselectCustomer, draft }: { lead?: Lead; customers: Customer[]; items: Item[]; preselectCustomer?: string; draft?: LeadDraft }) {
  const router = useRouter();
  const [custs, setCusts] = useState(customers);
  const [customerId, setCustomerId] = useState(lead?.customer_id ?? draft?.customerId ?? preselectCustomer ?? "");
  const [q, setQ] = useState("");
  const [addingCustomer, setAddingCustomer] = useState(!lead && !preselectCustomer && !draft?.customerId && (customers.length === 0 || !!(draft?.name || draft?.phone)));
  const [selected, setSelected] = useState<string[]>(lead?.items ?? draft?.items ?? []);
  const [itemQ, setItemQ] = useState("");
  const [showItems, setShowItems] = useState((lead?.items.length ?? draft?.items?.length ?? 0) > 0);
  const [source, setSource] = useState(lead?.source ?? draft?.source ?? "וואטסאפ");
  const [error, setError] = useState<string | null>(null);
  /** Stopped to ask: her open inquiry (dup) or a clashing fitting time (confirm). */
  const [ask, setAsk] = useState<{ dup?: { id: string; name: string }; confirm?: boolean } | null>(null);
  const [lastFd, setLastFd] = useState<FormData | null>(null);
  const [pending, start] = useTransition();
  const fit = splitFitting(lead?.fitting_at ?? "");

  const customer = custs.find((c) => c.id === customerId);
  const filteredCusts = searchCustomers(custs, q);
  const filteredItems = itemQ.trim() ? items.filter((i) => `${i.title} ${i.designer} ${i.size} ${i.color}`.toLowerCase().includes(itemQ.trim().toLowerCase())) : items;

  function submit(fd: FormData, extra: Record<string, string> = {}) {
    setError(null);
    setAsk(null);
    fd.set("customer_id", customerId);
    fd.set("items", JSON.stringify(selected));
    fd.set("source", source);
    for (const [k, v] of Object.entries(extra)) fd.set(k, v);
    setLastFd(fd);
    start(async () => {
      const r = await runAction(() => saveLeadAction(lead?.id ?? null, fd));
      if (!r.ok) { setError(r.error); if (r.dup || r.confirm) setAsk({ dup: r.dup, confirm: r.confirm }); return; }
      router.push(`/admin/leads/${r.data}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {/* 1. Customer */}
      <Card>
        <p className="mb-3 text-[0.9rem] text-mocha">1 · מי פנתה</p>
        {customer ? (
          <div className="flex items-center justify-between rounded-xl bg-cream px-4 py-3">
            <span>{customer.name} <bdi dir="ltr" className="ms-2 text-[0.92rem] text-taupe">{customer.phone}</bdi></span>
            <button type="button" onClick={() => setCustomerId("")} className="inline-flex min-h-11 items-center px-2 text-[0.9rem] underline underline-offset-4">החלפה</button>
          </div>
        ) : addingCustomer ? (
          <CustomerForm defaults={draft ? { name: draft.name, phone: draft.phone, email: draft.email } : undefined} onSaved={(id, name, phone) => { setCusts((c) => [{ id, name, phone, email: "", notes: "", created_at: "" }, ...c]); setCustomerId(id); setAddingCustomer(false); }} />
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

      <form onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }} className="space-y-5">
        {/* 2. What she wants */}
        <Card className="space-y-4">
          <p className="text-[0.9rem] text-mocha">2 · מה היא מחפשת</p>
          <Field label="מה היא מחפשת" hint="במילים שלה: סוג בגד, צבע, מידה, סגנון">
            <textarea name="wanted" defaultValue={lead?.wanted ?? draft?.wanted} rows={2} placeholder="חליפה אלגנטית, ז׳קט וחצאית ארוכה" className={cn(inputCls, "h-auto py-3")} />
          </Field>
          <Field label="תאריך האירוע"><input name="event_date" type="date" defaultValue={lead?.event_date ?? draft?.event_date} className={inputCls} /></Field>
          <div>
            <span className="mb-1.5 block text-[0.9rem] text-mocha">איך הגיעה</span>
            <div className="flex flex-wrap gap-2">
              {leadSources.map((s) => (
                <button key={s} type="button" aria-pressed={source === s} onClick={() => setSource(s)} className={cn("h-11 rounded-full border px-3.5 text-[0.9rem]", source === s ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {/* 3. Fitting */}
        <Card className="space-y-3">
          <p className="text-[0.9rem] text-mocha">3 · מדידה בשואורום</p>
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <Field label="תאריך"><input name="fitting_date" type="date" defaultValue={fit.date} className={inputCls} /></Field>
            <Field label="שעה"><input name="fitting_time" type="time" step={900} defaultValue={fit.time} className={cn(inputCls, "w-32")} /></Field>
          </div>
          <p className="text-[0.85rem] text-taupe">אפשר להשאיר ריק ולקבוע אחר כך.</p>
        </Card>

        {/* 4. Pieces to prepare */}
        <Card>
          <div className="flex items-center justify-between">
            <p className="text-[0.9rem] text-mocha">4 · פריטים להכין למדידה {selected.length > 0 && `(${selected.length})`}</p>
            {!showItems && <button type="button" onClick={() => setShowItems(true)} className="inline-flex min-h-11 items-center px-2 text-[0.9rem] underline underline-offset-4">בחירה</button>}
          </div>
          {showItems && (
            <>
              <input value={itemQ} onChange={(e) => setItemQ(e.target.value)} type="search" placeholder="חיפוש פריט" className={cn(inputCls, "mt-3")} />
              <ul className="mt-3 grid max-h-[28rem] grid-cols-3 gap-2 overflow-y-auto">
                {filteredItems.map((it) => {
                  const on = selected.includes(it.id);
                  return (
                    <li key={it.id}>
                      <button type="button" aria-pressed={on} onClick={() => setSelected((s) => (on ? s.filter((x) => x !== it.id) : [...s, it.id]))}
                        className={cn("relative block w-full overflow-hidden rounded-xl border-2 text-start", on ? "border-espresso" : "border-transparent")}>
                        <div className="aspect-[4/5] bg-cream">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {it.images[0] && <img src={`${it.images[0]}?w=640`} alt="" className="h-full w-full object-cover" loading="lazy" />}
                        </div>
                        {on && <span className="absolute top-1.5 left-1.5 grid h-6 w-6 place-items-center rounded-full bg-espresso text-ivory"><Check className="h-3.5 w-3.5" /></span>}
                        <p className="line-clamp-1 px-1.5 pt-1 text-[0.82rem]">{it.title}</p>
                        <p className="px-1.5 pb-1.5 text-[0.8rem] text-taupe tabular-nums">{formatPrice(it.rental_price)}{it.size && ` · ${it.size}`}</p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Card>

        <Card>
          <Field label="הערות"><textarea name="notes" defaultValue={lead?.notes ?? draft?.notes} rows={2} placeholder="מידה, תקציב, מי המליצה…" className={cn(inputCls, "h-auto py-3")} /></Field>
        </Card>

        {error && (
          <Alert className="space-y-2" watch={error}>
            <p>{error}</p>
            {ask?.dup && (
              <div className="grid grid-cols-1 gap-2">
                <Link href={`/admin/leads/${ask.dup.id}`} className={cn(btnPrimary, "w-full")}>לפנייה הפתוחה שלה · לעדכן אותה</Link>
                <button type="button" disabled={pending} onClick={() => lastFd && submit(lastFd, { allow_second: "1" })} className={cn(btnGhost, "w-full")}>לפתוח בכל זאת פנייה נוספת</button>
              </div>
            )}
            {ask?.confirm && (
              <button type="button" disabled={pending} onClick={() => lastFd && submit(lastFd, { force: "1" })} className={cn(btnPrimary, "w-full")}>לקבוע בכל זאת</button>
            )}
          </Alert>
        )}
        <div className="flex gap-3">
          <button type="submit" disabled={pending || !customerId} className={cn(btnPrimary, "flex-1")}>{pending ? "שומרת…" : lead ? "שמירה" : "שמירת פנייה"}</button>
          <button type="button" onClick={() => router.push(lead ? `/admin/leads/${lead.id}` : "/admin/leads")} className={btnGhost}>ביטול</button>
        </div>
      </form>
    </div>
  );
}
