"use client";

import { ask } from "./ConfirmSheet";
import { Alert } from "./Alert";
import { useState } from "react";
import Link from "next/link";
import { MessageCircle, Check, Undo2, Printer, FileSignature, Pencil, X } from "lucide-react";
import type { RentalFull } from "@/server/repo";
import type { RentalPayment, RentalCharge } from "@/server/rentals";
import {
  setRentalStatusAction, logMessageAction, addPaymentAction, removePaymentAction, addChargeAction, removeChargeAction,
  settleHoldAction, undoSettleAction, undoReturnAction, restoreRentalAction, createContractAction,
} from "@/app/admin/rental-actions";
import { brand } from "@/config/brand";
import { advanceFor, chargeKindHe, creditExpiry, finalStatementText, formatDate, paymentKindHe, paymentMethodHe } from "@/lib/rental";
import { contractStateHe } from "@/lib/contract";
import { formatPrice, cn } from "@/lib/format";
import { waTo } from "./wa";
import { PayQRButton } from "./PayQR";
import { HandoverSheet } from "./HandoverSheet";
import { ReturnSheet } from "./ReturnSheet";
import { CancelSheet } from "./CancelSheet";
import * as T from "./rentalTexts";
import { useAct } from "./useAct";
import { Card, Chip, Choice, btnPrimary, btnGhost, inputCls, alertCls, okCls, noteCls } from "./ui";

const KINDS = [{ id: "advance", he: "מקדמה" }, { id: "payment", he: "תשלום" }, { id: "refund", he: "החזר" }];
const METHODS = [{ id: "bit", he: "ביט" }, { id: "paybox", he: "פייבוקס" }, { id: "cash", he: "מזומן" }, { id: "card", he: "אשראי" }, { id: "transfer", he: "העברה" }];
const dt = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function RentalActions({ r, hold, balance, payments, charges, photoCounts, paymentLink, paymentNote, advanceSetting, today, daysLate, isNew }: {
  r: RentalFull;
  hold: number;
  /** total + charges − credit − paid */
  balance: number;
  payments: RentalPayment[];
  charges: RentalCharge[];
  photoCounts: { pickup: Record<string, number>; return: Record<string, number> };
  paymentLink: string;
  paymentNote: string;
  advanceSetting: string;
  today: string;
  daysLate: number;
  isNew: boolean;
}) {
  const { act, pending, error, setError } = useAct();
  const [sheet, setSheet] = useState<null | "handover" | "return" | "cancel" | "noshow">(null);
  const [warning, setWarning] = useState("");
  const first = r.customer?.name.split(" ")[0] ?? "";
  const tr: T.TextRental = {
    first, items: r.lines.map((l) => l.item?.title).filter(Boolean).join(", "),
    event_date: r.event_date, pickup_date: r.pickup_date, return_date: r.return_date, total: r.total, hold,
  };

  const openWA = (text: string, log?: string, markRequested = false) => {
    const link = r.customer?.phone ? waTo(r.customer.phone, text) : null;
    if (!link) { setError("ללקוחה אין מספר טלפון"); return; }
    window.open(link, "_blank", "noopener");
    if (log) act(() => logMessageAction(r.id, log, markRequested));
  };

  const live = r.status === "request" || r.status === "confirmed" || r.status === "picked_up";
  const noShow = r.status === "confirmed" && r.pickup_date < today;
  const waBtn = (label: string, text: string, log: string) => (
    <button type="button" onClick={() => openWA(text, log)} className={btnGhost}><MessageCircle className="h-4 w-4" strokeWidth={1.4} /> {label}</button>
  );

  return (
    <div className="space-y-4">
      {isNew && r.status === "confirmed" && (
        <p className={noteCls}>ההשכרה נשמרה ✓ הצעד הבא: שליחת חוזה לחתימה ← בקשת {advanceFor(advanceSetting, balance) ? "מקדמה" : "תשלום"}.</p>
      )}
      {warning && <p role="status" className={noteCls}>{warning}</p>}

      {/* ── Status ── */}
      <Card className="space-y-2">
        <p className="text-[0.9rem] text-mocha">סטטוס</p>
        {r.status === "request" && (
          <>
            <button type="button" disabled={pending} onClick={() => act(() => setRentalStatusAction(r.id, "confirmed"))} className={cn(btnPrimary, "w-full")}><Check className="h-4 w-4" /> אישור ושריון</button>
            <div className="grid grid-cols-2 gap-2">
              <Link href={`/admin/rentals/${r.id}/edit`} className={btnGhost}><Pencil className="h-4 w-4" strokeWidth={1.4} /> עריכה</Link>
              <button type="button" onClick={() => setSheet("cancel")} className={cn(btnGhost, "text-[#9a4a33]")}>דחיית הבקשה</button>
            </div>
          </>
        )}
        {r.status === "confirmed" && (
          <>
            {noShow && (
              <div className={cn(alertCls, "space-y-2")}>
                <p>לא נאסף — האיסוף היה ב{formatDate(r.pickup_date)}.</p>
                <div className="grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => openWA(T.noShowText(tr), "תזכורת: לא הגיעה לאיסוף")} className={cn(btnGhost, "px-2 text-[0.88rem]")}>תזכורת</button>
                  <button type="button" onClick={() => setSheet("handover")} className={cn(btnGhost, "px-2 text-[0.88rem]")}>נאסף באיחור</button>
                  <button type="button" onClick={() => setSheet("noshow")} className={cn(btnGhost, "px-2 text-[0.88rem] text-[#9a4a33]")}>לא הגיעה</button>
                </div>
              </div>
            )}
            <button type="button" disabled={pending} onClick={() => setSheet("handover")} className={cn(btnPrimary, "w-full")}><Check className="h-4 w-4" /> הפריטים נאספו — מסירה</button>
            <div className="grid grid-cols-2 gap-2">
              {waBtn("תזכורת איסוף", T.pickupText(tr), "תזכורת איסוף")}
              <Link href={`/admin/rentals/${r.id}/edit`} className={btnGhost}><Pencil className="h-4 w-4" strokeWidth={1.4} /> עריכה</Link>
            </div>
            <button type="button" onClick={() => setSheet("cancel")} className="min-h-11 w-full text-[0.92rem] text-[#9a4a33]">ביטול השכרה</button>
            {r.source === "site" && (
              <button type="button" disabled={pending} onClick={() => act(() => setRentalStatusAction(r.id, "request"))} className="flex min-h-11 w-full items-center justify-center gap-1.5 text-[0.9rem] text-mocha"><Undo2 strokeWidth={1.5} className="h-4 w-4" /> ביטול האישור (חזרה לבקשה)</button>
            )}
          </>
        )}
        {r.status === "picked_up" && (
          <>
            {daysLate > 0 && <p className={alertCls}>באיחור של {daysLate} {daysLate === 1 ? "יום" : "ימים"} — היה אמור לחזור ב{formatDate(r.return_date)}.</p>}
            <button type="button" disabled={pending} onClick={() => setSheet("return")} className={cn(btnPrimary, "w-full")}><Check className="h-4 w-4" /> קבלת החזרה</button>
            <div className="grid grid-cols-2 gap-2">
              {daysLate > 0 ? waBtn("הודעת איחור", T.lateText(tr), "הודעת איחור") : waBtn("תזכורת החזרה", T.returnText(tr), "תזכורת החזרה")}
              <Link href={`/admin/rentals/${r.id}/edit`} className={btnGhost}>ימים נוספים</Link>
            </div>
            <button type="button" disabled={pending} onClick={() => void ask("לבטל את המסירה? (ההשכרה תחזור למשוריין)").then((ok) => ok && act(() => setRentalStatusAction(r.id, "confirmed")))} className="flex min-h-11 w-full items-center justify-center gap-1.5 text-[0.9rem] text-mocha"><Undo2 strokeWidth={1.5} className="h-4 w-4" /> ביטול: הפריטים עוד לא נאספו</button>
          </>
        )}
        {r.status === "returned" && (
          <>
            <p className={okCls}>הוחזר {r.returned_at && dt(r.returned_at)}</p>
            <button type="button" onClick={() => openWA(finalStatementText({
              first, brandName: brand.name, total: r.total, paid: r.paid, creditUsed: r.credit_used,
              charges: charges.map((c) => ({ kind: c.kind, amount: c.amount, note: c.note })),
              hold, holdHeld: !!r.deposit_held, holdReleased: !!r.hold_released_at, captured: r.hold_captured, instagram: brand.instagramHandle,
            }), "סיכום ללקוחה")} className={cn(btnGhost, "w-full")}><MessageCircle className="h-4 w-4" strokeWidth={1.4} /> סיכום ללקוחה</button>
            <button type="button" disabled={pending} onClick={() => void ask("לבטל את קבלת ההחזרה? חיובים וחסימות שנרשמו בה יוסרו.").then((ok) => ok && act(() => undoReturnAction(r.id)))} className="flex min-h-11 w-full items-center justify-center gap-1.5 text-[0.9rem] text-mocha"><Undo2 strokeWidth={1.5} className="h-4 w-4" /> ביטול: הפריטים עוד לא הוחזרו</button>
          </>
        )}
        {r.status === "cancelled" && (
          <>
            <p className="rounded-xl bg-linen px-4 py-3 text-[0.9rem] text-mocha">
              {r.prev_status === "request" ? "הבקשה נדחתה" : "בוטל"}{r.cancelled_by && ` ע״י ${r.cancelled_by === "keren" ? "קרן" : "הלקוחה"}`}{r.cancel_reason && ` · ${r.cancel_reason}`}
              {r.cancel_outcome && r.prev_status !== "request" && ` · ${r.cancel_outcome === "refund" ? `החזר ${formatPrice(r.refund_amount)}` : r.cancel_outcome === "credit" ? `זיכוי ${formatPrice(r.refund_amount)}` : "ללא החזר"}`}
            </p>
            {r.cancelled_at && (
              <button type="button" onClick={() => openWA(T.cancelText(tr, {
                by: r.cancelled_by, outcome: r.cancel_outcome, amount: r.refund_amount,
                method: payments.find((p) => p.origin === "cancel" && !p.removed_at)?.method ?? "",
                expires: creditExpiry(r.cancelled_at.slice(0, 10)), request: r.prev_status === "request",
              }), r.prev_status === "request" ? "הודעת דחייה" : "אישור ביטול")} className={cn(btnGhost, "w-full")}>
                <MessageCircle className="h-4 w-4" strokeWidth={1.4} /> {r.prev_status === "request" ? "הודעה ללקוחה: הפריט לא זמין" : r.cancelled_by === "keren" ? "הודעת התנצלות + הצעת פריט אחר" : "אישור ביטול ללקוחה"}
              </button>
            )}
            <button type="button" disabled={pending} onClick={() => void ask("לשחזר את ההשכרה? החזר או זיכוי שנרשמו בביטול יבוטלו.").then((ok) => ok && act(() => restoreRentalAction(r.id)))} className="flex min-h-11 w-full items-center justify-center gap-1.5 text-[0.92rem] text-mocha"><Undo2 strokeWidth={1.5} className="h-4 w-4" /> שחזור ההשכרה</button>
          </>
        )}
      </Card>

      {/* ── Contract ── */}
      {r.status !== "cancelled" && r.status !== "request" && <ContractCard r={r} tr={tr} />}

      {/* ── Payments ── */}
      <PaymentsCard r={r} tr={tr} balance={balance} payments={payments} charges={charges} paymentLink={paymentLink} paymentNote={paymentNote} advanceSetting={advanceSetting} openWA={openWA} />

      {/* ── Extra charges ── */}
      {(r.status === "picked_up" || r.status === "returned" || charges.length > 0) && <ChargesCard r={r} charges={charges} />}

      {/* ── Security hold ── */}
      {!!r.deposit_held && <HoldCard r={r} hold={hold} chargesSum={r.charges} />}

      {error && <Alert>{error}</Alert>}

      {sheet === "handover" && <HandoverSheet r={r} hold={hold} balance={balance} photoCounts={photoCounts.pickup} onClose={() => setSheet(null)} />}
      {sheet === "return" && <ReturnSheet r={r} daysLate={daysLate} photoCounts={photoCounts.return} onClose={() => setSheet(null)} onWarning={setWarning} />}
      {(sheet === "cancel" || sheet === "noshow") && live && <CancelSheet r={r} noShow={sheet === "noshow"} onClose={() => setSheet(null)} />}
    </div>
  );
}

const VIAS = [{ id: "whatsapp", he: "וואטסאפ" }, { id: "sms", he: "SMS" }, { id: "email", he: "אימייל" }];

/** sms: needs "&body=" on iPhone and "?body=" elsewhere. */
function smsTo(phone: string, body: string) {
  const d = phone.replace(/[^\d+]/g, "");
  if (!d) return null;
  const ios = /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent);
  return `sms:${d}${ios ? "&" : "?"}body=${encodeURIComponent(body)}`;
}
function mailTo(email: string, subject: string, body: string) {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function ContractCard({ r, tr }: { r: RentalFull; tr: T.TextRental }) {
  const { act, pending, error, setError } = useAct();
  const s = contractStateHe[r.contract.state];
  const url = (token: string) => `${window.location.origin}/c/${token}`;
  const phone = r.customer?.phone ?? "";
  const [via, setVia] = useState(r.customer?.contract_via || (phone ? "whatsapp" : "email"));
  const [email, setEmail] = useState(r.customer?.email ?? "");
  const send = (resend: boolean) => {
    if (via !== "email" && !phone) { setError("ללקוחה אין מספר טלפון — בחרי אימייל"); return; }
    if (via === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("הקלידי כתובת אימייל תקינה"); return; }
    // WhatsApp opens in a new tab right away (phones block pop-ups opened after an await); SMS and e-mail open their app.
    const w = via === "whatsapp" ? window.open("about:blank", "_blank") : null;
    act(() => createContractAction(r.id, via, email.trim(), resend), (res) => {
      const body = T.contractText(tr, url(String(res.data)));
      if (via === "whatsapp") {
        const link = waTo(phone, body);
        if (w && link) w.location.href = link; else w?.close();
      } else {
        const link = via === "sms" ? smsTo(phone, body) : mailTo(email.trim(), `חוזה השכרה – ${brand.name}`, body);
        if (link) window.location.href = link;
      }
    });
  };
  const canSend = r.contract.state !== "signed" && r.contract.state !== "paper";
  return (
    <Card className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.9rem] text-mocha">חוזה השכרה</p>
        <Chip tone={s.tone}>{s.he}{r.contract.state === "signed" && r.contract.signed_at ? ` ${new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric" }).format(new Date(r.contract.signed_at))}` : ""}</Chip>
      </div>
      {r.contract.state === "signed" && <p className="text-[0.85rem] text-taupe">נחתם ע״י {r.contract.signed_name}</p>}
      {r.contract.state === "stale_signed" && <p className="text-[0.85rem] text-[#7a3a24]">משהו בהשכרה השתנה אחרי החתימה (תאריכים, פריטים, מחיר או מצב במסירה). הפיקי חוזה מעודכן ושלחי לחתימה.</p>}
      {canSend && (
        <div className="space-y-2">
          <p className="text-[0.85rem] text-taupe">איך היא רוצה לקבל את החוזה?</p>
          <Choice label="איך היא רוצה לקבל את החוזה?" value={via} options={VIAS} onChange={(v) => { setVia(v); setError(""); }} />
          {via === "email" && (
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" dir="ltr" placeholder="name@example.com" aria-label="אימייל של הלקוחה" className={inputCls} />
          )}
          {via !== "email" && !phone && <p className="text-[0.85rem] text-[#7a3a24]">ללקוחה אין מספר טלפון. אפשר לשלוח באימייל.</p>}
        </div>
      )}
      {r.contract.state === "pending" ? (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={pending} onClick={() => send(true)} className={btnGhost}><MessageCircle className="h-4 w-4" strokeWidth={1.4} /> שליחה שוב</button>
          <a href={`/c/${r.contract.token}`} target="_blank" rel="noopener" className={btnGhost}>פתיחה כאן</a>
        </div>
      ) : canSend ? (
        <button type="button" disabled={pending} onClick={() => send(false)} className={cn(btnPrimary, "w-full")}><FileSignature className="h-4 w-4" strokeWidth={1.4} /> {pending ? "מפיקה…" : "הפקת חוזה ושליחה לחתימה"}</button>
      ) : null}
      <Link href={`/admin/rentals/${r.id}/contract`} className={cn(btnGhost, "w-full")}><Printer className="h-4 w-4" strokeWidth={1.4} /> הדפסה / PDF</Link>
      {r.lines.some((l) => !l.item?.value) && <p className="text-[0.82rem] text-[#6b4a12]">לחלק מהפריטים אין „שווי הפריט” — בלי שווי, סעיף האובדן בחוזה לא נוקב בסכום. אפשר להשלים בעמוד הפריט ולהפיק חוזה מעודכן.</p>}
      {error && <Alert>{error}</Alert>}
    </Card>
  );
}

function PaymentsCard({ r, tr, balance, payments, charges, paymentLink, paymentNote, advanceSetting, openWA }: {
  r: RentalFull; tr: T.TextRental; balance: number; payments: RentalPayment[]; charges: RentalCharge[];
  paymentLink: string; paymentNote: string; advanceSetting: string; openWA: (t: string, log?: string, mark?: boolean) => void;
}) {
  const { act, pending, error } = useAct();
  const advance = r.paid === 0 && r.status !== "cancelled" ? advanceFor(advanceSetting, balance) : 0;
  const [kind, setKind] = useState(r.status === "cancelled" ? "refund" : advance ? "advance" : "payment");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");
  const [open, setOpen] = useState(false);
  const money = payments.filter((p) => !p.removed_at && p.kind !== "deposit_hold" && p.kind !== "deposit_release");
  const suggested = kind === "refund" ? Math.max(0, -balance) : kind === "advance" ? advance || balance : Math.max(0, balance);
  const requestAmount = advance || balance;

  return (
    <Card className="space-y-3">
      <div className="flex items-baseline justify-between">
        <p className="text-[0.9rem] text-mocha">תשלום</p>
        <p className="text-[0.92rem] tabular-nums">שולם {formatPrice(r.paid)}</p>
      </div>
      <dl className="space-y-1 text-[0.92rem]">
        <div className="flex justify-between"><dt>השכרה</dt><dd className="tabular-nums">{formatPrice(r.total)}</dd></div>
        {r.charges > 0 && <div className="flex justify-between"><dt>חיובים נוספים</dt><dd className="tabular-nums">{formatPrice(r.charges)}</dd></div>}
        {r.credit_used > 0 && <div className="flex justify-between text-[#3d5230]"><dt>מזיכוי</dt><dd className="tabular-nums">−{formatPrice(r.credit_used)}</dd></div>}
        {r.paid !== 0 && <div className="flex justify-between"><dt>{r.paid < 0 ? "הוחזר" : "שולם"}</dt><dd className="tabular-nums">{r.paid > 0 ? "−" : "+"}{formatPrice(Math.abs(r.paid))}</dd></div>}
        {r.status === "cancelled" && balance >= 0 ? (
          <div className="flex justify-between border-t border-espresso/10 pt-1.5 text-[1rem]"><dt>בוטלה — אין יתרה לתשלום</dt><dd /></div>
        ) : (
          <div className={cn("flex justify-between border-t border-espresso/10 pt-1.5 text-[1rem]", balance < 0 && "text-[#7a3a24]")}>
            <dt>{balance < 0 ? "החזר ללקוחה" : "נשאר לתשלום"}</dt><dd className="tabular-nums">{formatPrice(Math.abs(balance))}</dd>
          </div>
        )}
      </dl>
      {r.status !== "cancelled" && balance > 0 && (
        <>
          <button type="button" onClick={() => openWA(
            r.status === "returned" && charges.length
              ? T.chargesPayText(tr, charges.map((c) => ({ he: chargeKindHe[c.kind] ?? "חיוב", amount: c.amount, note: c.note })), balance, paymentLink, paymentNote)
              : T.payText(tr, { amount: requestAmount, advance: !!advance, paidSoFar: r.paid, link: paymentLink, note: paymentNote }),
            advance ? `בקשת מקדמה ${formatPrice(advance)}` : `בקשת תשלום ${formatPrice(balance)}`, true,
          )} className={cn(btnPrimary, "w-full")}>
            <MessageCircle className="h-4 w-4" strokeWidth={1.4} /> {advance ? `בקשת מקדמה · ${formatPrice(advance)}` : r.paid > 0 ? `בקשת יתרה · ${formatPrice(balance)}` : `שליחת בקשת תשלום · ${formatPrice(balance)}`}
          </button>
          {paymentLink && <PayQRButton link={paymentLink} amount={requestAmount} className="w-full" />}
          {!paymentLink && !paymentNote && <p className="text-[0.85rem] text-taupe">ההודעה מבקשת תשלום בביט או בפייבוקס למספר {brand.whatsapp}. אפשר לשנות בהגדרות ← בקשות תשלום.</p>}
        </>
      )}
      {balance <= 0 && r.status !== "cancelled" && r.total > 0 && <p className={okCls}>שולם במלואו ✓</p>}

      {!open ? (
        <button type="button" onClick={() => { setOpen(true); setAmount(""); }} className={cn(btnGhost, "w-full")}>{r.status === "cancelled" ? "רישום החזר כספי" : "רישום תשלום"}</button>
      ) : (
        <div className="space-y-2 rounded-xl bg-cream p-3">
          <Choice label="סוג" value={kind} options={KINDS} onChange={setKind} />
          <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" dir="ltr" placeholder={String(suggested || "")} aria-label="סכום" className={inputCls} />
          <Choice label="אמצעי תשלום" value={method} options={METHODS} onChange={setMethod} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={pending || !method || !(Number(amount || suggested) > 0)} onClick={() => act(() => addPaymentAction(r.id, { amount: Number(amount || suggested), kind, method }), () => { setOpen(false); setMethod(""); })} className={btnPrimary}>
              שמירה{Number(amount || suggested) > 0 && ` · ${formatPrice(Number(amount || suggested))}`}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={btnGhost}>ביטול</button>
          </div>
        </div>
      )}

      {payments.length > 0 && (
        <ul className="divide-y divide-espresso/8 text-[0.88rem]">
          {payments.map((p) => (
            <li key={p.id} className={cn("flex items-center gap-2 py-2", p.removed_at && "text-taupe line-through")}>
              <span className="flex-1">{dt(p.created_at)} · {paymentKindHe[p.kind] ?? p.kind}{p.method && ` · ${paymentMethodHe[p.method] ?? p.method}`}{p.note && <span className="text-taupe"> · {p.note}</span>}</span>
              <span className="tabular-nums">{p.amount < 0 ? "−" : ""}{formatPrice(Math.abs(p.amount))}</span>
              {!p.removed_at && p.kind !== "deposit_hold" && p.kind !== "deposit_release" && (
                <button type="button" aria-label="ביטול הרישום" disabled={pending} onClick={() => void ask("לבטל את הרישום הזה? (נשאר בהיסטוריה)").then((ok) => ok && act(() => removePaymentAction(r.id, p.id)))} className="grid h-11 w-11 place-items-center text-mocha"><Undo2 className="h-4 w-4" strokeWidth={1.5} /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {money.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => openWA(T.receiptText({ ...tr, number: r.number }, money, balance), "אישור תשלום")} className={btnGhost}><MessageCircle className="h-4 w-4" strokeWidth={1.4} /> שליחת קבלה</button>
          <Link href={`/admin/rentals/${r.id}/receipt`} className={btnGhost}><Printer className="h-4 w-4" strokeWidth={1.4} /> אישור תשלום</Link>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
    </Card>
  );
}

function ChargesCard({ r, charges }: { r: RentalFull; charges: RentalCharge[] }) {
  const { act, pending, error } = useAct();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("other");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  return (
    <Card className="space-y-2">
      <div className="flex items-baseline justify-between">
        <p className="text-[0.9rem] text-mocha">חיובים נוספים</p>
        {r.charges > 0 && <p className="text-[0.92rem] tabular-nums">{formatPrice(r.charges)}</p>}
      </div>
      {charges.length === 0 && <p className="text-[0.88rem] text-taupe">אין חיובים.</p>}
      <ul className="divide-y divide-espresso/8 text-[0.9rem]">
        {charges.map((c) => (
          <li key={c.id} className="flex items-center gap-2 py-2">
            <span className="flex-1">{chargeKindHe[c.kind] ?? c.kind}{c.note && <span className="text-taupe"> · {c.note}</span>}</span>
            <span className="tabular-nums">{formatPrice(c.amount)}</span>
            <button type="button" aria-label="הסרת החיוב" disabled={pending} onClick={() => void ask("להסיר את החיוב?").then((ok) => ok && act(() => removeChargeAction(r.id, c.id)))} className="grid h-11 w-11 place-items-center text-mocha"><X className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center px-2 text-[0.9rem] underline underline-offset-4">+ חיוב נוסף</button>
      ) : (
        <div className="space-y-2 rounded-xl bg-cream p-3">
          <Choice label="סוג החיוב" value={kind} onChange={setKind} options={["zipper", "stain", "damage", "missing", "cleaning", "late", "other"].map((k) => ({ id: k, he: chargeKindHe[k] }))} />
          <div className="flex gap-2">
            <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" dir="ltr" placeholder="סכום" aria-label="סכום" className={cn(inputCls, "w-28")} />
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="פירוט" aria-label="פירוט" className={cn(inputCls, "flex-1")} />
          </div>
          <button type="button" disabled={pending || !Number(amount)} onClick={() => act(() => addChargeAction(r.id, { kind, amount: Number(amount), note }), () => { setOpen(false); setAmount(""); setNote(""); })} className={cn(btnPrimary, "w-full")}>הוספת חיוב</button>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
    </Card>
  );
}

/** Security hold: records what Keren did at her terminal or in bit — no money moves from here. */
function HoldCard({ r, hold, chargesSum }: { r: RentalFull; hold: number; chargesSum: number }) {
  const { act, pending, error } = useAct();
  const capture = Math.min(hold, chargesSum);
  const how = r.hold_method ? ` ב${paymentMethodHe[r.hold_method] ?? r.hold_method}` : "";
  return (
    <Card className="space-y-2">
      <div className="flex items-baseline justify-between">
        <p className="text-[0.9rem] text-mocha">מסגרת ביטחון</p>
        <p className="text-[0.92rem] tabular-nums">{formatPrice(hold)}{how}</p>
      </div>
      {r.hold_released_at ? (
        <>
          <p className={okCls}>{r.hold_captured ? `נגבו ${formatPrice(r.hold_captured)} מהמסגרת, היתרה שוחררה` : "המסגרת שוחררה במלואה"} ✓</p>
          <button type="button" disabled={pending} onClick={() => void ask("לבטל את סגירת המסגרת?").then((ok) => ok && act(() => undoSettleAction(r.id)))} className="flex min-h-11 w-full items-center justify-center gap-1.5 text-[0.88rem] text-mocha"><Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} /> ביטול סגירת המסגרת</button>
        </>
      ) : r.status === "returned" ? (
        <>
          <p className="text-[0.9rem]">מסגרת {formatPrice(hold)} · חיובים {formatPrice(chargesSum)} → {capture ? `לגבות ${formatPrice(capture)} ולשחרר ${formatPrice(hold - capture)}` : `לשחרר ${formatPrice(hold)}`}</p>
          {capture > 0 && (
            <button type="button" disabled={pending} onClick={() => void ask(`לרשום שנגבו ${formatPrice(capture)} מהמסגרת והיתרה שוחררה?`).then((ok) => ok && act(() => settleHoldAction(r.id, capture)))} className={cn(btnPrimary, "w-full")}>
              גבייה מהמסגרת {formatPrice(capture)} ושחרור היתרה
            </button>
          )}
          <button type="button" disabled={pending} onClick={() => void ask(capture ? "לשחרר את כל המסגרת? (החיובים יישארו לתשלום בנפרד)" : "לרשום שהמסגרת שוחררה?").then((ok) => ok && act(() => settleHoldAction(r.id, 0)))} className={cn(capture ? btnGhost : btnPrimary, "w-full")}>
            {capture ? "שחרור מלא (החיובים בתשלום נפרד)" : "שחרור מלא"}
          </button>
          <p className="text-[0.78rem] text-taupe">הכפתורים רק רושמים מה עשית במסוף / בביט.</p>
        </>
      ) : (
        <p className="text-[0.88rem] text-taupe">המסגרת פתוחה עד שהפריטים חוזרים.</p>
      )}
      {error && <Alert>{error}</Alert>}
    </Card>
  );
}
