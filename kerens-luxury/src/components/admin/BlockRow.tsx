"use client";

import { useState } from "react";
import { ask } from "./ConfirmSheet";
import { Alert } from "./Alert";
import { useAct } from "./useAct";
import { endBlockAction, setBlockBackAction } from "@/app/admin/rental-actions";
import { addDays, formatDate, todayIL } from "@/lib/rental";
import { cn } from "@/lib/format";
import { btnGhost, btnPrimary, inputCls } from "./ui";

export const OPEN_END = "9999-12-31";
export const blockReasonHe: Record<string, string> = { cleaning: "בניקוי", repair: "בתיקון", damaged: "פגום", other: "חסום" };

export interface BlockLite { id: string; from_date: string; to_date: string; reason: string; note?: string }

/** One blocked piece (cleaner, repair…): back in stock now, or from a date Keren picks. */
export function BlockRow({ b, title, className }: { b: BlockLite; title?: React.ReactNode; className?: string }) {
  const { act, pending, error } = useAct();
  const [picking, setPicking] = useState(false);
  const back = b.to_date === OPEN_END ? "" : addDays(b.to_date, 1);
  const [date, setDate] = useState(back || addDays(todayIL(), 2));
  return (
    <div className={cn("space-y-2 rounded-xl bg-[#f4dcd3]/60 px-3 py-2.5 text-[0.9rem]", className)}>
      <p>
        {title && <>{title} · </>}{blockReasonHe[b.reason] ?? "חסום"} מ{formatDate(b.from_date)}
        {back ? ` · חוזר למלאי ב${formatDate(back)}` : " · עד שתסמני"}
        {b.note && <span className="block text-[0.82rem] text-taupe">{b.note}</span>}
      </p>
      {!picking ? (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={pending} onClick={() => void ask("לסמן שהפריט חזר למלאי עכשיו?").then((ok) => ok && act(() => endBlockAction(b.id)))} className={cn(btnPrimary, "h-11 px-3 text-[0.85rem]")}>
            חזר למלאי
          </button>
          <button type="button" disabled={pending} onClick={() => setPicking(true)} className={cn(btnGhost, "h-11 px-3 text-[0.85rem]")}>
            {back ? "שינוי תאריך חזרה" : "יחזור בתאריך…"}
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input type="date" value={date} min={todayIL()} onChange={(e) => setDate(e.target.value)} aria-label="תאריך החזרה למלאי" className={cn(inputCls, "h-11 flex-1")} />
          <button type="button" disabled={pending || !date} onClick={() => act(() => setBlockBackAction(b.id, date), () => setPicking(false))} className={cn(btnPrimary, "h-11 px-4 text-[0.85rem]")}>שמירה</button>
          <button type="button" onClick={() => setPicking(false)} className={cn(btnGhost, "h-11 px-3 text-[0.85rem]")}>ביטול</button>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
