"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarPlus, CalendarCheck, CalendarX, Copy, Link2, MessageCircle, Phone } from "lucide-react";
import type { LeadFull } from "@/server/repo";
import { setLeadStatusAction, setFittingAction, cancelFittingAction } from "@/app/admin/actions";
import { fittingCalendarLink, fittingMessage, linkMessage, cancelMessage, splitFitting } from "@/lib/fitting";
import { waTo } from "./wa";
import { Card, btnGhost, btnPrimary, inputCls } from "./ui";
import { cn } from "@/lib/format";

export function LeadActions({ l, link }: { l: LeadFull; link: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const c = l.customer;
  const first = c?.name.split(" ")[0] ?? "";
  const open = l.status === "new" || l.status === "fitting";
  const wa = c?.phone ? waTo(c.phone, l.status === "fitting" ? fittingMessage(first, l.fitting_at) : `היי ${first}, כאן קרן מ-KEREN’S 🤍`) : null;
  const waLink = c?.phone ? waTo(c.phone, linkMessage(first, link)) : null;
  const [copied, setCopied] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  function cancelFitting() {
    if (!confirm("לבטל את המדידה? הפנייה נשארת פתוחה, ואפשר לקבוע מועד חדש.")) return;
    setError(null);
    start(async () => {
      const r = await cancelFittingAction(l.id);
      if (!r.ok) setError(r.error);
      else { setCancelled(true); router.refresh(); }
    });
  }
  const [fDate, setFDate] = useState(splitFitting(l.fitting_at).date);
  const [fTime, setFTime] = useState(splitFitting(l.fitting_at).time);

  function book() {
    setError(null);
    start(async () => {
      const r = await setFittingAction(l.id, fDate, fTime);
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }
  const toRental = `/admin/rentals/new?lead=${l.id}`;

  function setStatus(s: "lost" | "open") {
    setError(null);
    start(async () => {
      const r = await setLeadStatusAction(l.id, s);
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  return (
    <div className="mb-6 space-y-2">
      {c?.phone && (
        <div className="grid grid-cols-2 gap-2">
          <a href={`tel:${c.phone}`} className={btnGhost}><Phone strokeWidth={1.4} className="h-4 w-4" /> חיוג</a>
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={btnGhost}><MessageCircle strokeWidth={1.4} className="h-4 w-4" /> {l.status === "fitting" ? "אישור מדידה" : "וואטסאפ"}</a>}
        </div>
      )}
      {open && (
        <Card className="space-y-2">
          <p className="text-[0.95rem]">הקישור האישי שלה</p>
          <p className="text-[0.85rem] text-taupe">היא קובעת בו מדידה במועד פנוי, או בוחרת פריט ומשריינת. כל מה שהיא עושה מגיע לכאן.</p>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            {waLink ? <a href={waLink} target="_blank" rel="noopener noreferrer" className={btnPrimary}><Link2 strokeWidth={1.4} className="h-4 w-4" /> שליחת הקישור בוואטסאפ</a> : <span className="text-[0.85rem] text-taupe">חסר טלפון ללקוחה</span>}
            <button type="button" onClick={() => navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); })} className={btnGhost} aria-label="העתקת הקישור">
              <Copy strokeWidth={1.4} className="h-4 w-4" />{copied ? "הועתק" : ""}
            </button>
          </div>
        </Card>
      )}
      {cancelled && c?.phone && (
        <a href={waTo(c.phone, cancelMessage(first)) ?? "#"} target="_blank" rel="noopener noreferrer" className={cn(btnGhost, "w-full")}>
          <MessageCircle strokeWidth={1.4} className="h-4 w-4" /> הודעה לה שהמדידה בוטלה
        </a>
      )}
      {open && (
        <Card className="space-y-3">
          <p className="text-[0.95rem]">{l.status === "fitting" ? "שינוי מועד המדידה" : "קביעת מדידה"}</p>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <input type="date" aria-label="תאריך המדידה" value={fDate} onChange={(e) => setFDate(e.target.value)} className={inputCls} />
            <input type="time" aria-label="שעת המדידה" step={900} value={fTime} onChange={(e) => setFTime(e.target.value)} className={cn(inputCls, "w-32")} />
          </div>
          <button type="button" onClick={book} disabled={pending || !fDate || !fTime} className={cn(btnPrimary, "w-full")}>{pending ? "שומרת…" : l.status === "fitting" ? "עדכון המועד" : "קביעת המדידה"}</button>
          <p className="text-[0.82rem] text-taupe">אחרי הקביעה מופיע כפתור &quot;אישור מדידה&quot; עם הודעה מוכנה ללקוחה.</p>
          {l.status === "fitting" && (
            <button type="button" onClick={cancelFitting} disabled={pending} className="flex w-full items-center justify-center gap-2 py-2 text-[0.9rem] text-[#7a3a24]">
              <CalendarX strokeWidth={1.4} className="h-4 w-4" /> היא לא מגיעה · ביטול המדידה
            </button>
          )}
        </Card>
      )}
      {l.status === "fitting" && (
        <a href={fittingCalendarLink(l.fitting_at, c?.name ?? "", [c?.phone, l.wanted].filter(Boolean).join("\n"))} target="_blank" rel="noopener noreferrer" className={cn(btnGhost, "w-full")}>
          <CalendarPlus strokeWidth={1.4} className="h-4 w-4" /> הוספה ליומן Google
        </a>
      )}
      {open && (
        <>
          <Link href={toRental} className={cn(btnPrimary, "w-full")}><CalendarCheck strokeWidth={1.4} className="h-4 w-4" /> בחרה פריט · פתיחת השכרה</Link>
          <button type="button" disabled={pending} onClick={() => setStatus("lost")} className="w-full py-2 text-[0.9rem] text-taupe underline underline-offset-4">לא רלוונטי (סגירת הפנייה)</button>
        </>
      )}
      {l.status === "won" && l.rental_id && <Link href={`/admin/rentals/${l.rental_id}`} className={cn(btnGhost, "w-full")}>להשכרה שנפתחה ←</Link>}
      {l.status === "lost" && <button type="button" disabled={pending} onClick={() => setStatus("open")} className={cn(btnGhost, "w-full")}>פתיחה מחדש</button>}
      {error && <p role="alert" className="rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.9rem] text-[#7a3a24]">{error}</p>}
    </div>
  );
}
