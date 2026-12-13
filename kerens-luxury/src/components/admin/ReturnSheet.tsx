"use client";

import { ask } from "./ConfirmSheet";
import { Alert } from "./Alert";
import { useState } from "react";
import { X } from "lucide-react";
import type { RentalFull } from "@/server/repo";
import { returnAction } from "@/app/admin/rental-actions";
import { rental as terms } from "@/config/brand";
import { chargeKindHe, formatDate } from "@/lib/rental";
import { formatPrice, cn } from "@/lib/format";
import { PhotoButton } from "./PhotoButton";
import { useAct } from "./useAct";
import { Sheet, Choice, inputCls, btnPrimary, alertCls, noteCls } from "./ui";

const CONDS = [
  { id: "ok", he: "תקין" }, { id: "cleaning", he: "לניקוי" }, { id: "stain", he: "כתם" },
  { id: "damage", he: "נזק" }, { id: "missing", he: "חסר חלק" }, { id: "zipper", he: "רוכסן" },
];
/** Conditions that usually carry a charge. Zipper has a fixed fee in the terms; the others are typed in. */
const CHARGED = ["stain", "damage", "missing", "zipper"];

interface ChargeRow { key: string; item_id: string; kind: string; amount: string; note: string }

/**
 * Return check (קבלת החזרה): each piece's state, photos, and any extra charges. Pieces that are not
 * OK are blocked for new bookings until Keren marks them back (item page → זמינות).
 */
export function ReturnSheet({ r, daysLate, photoCounts, onClose, onWarning }: {
  r: RentalFull; daysLate: number; photoCounts: Record<string, number>; onClose: () => void; onWarning: (w: string) => void;
}) {
  const { act, pending, error, setError } = useAct();
  const [lines, setLines] = useState(() => r.lines.map((l) => ({ item_id: l.item_id, title: l.item?.title ?? "פריט", condition_in: "ok", notes_in: "" })));
  const [charges, setCharges] = useState<ChargeRow[]>(() =>
    daysLate > 0 ? [{ key: "late", item_id: "", kind: "late", amount: String(daysLate * terms.lateDayFee * r.lines.length), note: `${daysLate} ימי איחור × ${r.lines.length} פריטים × ${terms.lateDayFee} ₪` }] : []);

  function setCond(i: number, cond: string) {
    const l = lines[i];
    setLines((x) => x.map((y, j) => (j === i ? { ...y, condition_in: cond } : y)));
    // One suggested charge per piece, following its state.
    setCharges((c) => {
      const rest = c.filter((x) => x.key !== `auto-${l.item_id}`);
      if (!CHARGED.includes(cond)) return rest;
      return [...rest, { key: `auto-${l.item_id}`, item_id: l.item_id, kind: cond, amount: cond === "zipper" ? String(terms.zipperFee) : "", note: l.title }];
    });
  }

  async function submit() {
    if (charges.some((c) => !(Number(c.amount) > 0))) { setError("לכל חיוב צריך סכום — או להסיר אותו (✕)"); return; }
    const bad = lines.filter((l) => l.condition_in !== "ok");
    if (bad.length && !await ask(`${bad.map((l) => l.title).join(", ")} ייחסמו להשכרות חדשות עד שתסמני שחזרו מהניקוי/תיקון. להמשיך?`)) return;
    act(() => returnAction(r.id, {
      lines: lines.map((l) => ({ item_id: l.item_id, condition_in: l.condition_in, notes_in: l.notes_in })),
      charges: charges.map((c) => ({ item_id: c.item_id, kind: c.kind, amount: Number(c.amount), note: c.note })),
    }), (res) => { const w = (res.data as { warning?: string } | undefined)?.warning; if (w) onWarning(w); onClose(); });
  }

  const sum = charges.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  return (
    <Sheet title={`קבלת החזרה · #${r.number}`} onClose={onClose} footer={
      <>
        {error && <Alert className="mb-2">{error}</Alert>}
        <button type="button" disabled={pending} onClick={submit} className={cn(btnPrimary, "w-full")}>
          {pending ? "שומרת…" : sum ? `הפריטים הוחזרו · חיובים ${formatPrice(sum)}` : "הפריטים הוחזרו"}
        </button>
      </>
    }>
      {daysLate > 0 && <p className={noteCls}>ההחזרה באיחור של {daysLate} {daysLate === 1 ? "יום" : "ימים"} (היה אמור לחזור ב{formatDate(r.return_date)}).</p>}
      <section className="space-y-3">
        <p className="text-[0.9rem] text-mocha">מצב הפריטים בהחזרה</p>
        {lines.map((l, i) => {
          const out = r.lines.find((x) => x.item_id === l.item_id);
          return (
            <div key={l.item_id} className="space-y-2 rounded-2xl border border-espresso/8 bg-white p-3">
              <p className="text-[0.95rem]">{l.title}</p>
              {out?.condition_out && <p className="text-[0.82rem] text-taupe">במסירה: {({ excellent: "מצוין", good: "טוב", flaw: "פגם קיים" } as Record<string, string>)[out.condition_out]}{out.notes_out && ` · ${out.notes_out}`}</p>}
              <Choice label={`מצב ${l.title}`} value={l.condition_in} options={CONDS} onChange={(v) => setCond(i, v)} />
              <input value={l.notes_in} onChange={(e) => setLines((x) => x.map((y, j) => (j === i ? { ...y, notes_in: e.target.value } : y)))} placeholder="הערה (לא חובה)" className={cn(inputCls, "h-11")} />
              <PhotoButton rentalId={r.id} itemId={l.item_id} stage="return" count={photoCounts[l.item_id] ?? 0} />
            </div>
          );
        })}
      </section>

      <section className="space-y-2">
        <p className="text-[0.9rem] text-mocha">חיובים נוספים</p>
        {charges.length === 0 && <p className="text-[0.88rem] text-taupe">אין חיובים.</p>}
        {charges.map((c, i) => (
          <div key={c.key} className="space-y-2 rounded-2xl border border-espresso/8 bg-white p-3">
            <div className="flex items-center justify-between">
              <p className="text-[0.92rem]">{chargeKindHe[c.kind]}{c.kind === "zipper" && <span className="text-taupe"> · לפי התקנון</span>}</p>
              <button type="button" aria-label="הסרת החיוב" onClick={() => setCharges((x) => x.filter((_, j) => j !== i))} className="grid h-10 w-10 place-items-center rounded-full text-mocha"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex gap-2">
              <input value={c.amount} onChange={(e) => setCharges((x) => x.map((y, j) => (j === i ? { ...y, amount: e.target.value.replace(/[^\d]/g, "") } : y)))}
                inputMode="numeric" dir="ltr" placeholder={c.kind === "late" ? "סכום" : "עלות"} aria-label="סכום" className={cn(inputCls, "h-11 w-28")} />
              <input value={c.note} onChange={(e) => setCharges((x) => x.map((y, j) => (j === i ? { ...y, note: e.target.value } : y)))} placeholder="פירוט" aria-label="פירוט" className={cn(inputCls, "h-11 flex-1")} />
            </div>
            {c.kind === "late" && <p className="text-[0.8rem] text-taupe">לפי התקנון: {terms.lateDayFee} ₪ ליום איחור לכל פריט. אפשר לשנות או להסיר.</p>}
            {(c.kind === "stain" || c.kind === "damage") && <p className="text-[0.8rem] text-taupe">לפי התקנון: עלות התיקון או הניקוי המיוחד. נזק שלא ניתן לתקן — שווי הפריט.</p>}
            {c.kind === "missing" && <p className="text-[0.8rem] text-taupe">לפי התקנון: שווי הפריט כפי שמופיע בחוזה.</p>}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {(["cleaning", "late", "other"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setCharges((x) => [...x, { key: `${k}-${Date.now()}`, item_id: "", kind: k, amount: "", note: "" }])}
              className="h-10 rounded-full border border-dashed border-espresso/30 px-3 text-[0.88rem]">+ {chargeKindHe[k]}</button>
          ))}
        </div>
      </section>
    </Sheet>
  );
}
