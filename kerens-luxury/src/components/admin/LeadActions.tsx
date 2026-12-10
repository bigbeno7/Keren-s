"use client";

import { ask } from "./ConfirmSheet";
import { Alert } from "./Alert";
import { useState } from "react";
import Link from "next/link";
import { CalendarPlus, CalendarCheck, CalendarX, Copy, Link2, MessageCircle, Phone, BellRing, Send } from "lucide-react";
import type { LeadFull } from "@/server/repo";
import {
  setLeadStatusAction, setFittingAction, cancelFittingAction, markLeadMessageAction, fittingOutcomeAction, setFollowUpAction, mergeLeadAction,
} from "@/app/admin/actions";
import {
  fittingCalendarLink, linkMessage, replyMessage, greetingMessage, splitFitting, reminderMessage, noShowMessage, followUpMessage, thinkingMessage, formatFitting, lostReasons,
} from "@/lib/fitting";
import { addDays, formatDate } from "@/lib/rental";
import { waTo } from "./wa";
import { useAct } from "./useAct";
import { Card, btnGhost, btnPrimary, inputCls, alertCls, noteCls, okCls, Choice } from "./ui";
import { cn } from "@/lib/format";

/** Days since an ISO timestamp, in words. */
export function agoHe(iso: string, nowMs = Date.now()) {
  const d = Math.floor((nowMs - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? "היום" : d === 1 ? "אתמול" : `לפני ${d} ימים`;
}

/**
 * Everything Keren does with an inquiry, in the order of its life: tell her what changed → the
 * personal link → book a fitting → remind her → how the fitting went → follow up / close.
 * `now` = Israel local "YYYY-MM-DDTHH:MM"; `others` = her other open inquiries (duplicates).
 */
export function LeadActions({ l, link, now, others = [] }: { l: LeadFull; link: string; now: string; others?: { id: string; created_at: string }[] }) {
  const { act, pending, error, setError } = useAct();
  const c = l.customer;
  const first = (l.contact_name || c?.name || "").split(" ")[0];
  const phone = c?.phone ?? "";
  const open = l.status === "new" || l.status === "fitting";
  const today = now.slice(0, 10);
  const booked = l.status === "fitting" && !!l.fitting_at;
  const past = booked && l.fitting_at < now;
  const tomorrow = booked && l.fitting_at.slice(0, 10) === addDays(today, 1);
  const soon = booked && !past && l.fitting_at.slice(0, 10) <= addDays(today, 1);
  const [copied, setCopied] = useState(false);
  const [fDate, setFDate] = useState(past ? "" : splitFitting(l.fitting_at).date);
  const [fTime, setFTime] = useState(past ? "" : splitFitting(l.fitting_at).time);
  const [confirmMsg, setConfirmMsg] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<"thinking" | "not_relevant" | null>(null);
  const [followUp, setFollowUp] = useState(l.follow_up_at || addDays(today, 3));
  const [reason, setReason] = useState<string>("");
  const [closing, setClosing] = useState(false);

  /** Opens WhatsApp (the link itself, so iOS allows it) and records that the message went out. */
  const wa = (text: string, what: "reminder" | "link" | "update" | "followup" | null) => ({
    href: waTo(phone, text) ?? "#",
    target: "_blank",
    rel: "noopener noreferrer",
    onClick: () => { if (what) act(() => markLeadMessageAction(l.id, what)); },
  });

  function book(force = false) {
    setConfirmMsg(null);
    setError(null);
    act(async () => {
      const r = await setFittingAction(l.id, fDate, fTime, force);
      if (!r.ok && r.confirm) { setConfirmMsg(r.error); return { ok: true }; }
      return r;
    });
  }
  const toRental = `/admin/rentals/new?lead=${l.id}`;
  /** Nothing sent to her yet: the WhatsApp button opens with the first reply (thanks + when can you come). */
  const firstContact = l.status === "new" && !l.link_sent_at && !l.fitting_at && !l.notified_at;
  const updatePending = !!l.keren_event_msg && !!l.keren_event_at && l.keren_event_at > l.notified_at;
  const due = l.status === "new" && (l.follow_up_at ? l.follow_up_at <= today : !!l.link_sent_at && Date.now() - Date.parse(l.link_sent_at) > 2 * 86_400_000 && !(l.customer_action_at > l.link_sent_at && l.customer_action !== "פתחה את הקישור"));

  return (
    <div className="mb-6 space-y-2">
      {phone && (
        <div className="grid grid-cols-2 gap-2">
          <a href={`tel:${phone}`} className={btnGhost}><Phone strokeWidth={1.4} className="h-4 w-4" /> חיוג</a>
          <a {...wa(firstContact ? replyMessage(first, l.event_date) : greetingMessage(first), null)} className={btnGhost}><MessageCircle strokeWidth={1.4} className="h-4 w-4" /> וואטסאפ</a>
        </div>
      )}

      {/* Keren changed something: tell her (stays until the message is opened). */}
      {open && updatePending && phone && (
        <div className={cn(noteCls, "space-y-2")}>
          <p>{l.keren_event}. היא עוד לא יודעת.</p>
          <a {...wa(l.keren_event_msg, "update")} className={cn(btnPrimary, "w-full")}><Send strokeWidth={1.4} className="h-4 w-4" /> עדכון ללקוחה בוואטסאפ</a>
        </div>
      )}

      {/* The fitting happened (or should have): what was decided? */}
      {past && (
        <Card className="space-y-3">
          <p className="text-[1.05rem]">איך הייתה המדידה?</p>
          <p className="text-[0.85rem] text-taupe">{formatFitting(l.fitting_at)}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={pending} onClick={() => act(() => fittingOutcomeAction(l.id, "rented"))} className={cn(btnPrimary, "h-14")}>שכרה · פתיחת השכרה</button>
            <button type="button" disabled={pending} aria-pressed={outcome === "thinking"} onClick={() => setOutcome(outcome === "thinking" ? null : "thinking")} className={cn(btnGhost, "h-14", outcome === "thinking" && "border-espresso")}>חושבת</button>
            <button type="button" disabled={pending} aria-pressed={outcome === "not_relevant"} onClick={() => setOutcome(outcome === "not_relevant" ? null : "not_relevant")} className={cn(btnGhost, "h-14", outcome === "not_relevant" && "border-espresso")}>לא רלוונטי</button>
            <button type="button" disabled={pending} onClick={() => { void ask("לסמן שהיא לא הגיעה? המדידה תימחק, והפנייה נשארת פתוחה.").then((ok) => { if (ok) act(() => fittingOutcomeAction(l.id, "no_show")); }); }} className={cn(btnGhost, "h-14")}>לא הגיעה</button>
          </div>
          {outcome === "thinking" && (
            <div className="space-y-2 rounded-xl bg-cream p-3">
              <label className="block text-[0.9rem]">לחזור אליה ב-
                <input type="date" value={followUp} min={today} onChange={(e) => setFollowUp(e.target.value)} className={cn(inputCls, "mt-1")} />
              </label>
              <button type="button" disabled={pending} onClick={() => act(() => fittingOutcomeAction(l.id, "thinking", { followUp }))} className={cn(btnPrimary, "w-full")}>שמירה</button>
            </div>
          )}
          {outcome === "not_relevant" && (
            <ReasonPicker value={reason} onChange={setReason} pending={pending} onSave={() => act(() => fittingOutcomeAction(l.id, "not_relevant", { reason }))} />
          )}
        </Card>
      )}

      {/* After a no-show / "thinking": the ready message. */}
      {l.status === "new" && l.outcome === "no_show" && phone && (
        <a {...wa(noShowMessage(first, link), "followup")} className={cn(btnGhost, "w-full")}><MessageCircle strokeWidth={1.4} className="h-4 w-4" /> הודעה: פספסנו אותך, לקבוע מועד אחר?</a>
      )}

      {/* Tomorrow's (or today's) fitting: the reminder. */}
      {soon && phone && (
        l.reminded_at
          ? <p className={okCls}>תזכורת נשלחה {agoHe(l.reminded_at)} ✓ <a {...wa(reminderMessage(first, l.fitting_at, link), "reminder")} className="ms-2 underline underline-offset-4">שוב</a></p>
          : <a {...wa(reminderMessage(first, l.fitting_at, link), "reminder")} className={cn(btnPrimary, "w-full")}><BellRing strokeWidth={1.4} className="h-4 w-4" /> תזכורת {tomorrow ? "למחר" : "להיום"} בוואטסאפ</a>
      )}

      {/* Follow-up due. */}
      {due && phone && (
        <div className={cn(noteCls, "space-y-2")}>
          <p>{l.follow_up_at ? `הגיע הזמן לחזור אליה (${formatDate(l.follow_up_at)})` : `הקישור נשלח ${agoHe(l.link_sent_at)} ולא שמענו ממנה`}</p>
          <a {...wa(l.outcome === "came" ? thinkingMessage(first, link) : followUpMessage(first, link), "followup")} className={cn(btnPrimary, "w-full")}><MessageCircle strokeWidth={1.4} className="h-4 w-4" /> הודעת המשך בוואטסאפ</a>
        </div>
      )}

      {open && (
        <Card className="space-y-2">
          <p className="text-[0.95rem]">הקישור האישי שלה</p>
          <p className="text-[0.85rem] text-taupe">
            {l.link_sent_at ? `נשלח ${agoHe(l.link_sent_at)} · ${l.opened_at ? `נפתח ${agoHe(l.opened_at)}` : "עוד לא נפתח"}.` : "היא קובעת בו מדידה במועד פנוי, או בוחרת פריט ומשריינת. כל מה שהיא עושה מגיע לכאן."}
          </p>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            {phone ? <a {...wa(linkMessage(first, link), "link")} className={l.link_sent_at ? btnGhost : btnPrimary}><Link2 strokeWidth={1.4} className="h-4 w-4" /> {l.link_sent_at ? "שליחה שוב" : "שליחת הקישור בוואטסאפ"}</a> : <span className="text-[0.85rem] text-taupe">חסר טלפון ללקוחה</span>}
            <button type="button" onClick={() => navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); })} className={btnGhost} aria-label="העתקת הקישור">
              <Copy strokeWidth={1.4} className="h-4 w-4" />{copied ? "הועתק" : ""}
            </button>
          </div>
        </Card>
      )}

      {open && l.rental_id && (
        <Link href={`/admin/rentals/${l.rental_id}`} className={cn(btnGhost, "w-full")}>יש לה בקשת השכרה · להשכרה ←</Link>
      )}

      {open && (
        <Card className="space-y-3">
          <p className="text-[0.95rem]">{booked && !past ? "שינוי מועד המדידה" : "קביעת מדידה"}</p>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <input type="date" aria-label="תאריך המדידה" value={fDate} onChange={(e) => { setFDate(e.target.value); setConfirmMsg(null); }} className={inputCls} />
            <input type="time" aria-label="שעת המדידה" step={900} value={fTime} onChange={(e) => { setFTime(e.target.value); setConfirmMsg(null); }} className={cn(inputCls, "w-32")} />
          </div>
          {confirmMsg ? (
            <div className={cn(alertCls, "space-y-2")}>
              <p>{confirmMsg}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={pending} onClick={() => book(true)} className={btnPrimary}>לקבוע בכל זאת</button>
                <button type="button" onClick={() => setConfirmMsg(null)} className={btnGhost}>לבחור שעה אחרת</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => book()} disabled={pending || !fDate || !fTime} className={cn(btnPrimary, "w-full")}>{pending ? "שומרת…" : booked && !past ? "עדכון המועד" : "קביעת המדידה"}</button>
          )}
          <p className="text-[0.82rem] text-taupe">אחרי הקביעה מופיע כפתור עם הודעה מוכנה ללקוחה.</p>
          {booked && !past && (
            <button type="button" onClick={() => { void ask("לבטל את המדידה? הפנייה נשארת פתוחה, ואפשר לקבוע מועד חדש.").then((ok) => { if (ok) act(() => cancelFittingAction(l.id)); }); }} disabled={pending} className="flex h-11 w-full items-center justify-center gap-2 text-[0.9rem] text-[#7a3a24]">
              <CalendarX strokeWidth={1.4} className="h-4 w-4" /> היא לא מגיעה · ביטול המדידה
            </button>
          )}
        </Card>
      )}
      {booked && !past && (
        <a href={fittingCalendarLink(l.fitting_at, c?.name ?? "", [c?.phone, l.wanted].filter(Boolean).join("\n"))} target="_blank" rel="noopener noreferrer" className={cn(btnGhost, "w-full")}>
          <CalendarPlus strokeWidth={1.4} className="h-4 w-4" /> הוספה ליומן Google
        </a>
      )}

      {l.status === "new" && (
        <Card className="flex items-center gap-2 py-3">
          <label className="flex-1 text-[0.9rem] text-mocha">לחזור אליה ב-
            <input type="date" min={today} value={l.follow_up_at} onChange={(e) => act(() => setFollowUpAction(l.id, e.target.value))} className={cn(inputCls, "mt-1")} />
          </label>
          {l.follow_up_at && <button type="button" onClick={() => act(() => setFollowUpAction(l.id, ""))} className="mt-6 h-11 px-2 text-[0.85rem] text-taupe underline underline-offset-4">ניקוי</button>}
        </Card>
      )}

      {open && !past && (
        <>
          <Link href={toRental} className={cn(btnPrimary, "w-full")}><CalendarCheck strokeWidth={1.4} className="h-4 w-4" /> בחרה פריט · פתיחת השכרה</Link>
          {closing ? (
            <Card><ReasonPicker value={reason} onChange={setReason} pending={pending} onSave={() => act(() => setLeadStatusAction(l.id, "lost", reason))} onCancel={() => setClosing(false)} /></Card>
          ) : (
            <button type="button" disabled={pending} onClick={() => setClosing(true)} className="h-11 w-full text-[0.9rem] text-taupe underline underline-offset-4">לא רלוונטי (סגירת הפנייה)</button>
          )}
        </>
      )}
      {open && others.length > 0 && (
        <div className={cn(noteCls, "space-y-2")}>
          <p>יש לה עוד {others.length === 1 ? "פנייה פתוחה" : `${others.length} פניות פתוחות`}. כדאי לאחד, כדי שיהיה לה קישור אחד ומדידה אחת.</p>
          {others.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center gap-3">
              <Link href={`/admin/leads/${o.id}`} className="underline underline-offset-4">פנייה מ-{formatDate(o.created_at.slice(0, 10))}</Link>
              <button type="button" disabled={pending} onClick={() => { void ask("להעביר את הפרטים מכאן לפנייה השנייה ולסגור את זו ככפילות?").then((ok) => { if (ok) act(() => mergeLeadAction(l.id, o.id), (r) => { if (r.data) location.assign(`/admin/leads/${r.data}`); }); }); }} className="h-11 rounded-full border border-current px-3 text-[0.85rem]">מיזוג לתוכה</button>
            </div>
          ))}
        </div>
      )}
      {l.status === "won" && l.rental_id && <Link href={`/admin/rentals/${l.rental_id}`} className={cn(btnGhost, "w-full")}>להשכרה שנפתחה ←</Link>}
      {l.status === "lost" && <button type="button" disabled={pending} onClick={() => act(() => setLeadStatusAction(l.id, "open"))} className={cn(btnGhost, "w-full")}>פתיחה מחדש</button>}
      {error && <Alert>{error}</Alert>}
    </div>
  );
}

function ReasonPicker({ value, onChange, onSave, onCancel, pending }: { value: string; onChange: (v: string) => void; onSave: () => void; onCancel?: () => void; pending: boolean }) {
  return (
    <div className="space-y-3">
      <p className="text-[0.9rem] text-mocha">למה? (עוזר לדעת מה לשפר)</p>
      <Choice value={value} onChange={onChange} options={lostReasons.map((r) => ({ id: r, he: r }))} label="סיבה" />
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <button type="button" disabled={pending || !value} onClick={onSave} className={btnPrimary}>סגירת הפנייה</button>
        {onCancel && <button type="button" onClick={onCancel} className={btnGhost}>חזרה</button>}
      </div>
    </div>
  );
}
