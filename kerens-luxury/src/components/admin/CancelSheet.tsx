"use client";

import { ask } from "./ConfirmSheet";
import { Alert } from "./Alert";
import { useState } from "react";
import type { RentalFull } from "@/server/repo";
import { cancelRentalAction } from "@/app/admin/rental-actions";
import { rental as terms } from "@/config/brand";
import { cancellationTier, creditExpiry, formatDateY, todayIL } from "@/lib/rental";
import { formatPrice, cn } from "@/lib/format";
import { useAct } from "./useAct";
import { Sheet, Choice, Field, inputCls, btnPrimary, alertCls, noteCls } from "./ui";

const METHODS = [{ id: "bit", he: "ביט" }, { id: "paybox", he: "פייבוקס" }, { id: "cash", he: "מזומן" }, { id: "card", he: "אשראי" }, { id: "transfer", he: "העברה" }];

/**
 * Cancelling (or rejecting a site request). Suggests the outcome from the (draft) terms —
 * refund within the free window, credit far enough ahead, otherwise nothing — and lets Keren
 * choose otherwise. When Keren cancels, the customer gets her money back (or credit, if she prefers).
 */
export function CancelSheet({ r, noShow = false, onClose }: { r: RentalFull; noShow?: boolean; onClose: () => void }) {
  const { act, pending, error } = useAct();
  const request = r.status === "request";
  const tier = cancellationTier(r.created_at, r.event_date, new Date());
  const [by, setBy] = useState<"customer" | "keren">(request ? "keren" : "customer");
  const [reason, setReason] = useState(noShow ? "לא הגיעה לאיסוף" : request ? "הפריט לא זמין" : "");
  const suggested = by === "keren" ? "refund" : noShow ? "none" : tier.outcome;
  const [outcome, setOutcome] = useState<"refund" | "credit" | "none">(suggested);
  const [amount, setAmount] = useState(String(r.paid));
  const [method, setMethod] = useState("");

  const pickBy = (b: "customer" | "keren") => {
    setBy(b);
    setOutcome(b === "keren" ? "refund" : noShow ? "none" : tier.outcome);
  };

  async function submit() {
    const money = outcome === "refund" ? `החזר ${formatPrice(Number(amount) || 0)}` : outcome === "credit" ? `זיכוי ${formatPrice(Number(amount) || 0)}` : "בלי החזר";
    const what = request
      ? "לדחות את הבקשה?\nהתאריכים ישתחררו באתר."
      : `לבטל את ההשכרה #${r.number}?\n${[`שולם עד עכשיו: ${formatPrice(r.paid)}`, r.paid > 0 && money, `מסגרת ביטחון: ${r.deposit_held ? "נלקחה" : "לא נלקחה"}`].filter(Boolean).join(" · ")}\nהתאריכים ישתחררו להשכרות אחרות.`;
    if (!(await ask(what, { ok: request ? "כן, לדחות" : "כן, לבטל" }))) return;
    act(() => cancelRentalAction(r.id, { by, reason, outcome: request ? "none" : outcome, amount: Number(amount) || 0, method }), onClose);
  }

  const n = Number(amount) || 0;
  return (
    <Sheet title={request ? "דחיית הבקשה" : `ביטול השכרה #${r.number}`} onClose={onClose} footer={
      <>
        {error && <Alert className="mb-2">{error}</Alert>}
        <button type="button" disabled={pending} onClick={submit} className={cn(btnPrimary, "w-full bg-[#9a4a33]")}>
          {pending ? "שומרת…" : request ? "דחיית הבקשה" : outcome === "refund" && n ? `ביטול · החזר ${formatPrice(n)}` : outcome === "credit" && n ? `ביטול · זיכוי ${formatPrice(n)}` : "ביטול ההשכרה"}
        </button>
      </>
    }>
      {!request && (
        <>
          <div>
            <p className="mb-1.5 text-[0.9rem] text-mocha">מי ביטלה?</p>
            <Choice label="מי ביטלה" value={by} options={[{ id: "customer", he: "הלקוחה" }, { id: "keren", he: "אני (קרן)" }]} onChange={pickBy} />
          </div>
          <div className={noteCls}>
            {by === "keren"
              ? "ביטול מצד הסטודיו: הלקוחה מקבלת את כל הכסף בחזרה (או זיכוי, אם היא מעדיפה)."
              : noShow
                ? "לא הגיעה לאיסוף — לפי התקנון (טיוטה): ללא החזר. אפשר לבחור אחרת."
                : <>לפי התקנון (טיוטה): <b>{tier.he}</b> — {tier.why}.</>}
          </div>
        </>
      )}
      <Field label="סיבה">
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={request ? "הפריט לא זמין" : "למשל: האירוע נדחה"} className={inputCls} />
      </Field>
      {!request && (
        <>
          <div>
            <p className="mb-1.5 text-[0.9rem] text-mocha">מה קורה עם הכסף?</p>
            <Choice label="תוצאה" value={outcome} onChange={setOutcome} options={[
              { id: "refund", he: suggested === "refund" ? "החזר כספי (מומלץ)" : "החזר כספי" },
              { id: "credit", he: suggested === "credit" ? "זיכוי (מומלץ)" : "זיכוי" },
              { id: "none", he: suggested === "none" ? "ללא החזר (מומלץ)" : "ללא החזר" },
            ]} />
          </div>
          {r.paid === 0 && outcome !== "none" && <p className="text-[0.88rem] text-taupe">עוד לא נרשם תשלום — אין מה להחזיר.</p>}
          {r.paid > 0 && outcome !== "none" && (
            <Field label={outcome === "refund" ? "סכום ההחזר (₪)" : "סכום הזיכוי (₪)"} hint={`שולם ${formatPrice(r.paid)}${outcome === "credit" ? ` · הזיכוי בתוקף עד ${formatDateY(creditExpiry(todayIL()))} (${terms.creditValidityMonths} חודשים)` : ""}`}>
              <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" dir="ltr" className={inputCls} />
            </Field>
          )}
          {outcome === "refund" && n > 0 && (
            <div>
              <p className="mb-1.5 text-[0.9rem] text-mocha">איך הוחזר?</p>
              <Choice label="אמצעי ההחזר" value={method} options={METHODS} onChange={setMethod} />
            </div>
          )}
          {r.credit_used > 0 && <p className="text-[0.85rem] text-taupe">בהשכרה הזאת נוצל זיכוי של {formatPrice(r.credit_used)}. בהחזר או בזיכוי הוא חוזר ללקוחה; ב&quot;ללא החזר&quot; הוא נשאר מנוצל.</p>}
        </>
      )}
      <p className="text-[0.82rem] text-taupe">אחרי השמירה יופיע כפתור לשליחת הודעה ללקוחה בוואטסאפ.</p>
    </Sheet>
  );
}
