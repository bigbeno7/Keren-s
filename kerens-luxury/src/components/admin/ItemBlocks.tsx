"use client";

import { ask } from "./ConfirmSheet";
import { Alert } from "./Alert";
import { useState } from "react";
import type { ItemBlock } from "@/server/rentals";
import { addBlockAction, endBlockAction } from "@/app/admin/rental-actions";
import { formatDate, todayIL } from "@/lib/rental";
import { cn } from "@/lib/format";
import { useAct } from "./useAct";
import { Card, Choice, Field, inputCls, btnPrimary, btnGhost, alertCls } from "./ui";

const REASONS = [{ id: "cleaning", he: "בניקוי" }, { id: "repair", he: "בתיקון" }, { id: "damaged", he: "פגום" }, { id: "other", he: "אחר" }];
const reasonHe = Object.fromEntries(REASONS.map((r) => [r.id, r.he]));
const OPEN = "9999-12-31";

/** "זמינות": dates the piece cannot be rented (cleaner, repair…). Blocks it in the admin form and on the site. */
export function ItemBlocks({ itemId, blocks }: { itemId: string; blocks: ItemBlock[] }) {
  const { act, pending, error } = useAct();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(todayIL());
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("cleaning");
  const [note, setNote] = useState("");
  return (
    <Card className="mt-6 space-y-3">
      <p className="text-[0.9rem] text-mocha">זמינות</p>
      {blocks.length === 0 && <p className="text-[0.9rem] text-taupe">הפריט זמין (חוץ מהשכרות שכבר נקבעו).</p>}
      <ul className="space-y-2">
        {blocks.map((b) => (
          <li key={b.id} className="flex items-center gap-2 rounded-xl bg-[#f4dcd3]/60 px-3 py-2 text-[0.9rem]">
            <span className="flex-1">
              {reasonHe[b.reason] ?? "חסום"} · מ{formatDate(b.from_date)}{b.to_date === OPEN ? " (עד שתסמני)" : ` עד ${formatDate(b.to_date)}`}
              {b.note && <span className="block text-[0.82rem] text-taupe">{b.note}</span>}
            </span>
            <button type="button" disabled={pending} onClick={() => void ask("לסמן שהפריט זמין שוב?").then((ok) => ok && act(() => endBlockAction(b.id)))} className={cn(btnGhost, "h-11 px-3 text-[0.85rem]")}>
              {b.reason === "cleaning" ? "חזר מהניקוי" : b.reason === "repair" ? "חזר מהתיקון" : "הסרת החסימה"}
            </button>
          </li>
        ))}
      </ul>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center px-2 text-[0.9rem] underline underline-offset-4">+ חסימת תאריכים</button>
      ) : (
        <div className="space-y-2 rounded-xl bg-cream p-3">
          <Choice label="סיבה" value={reason} options={REASONS} onChange={setReason} />
          <div className="grid grid-cols-2 gap-2">
            <Field label="מתאריך"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} /></Field>
            <Field label="עד (ריק = עד שתסמני)"><input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={inputCls} /></Field>
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="הערה (לא חובה)" className={inputCls} />
          <button type="button" disabled={pending || !from} onClick={() => act(() => addBlockAction(itemId, { from, to, reason, note }), () => { setOpen(false); setNote(""); setTo(""); })} className={cn(btnPrimary, "w-full")}>חסימה</button>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
    </Card>
  );
}
