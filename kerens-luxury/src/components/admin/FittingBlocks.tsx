"use client";

import { ask } from "./ConfirmSheet";
import { Alert } from "./Alert";
import { useState } from "react";
import { CalendarOff, Trash2 } from "lucide-react";
import { addFittingBlockAction, removeFittingBlockAction, type AffectedFitting } from "@/app/admin/actions";
import type { FittingBlockRow } from "@/server/repo";
import { formatFitting } from "@/lib/fitting";
import { formatDate, todayIL } from "@/lib/rental";
import { useAct } from "./useAct";
import { Card, Field, inputCls, btnPrimary, alertCls, noteCls } from "./ui";
import { cn } from "@/lib/format";

const dayName = new Intl.DateTimeFormat("he-IL", { weekday: "long", timeZone: "UTC" });

/** Holidays, busy days, a few hours: the personal links do not offer fitting slots then. */
export function FittingBlocks({ blocks, affected }: { blocks: FittingBlockRow[]; affected: Record<string, AffectedFitting[]> }) {
  const { act, pending, error } = useAct();
  const [date, setDate] = useState("");
  const [allDay, setAllDay] = useState(true);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [note, setNote] = useState("");
  const [hit, setHit] = useState<AffectedFitting[] | null>(null);

  function add() {
    setHit(null);
    act(() => addFittingBlockAction({ date, start: allDay ? "" : start, end: allDay ? "" : end, note }), (r) => {
      setHit((r.data as AffectedFitting[]) ?? []);
      setDate(""); setStart(""); setEnd(""); setNote("");
    });
  }

  return (
    <Card className="mb-4 space-y-4">
      <div id="closed">
        <p className="flex items-center gap-2 text-[0.9rem] text-mocha"><CalendarOff strokeWidth={1.4} className="h-4 w-4" /> ימים ושעות סגורים למדידות</p>
        <p className="mt-0.5 text-[0.82rem] text-taupe">חג, יום עמוס או אירוע משפחתי: בימים האלה הקישורים לא יציעו מועדי מדידה.</p>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <Field label="תאריך"><input type="date" min={todayIL()} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
        <div className="flex gap-2">
          {[{ v: true, he: "כל היום" }, { v: false, he: "רק כמה שעות" }].map((o) => (
            <button key={o.he} type="button" aria-pressed={allDay === o.v} onClick={() => setAllDay(o.v)}
              className={cn("h-11 rounded-full border px-4 text-[0.92rem]", allDay === o.v ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>{o.he}</button>
          ))}
        </div>
        {!allDay && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="משעה"><input type="time" step={900} value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} /></Field>
            <Field label="עד שעה"><input type="time" step={900} value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} /></Field>
          </div>
        )}
        <Field label="הערה (רק לך)"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ראש השנה, איסופים, אירוע…" className={inputCls} /></Field>
        <button type="button" onClick={add} disabled={pending || !date || (!allDay && (!start || !end))} className={cn(btnPrimary, "w-full")}>{pending ? "שומרת…" : "סגירת המועד"}</button>
      </div>
      {hit && (hit.length ? (
        <div className={noteCls}>
          <p>נסגר. כבר קבועות מדידות במועד הזה — כדאי לתאם איתן מועד אחר:</p>
          <AffectedList list={hit} />
        </div>
      ) : <p className="text-[0.88rem] text-[#3d5230]">נסגר ✓ אין מדידות קבועות במועד הזה.</p>)}
      {error && <Alert>{error}</Alert>}
      {blocks.length > 0 && (
        <ul className="divide-y divide-espresso/8 border-t border-espresso/8">
          {blocks.map((b) => (
            <li key={b.id} className="py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[0.95rem]">{dayName.format(new Date(`${b.date}T00:00:00Z`))} {formatDate(b.date)} · {b.start ? <bdi dir="ltr">{b.start}–{b.end}</bdi> : "כל היום"}</p>
                  {b.note && <p className="truncate text-[0.85rem] text-taupe">{b.note}</p>}
                </div>
                <button type="button" aria-label="פתיחה מחדש" disabled={pending} onClick={() => { void ask("לפתוח שוב את המועד הזה למדידות?").then((ok) => { if (ok) act(() => removeFittingBlockAction(b.id)); }); }} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-espresso/15 bg-white">
                  <Trash2 strokeWidth={1.4} className="h-4 w-4" />
                </button>
              </div>
              {(affected[b.id]?.length ?? 0) > 0 && <div className={cn(noteCls, "mt-2")}><p>מדידות קבועות במועד הסגור:</p><AffectedList list={affected[b.id]} /></div>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AffectedList({ list }: { list: AffectedFitting[] }) {
  return (
    <ul className="mt-2 space-y-2">
      {list.map((f) => (
        <li key={f.leadId} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <a href={`/admin/leads/${f.leadId}`} className="underline underline-offset-4">{f.name || "לקוחה"}</a>
          <span>{formatFitting(f.at)}</span>
          {f.wa && <a href={f.wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded-full border border-current px-3 text-[0.85rem]">הודעה לקבוע מועד אחר</a>}
        </li>
      ))}
    </ul>
  );
}
