"use client";

import { ask } from "./ConfirmSheet";
import { Alert } from "./Alert";
import { useState } from "react";
import type { RentalFull } from "@/server/repo";
import { handoverAction, addPaymentAction } from "@/app/admin/rental-actions";
import { conditionOutFromItem } from "@/lib/contract";
import { formatPrice, cn } from "@/lib/format";
import { PhotoButton } from "./PhotoButton";
import { useAct } from "./useAct";
import { Sheet, Choice, Field, inputCls, btnPrimary, btnGhost, alertCls, okCls } from "./ui";

const CONDS = [{ id: "excellent", he: "מצוין" }, { id: "good", he: "טוב" }, { id: "flaw", he: "פגם קיים" }];
const HOLD_METHODS = [{ id: "card", he: "אשראי" }, { id: "bit", he: "ביט" }, { id: "cash", he: "מזומן" }];
const PAY_METHODS = [{ id: "bit", he: "ביט" }, { id: "paybox", he: "פייבוקס" }, { id: "cash", he: "מזומן" }, { id: "card", he: "אשראי" }, { id: "transfer", he: "העברה" }];

/**
 * Handover (מסירה): what she takes, in what state, and the three things to check before the
 * dress leaves — payment, security hold, signed contract. Nothing blocks; missing items are named.
 */
export function HandoverSheet({ r, hold, balance, photoCounts, onClose }: {
  r: RentalFull; hold: number; balance: number; photoCounts: Record<string, number>; onClose: () => void;
}) {
  const { act, pending, error } = useAct();
  const [lines, setLines] = useState(() => r.lines.map((l) => ({
    item_id: l.item_id, title: l.item?.title ?? "פריט", size: l.item?.size ?? "",
    condition_out: l.condition_out || conditionOutFromItem(l.item?.condition ?? ""), notes_out: l.notes_out,
  })));
  const [held, setHeld] = useState(!!r.deposit_held);
  const [holdAmount, setHoldAmount] = useState(String(hold));
  const [holdMethod, setHoldMethod] = useState(r.hold_method || "card");
  const [paper, setPaper] = useState(false);
  const [payMethod, setPayMethod] = useState("");
  const signed = r.contract.state === "signed" || r.contract.state === "paper" || paper;
  const paid = balance <= 0;

  const missing = [!paid && `לא שולם (${formatPrice(balance)})`, !held && "אין מסגרת ביטחון", !signed && "אין חוזה חתום"].filter(Boolean) as string[];

  async function submit() {
    if (missing.length && !await ask(`חסר: ${missing.join(" · ")}\nלמסור בכל זאת?`, { ok: "למסור בכל זאת" })) return;
    act(() => handoverAction(r.id, {
      lines: lines.map((l) => ({ item_id: l.item_id, condition_out: l.condition_out, notes_out: l.notes_out })),
      hold: { held, amount: Number(holdAmount) || 0, method: holdMethod },
      paper_contract: paper,
    }), onClose);
  }

  return (
    <Sheet title={`מסירה ללקוחה · #${r.number}`} onClose={onClose} footer={
      <>
        {error && <Alert className="mb-2">{error}</Alert>}
        <button type="button" disabled={pending} onClick={submit} className={cn(btnPrimary, "w-full")}>{pending ? "שומרת…" : "מסירה ללקוחה"}</button>
        {missing.length > 0 && <p className="mt-1.5 text-center text-[0.85rem] text-[#7a3a24]">חסר: {missing.join(" · ")}</p>}
      </>
    }>
      <section className="space-y-3">
        <p className="text-[0.9rem] text-mocha">מצב הפריטים במסירה</p>
        {lines.map((l, i) => (
          <div key={l.item_id} className="space-y-2 rounded-2xl border border-espresso/8 bg-white p-3">
            <p className="text-[0.95rem]">{l.title}{l.size && <span className="text-taupe"> · {l.size}</span>}</p>
            <Choice label={`מצב ${l.title}`} value={l.condition_out} options={CONDS} onChange={(v) => setLines((x) => x.map((y, j) => (j === i ? { ...y, condition_out: v } : y)))} />
            <input value={l.notes_out} onChange={(e) => setLines((x) => x.map((y, j) => (j === i ? { ...y, notes_out: e.target.value } : y)))}
              placeholder={l.condition_out === "flaw" ? "מה הפגם? (למשל: כתם קטן בשרוול)" : "הערה (לא חובה)"} className={cn(inputCls, "h-11")} />
            <PhotoButton rentalId={r.id} itemId={l.item_id} stage="pickup" count={photoCounts[l.item_id] ?? 0} />
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <p className="text-[0.9rem] text-mocha">לפני שהשמלה יוצאת</p>
        {/* 1 · payment */}
        <div className="space-y-2 rounded-2xl border border-espresso/8 bg-white p-3">
          <p className="text-[0.95rem]">1 · תשלום</p>
          {paid ? <p className={okCls}>שולם ✓</p> : (
            <>
              <p className="text-[0.9rem] text-[#7a3a24]">נשאר לתשלום {formatPrice(balance)}</p>
              <Choice label="אמצעי תשלום" value={payMethod} options={PAY_METHODS} onChange={setPayMethod} />
              <button type="button" disabled={pending || !payMethod} onClick={() => act(() => addPaymentAction(r.id, { amount: balance, kind: "payment", method: payMethod }))} className={cn(btnGhost, "w-full")}>
                עדכון ששולם {formatPrice(balance)}
              </button>
            </>
          )}
        </div>
        {/* 2 · hold */}
        <div className="space-y-2 rounded-2xl border border-espresso/8 bg-white p-3">
          <label className="flex items-center gap-3 text-[0.95rem]">
            <input type="checkbox" checked={held} onChange={(e) => setHeld(e.target.checked)} className="h-5 w-5 accent-[#2a1d15]" />
            2 · נלקחה מסגרת ביטחון
          </label>
          {held && (
            <>
              <Field label="סכום המסגרת (₪)" hint="לפי התקנון (טיוטה): בגובה סכום ההשכרה">
                <input value={holdAmount} onChange={(e) => setHoldAmount(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" dir="ltr" className={inputCls} />
              </Field>
              <Choice label="אמצעי המסגרת" value={holdMethod} options={HOLD_METHODS} onChange={setHoldMethod} />
            </>
          )}
        </div>
        {/* 3 · contract */}
        <div className="space-y-2 rounded-2xl border border-espresso/8 bg-white p-3">
          <p className="text-[0.95rem]">3 · חוזה</p>
          {r.contract.state === "signed" ? <p className={okCls}>נחתם בטלפון ✓</p> : r.contract.state === "paper" ? <p className={okCls}>חוזה נייר נחתם ✓</p> : (
            <>
              <p className="text-[0.88rem] text-taupe">
                {r.contract.state === "pending" ? "החוזה נשלח וממתין לחתימה. אפשר לבקש ממנה לחתום עכשיו מהטלפון." : r.contract.state.startsWith("stale") ? "החוזה לא תואם לשינויים — הפיקי חוזה חדש מכרטיס החוזה." : "עוד לא נשלח חוזה. אפשר להפיק מכרטיס החוזה, או להחתים על נייר."}
              </p>
              <label className="flex items-center gap-3 text-[0.92rem]">
                <input type="checkbox" checked={paper} onChange={(e) => setPaper(e.target.checked)} className="h-5 w-5 accent-[#2a1d15]" />
                נחתם חוזה נייר בשואורום
              </label>
            </>
          )}
          <p className="text-[0.82rem] text-taupe">אם החוזה הופק לפני המסירה, מצב הפריטים שנרשם כאן ייכנס לחוזה מעודכן לאישור.</p>
        </div>
      </section>
    </Sheet>
  );
}
