"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { CalendarPlus, Check, MessageCircle } from "lucide-react";
import { bookFittingByToken, cancelFittingByToken, markOpenedByToken, updateInquiryByToken } from "@/app/(site)/actions";
import { formatFitting, fittingCalendarLink } from "@/lib/fitting";
import { formatDate, todayISO } from "@/lib/rental";
import { brand } from "@/config/brand";
import { cn } from "@/lib/format";
import { useStore } from "./Store";

const field = "h-12 w-full border-b border-espresso/25 bg-transparent transition-colors focus:border-espresso focus:outline-none";
const dayFmt = new Intl.DateTimeFormat("he-IL", { weekday: "short", timeZone: "UTC" });
const dateFmt = new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "numeric", timeZone: "UTC" });

/** Remembered for the rental request, so it joins this inquiry (see BagDrawer). */
export const LEAD_KEY = "kerens:lead";

export function PersonalView(p: {
  token: string; firstName: string; name: string; phone: string;
  status: "new" | "fitting" | "won" | "lost"; fittingAt: string; eventDate: string; wanted: string;
  /** The fitting time already passed / is too close to change it here */
  past: boolean; locked: boolean; cutoffHours: number;
  /** State of the rental request she sent ("" = none) */
  request: string;
  slots: { date: string; times: string[] }[]; whatsapp: string;
}) {
  const router = useRouter();
  const { setEventDate } = useStore();
  const [mode, setMode] = useState<"fitting" | "cancel" | null>(null);
  // Tells Keren the link was opened (from the browser, so WhatsApp's link preview does not count).
  useEffect(() => { markOpenedByToken(p.token).catch(() => null); }, [p.token]);
  const [day, setDay] = useState(p.slots[0]?.date ?? "");
  const [time, setTime] = useState("");
  const [event, setEvent] = useState(p.eventDate);
  const [wanted, setWanted] = useState(p.wanted);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const open = p.status === "new" || p.status === "fitting";
  const times = p.slots.find((s) => s.date === day)?.times ?? [];

  function book() {
    setMsg(null);
    start(async () => {
      const r = await bookFittingByToken(p.token, `${day}T${time}`);
      if (!r.ok) { setMsg({ ok: false, text: r.error }); router.refresh(); return; }
      setMode(null); setTime("");
      router.refresh();
    });
  }
  function cancelFitting() {
    setMsg(null);
    start(async () => {
      const r = await cancelFittingByToken(p.token);
      if (!r.ok) { setMsg({ ok: false, text: r.error }); router.refresh(); return; }
      setMode(null);
      setMsg({ ok: true, text: "המדידה בוטלה. אפשר לקבוע מועד חדש כאן או לכתוב לקרן." });
      router.refresh();
    });
  }
  function saveDetails() {
    setMsg(null);
    start(async () => {
      const r = await updateInquiryByToken(p.token, { eventDate: event, wanted });
      setMsg(r.ok ? { ok: true, text: "הפרטים נשלחו לקרן ✓" } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });
  }
  function rentNow() {
    try {
      // Her phone is prefilled only from what she typed before on this device (never sent from the server for site inquiries).
      const prev = JSON.parse(localStorage.getItem(LEAD_KEY) || "null") as { phone?: string } | null;
      localStorage.setItem(LEAD_KEY, JSON.stringify({ token: p.token, name: p.name, phone: p.phone || prev?.phone || "" }));
    } catch { /* private mode */ }
    if (event) setEventDate(event);
    router.push("/collection");
  }

  return (
    <div className="pt-[calc(64px+34px)] md:pt-[calc(76px+34px)]">
      <section className="px-6 pt-12 pb-24 md:pt-20">
        <div className="mx-auto max-w-xl">
          <p className="eyebrow text-taupe" dir="ltr" style={{ textAlign: "right" }}>{brand.nameAscii} · Private</p>
          <h1 className="display mt-4 text-[2.6rem] leading-tight md:text-[3.4rem]">היי {p.firstName} 🤍</h1>

          {p.status === "won" && <p className="mt-4 text-[1.05rem] leading-[1.9] text-mocha">{p.request || "הבקשה שלך אצל קרן. היא תחזור אלייך בוואטסאפ עם כל הפרטים."}</p>}
          {open && p.request && <p className="mt-4 text-[1.05rem] leading-[1.9] text-mocha">{p.request}</p>}
          {p.status === "lost" && <p className="mt-4 text-[1.05rem] leading-[1.9] text-mocha">הפנייה הזו סגורה. רוצה לחזור לדבר? כתבי לקרן בוואטסאפ.</p>}
          {open && !p.fittingAt && !p.request && <p className="mt-4 text-[1.05rem] leading-[1.9] text-mocha">כאן אפשר לקבוע מדידה בשואורום ביד בנימין, או לבחור כבר פריט ולשריין אותו לאירוע. כל מה שתבחרי מגיע ישר לקרן.</p>}

          {open && p.fittingAt && p.past && mode !== "fitting" && (
            <div className="mt-8 border border-espresso/15 bg-cream/60 p-6">
              <p className="display text-[1.7rem]">תודה שהגעת 🤍</p>
              <p className="mt-2 text-[0.95rem] leading-[1.8] text-mocha">אהבת משהו? אפשר לבחור את הפריט ולשריין אותו לאירוע, או לכתוב לקרן.</p>
            </div>
          )}

          {open && p.fittingAt && !p.past && mode !== "fitting" && (
            <div className="mt-8 border border-espresso/15 bg-cream/60 p-6">
              <p className="flex items-center gap-2 text-[0.85rem] text-taupe"><Check strokeWidth={1.5} className="h-4 w-4" /> המדידה שלך נקבעה</p>
              <p className="display mt-2 text-[1.7rem]">{formatFitting(p.fittingAt)}</p>
              <p className="mt-1 text-[0.9rem] text-mocha">{brand.showroomHe}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <a href={fittingCalendarLink(p.fittingAt, brand.nameAscii, "מדידה בשואורום")} target="_blank" rel="noopener noreferrer" className="btn-outline">
                  <CalendarPlus strokeWidth={1.25} className="h-4 w-4" /> הוספה ליומן
                </a>
                {!p.locked && <button type="button" onClick={() => { setMode("fitting"); setDay(p.slots[0]?.date ?? ""); }} className="link-luxe text-[0.9rem] text-mocha">שינוי מועד</button>}
              </div>
              {p.locked ? (
                <p className="mt-5 text-[0.88rem] text-mocha">
                  פחות מ-{p.cutoffHours} שעות לפני המדידה. צריך לשנות או לבטל?{" "}
                  <a href={`https://wa.me/${p.whatsapp}?text=${encodeURIComponent(`היי קרן, לגבי המדידה ב${formatFitting(p.fittingAt)}`)}`} target="_blank" rel="noopener noreferrer" className="link-luxe text-espresso">כתבי לקרן</a>
                </p>
              ) : mode === "cancel" ? (
                <div className="mt-5 border-t border-espresso/10 pt-4">
                  <p className="text-[0.92rem]">לבטל את המדידה של {formatFitting(p.fittingAt)}?</p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <button type="button" onClick={cancelFitting} disabled={pending} className="btn-primary disabled:opacity-50">{pending ? "מבטלת…" : "כן, לבטל"}</button>
                    <button type="button" onClick={() => setMode(null)} className="btn-outline">לא, להשאיר</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setMode("cancel")} className="mt-5 text-[0.85rem] text-taupe underline underline-offset-4">לא אוכל להגיע · ביטול המדידה</button>
              )}
            </div>
          )}

          {open && (mode === "fitting" ? (
            <div className="mt-10">
              <h2 className="display text-[1.8rem]">מתי נוח לך?</h2>
              {p.slots.length === 0 ? (
                <p className="mt-4 text-mocha">אין כרגע מועדים פנויים באתר. כתבי לקרן ונמצא זמן.</p>
              ) : (
                <>
                  <div className="no-scrollbar -mx-6 mt-5 flex gap-2 overflow-x-auto px-6 pb-1">
                    {p.slots.map((s) => {
                      const d = new Date(`${s.date}T00:00:00Z`);
                      return (
                        <button key={s.date} type="button" aria-pressed={day === s.date} onClick={() => { setDay(s.date); setTime(""); }}
                          className={cn("flex min-w-[4.4rem] shrink-0 flex-col items-center border px-3 py-2.5 transition-colors", day === s.date ? "border-espresso bg-espresso text-ivory" : "border-espresso/20 hover:border-espresso")}>
                          <span className="text-[0.78rem] opacity-80">{dayFmt.format(d)}</span>
                          <span className="latin text-[1.15rem]">{dateFmt.format(d)}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {times.map((t) => (
                      <button key={t} type="button" aria-pressed={time === t} onClick={() => setTime(t)}
                        className={cn("latin border py-3 text-[1.05rem] transition-colors", time === t ? "border-espresso bg-espresso text-ivory" : "border-espresso/20 hover:border-espresso")}>
                        {t}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={book} disabled={pending || !time} className="btn-primary mt-8 w-full disabled:opacity-50">
                    {pending ? "שומרת…" : time ? `קביעת מדידה · ${formatDate(day)} ${time}` : "בחרי שעה"}
                  </button>
                </>
              )}
              <button type="button" onClick={() => setMode(null)} className="link-luxe mt-5 text-[0.88rem] text-taupe">חזרה</button>
            </div>
          ) : (
            <div className="mt-10 grid gap-3">
              {!p.fittingAt && (
                <button type="button" onClick={() => setMode("fitting")} className={cn(p.request ? "btn-outline" : "btn-primary", "w-full")}>קביעת מדידה בשואורום</button>
              )}
              <button type="button" onClick={rentNow} className={cn(p.fittingAt || p.request ? "btn-primary" : "btn-outline", "w-full")}>{p.request ? "לבחור פריט אחר" : "לבחור פריט ולשריין לאירוע"}</button>
            </div>
          ))}

          {open && mode !== "fitting" && (
            <div className="mt-14 border-t border-espresso/10 pt-8">
              <h2 className="display text-[1.5rem]">ספרי לקרן עוד קצת</h2>
              <p className="mt-1 text-[0.88rem] text-taupe">לא חובה. עוזר לה להכין לך אפשרויות מתאימות.</p>
              <label className="mt-5 block">
                <span className="text-[0.85rem] text-taupe">תאריך האירוע</span>
                <input type="date" min={todayISO()} value={event} onChange={(e) => setEvent(e.target.value)} className={field} />
              </label>
              <label className="mt-4 block">
                <span className="text-[0.85rem] text-taupe">מה את מחפשת?</span>
                <textarea rows={2} value={wanted} onChange={(e) => setWanted(e.target.value)} placeholder="סוג האירוע, שמלה או חליפה, צבע, מידה…"
                  className="w-full resize-none border-b border-espresso/25 bg-transparent py-3 placeholder:text-taupe/60 focus:border-espresso focus:outline-none" />
              </label>
              <button type="button" onClick={saveDetails} disabled={pending || (event === p.eventDate && wanted.trim() === p.wanted)} className="btn-outline mt-5 disabled:opacity-40">שליחת הפרטים</button>
            </div>
          )}

          {msg && <p role="status" className={cn("mt-6 text-[0.9rem]", msg.ok ? "text-[#3d5230]" : "text-[#9a6650]")}>{msg.text}</p>}

          <p className="mt-14 text-[0.85rem] text-taupe">
            שאלה?{" "}
            <a href={`https://wa.me/${p.whatsapp}`} target="_blank" rel="noopener noreferrer" className="link-luxe inline-flex items-center gap-1 text-mocha">
              <MessageCircle strokeWidth={1.25} className="h-3.5 w-3.5" /> וואטסאפ לקרן
            </a>
            {" · "}<Link href="/collection" className="link-luxe text-mocha">לקולקציה</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
