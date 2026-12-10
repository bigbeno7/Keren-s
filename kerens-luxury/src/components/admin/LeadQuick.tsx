"use client";

import { ask } from "./ConfirmSheet";
import { Alert } from "./Alert";
import { useState } from "react";
import Link from "next/link";
import { BellRing, MessageCircle, Phone, CalendarOff } from "lucide-react";
import { markLeadMessageAction, setLeadStatusAction, addFittingBlockAction, type AffectedFitting } from "@/app/admin/actions";
import { formatFitting } from "@/lib/fitting";
import { useAct } from "./useAct";
import { waTo } from "./wa";
import { alertCls, btnGhost, noteCls } from "./ui";
import { cn } from "@/lib/format";

const small = "inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-espresso/15 bg-white px-3 text-[0.88rem] active:bg-cream";

/** Call + WhatsApp for a fitting today (she is late / to check she is coming). */
export function CallButtons({ phone, text }: { phone: string; text: string }) {
  if (!phone) return null;
  return (
    <div className="flex gap-2">
      <a href={`tel:${phone}`} aria-label="חיוג" className={small}><Phone strokeWidth={1.4} className="h-4 w-4" /></a>
      <a href={waTo(phone, text) ?? "#"} target="_blank" rel="noopener noreferrer" aria-label="וואטסאפ" className={small}><MessageCircle strokeWidth={1.4} className="h-4 w-4" /></a>
    </div>
  );
}

/** Opens WhatsApp with a ready message and remembers it was sent (reminder / follow-up). */
export function LeadWaButton({ id, phone, text, what, label, done }: { id: string; phone: string; text: string; what: "reminder" | "followup"; label: string; done?: string }) {
  const { act, pending } = useAct();
  if (!phone) return null;
  if (done) return <span className="inline-flex h-11 items-center px-2 text-[0.88rem] text-[#3d5230]">{done}</span>;
  return (
    <a href={waTo(phone, text) ?? "#"} target="_blank" rel="noopener noreferrer" aria-disabled={pending} onClick={() => act(() => markLeadMessageAction(id, what))} className={small}>
      {what === "reminder" ? <BellRing strokeWidth={1.4} className="h-4 w-4" /> : <MessageCircle strokeWidth={1.4} className="h-4 w-4" />} {label}
    </a>
  );
}

/** Close an inquiry that went quiet. */
export function CloseLeadButton({ id }: { id: string }) {
  const { act, pending } = useAct();
  return (
    <button type="button" disabled={pending} onClick={() => { void ask("לסגור את הפנייה כלא רלוונטית?").then((ok) => { if (ok) act(() => setLeadStatusAction(id, "lost", "לא ענתה")); }); }} className="h-11 px-2 text-[0.85rem] text-taupe underline underline-offset-4">
      סגירה כלא רלוונטי
    </button>
  );
}

/** One tap: no more fitting slots offered today (sick day, busy day). */
export function CloseTodayButton({ date }: { date: string }) {
  const { act, pending, error } = useAct();
  const [hit, setHit] = useState<AffectedFitting[] | null>(null);
  return (
    <div className="space-y-2">
      {hit === null ? (
        <button type="button" disabled={pending} onClick={() => { void ask("לסגור את היום למדידות? הקישורים לא יציעו יותר מועדים להיום.").then((ok) => { if (ok) act(() => addFittingBlockAction({ date, note: "סגירת היום" }), (r) => setHit((r.data as AffectedFitting[]) ?? [])); }); }} className={cn(btnGhost, "w-full text-[0.9rem]")}>
          <CalendarOff strokeWidth={1.4} className="h-4 w-4" /> סגירת היום למדידות
        </button>
      ) : (
        <div className={noteCls}>
          <p>היום סגור למדידות חדשות. אפשר לבטל ב<Link href="/admin/settings#closed" className="underline underline-offset-4">הגדרות</Link>.</p>
          {hit.map((f) => (
            <p key={f.leadId} className="mt-2">
              {f.name} · {formatFitting(f.at)}{" "}
              {f.wa && <a href={f.wa} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">הודעה לקבוע מועד אחר</a>}
            </p>
          ))}
        </div>
      )}
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
