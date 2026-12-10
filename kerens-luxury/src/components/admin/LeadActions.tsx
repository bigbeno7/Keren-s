"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarPlus, CalendarCheck, MessageCircle, Phone } from "lucide-react";
import type { LeadFull } from "@/server/repo";
import { setLeadStatusAction } from "@/app/admin/actions";
import { fittingCalendarLink, fittingMessage } from "@/lib/fitting";
import { waTo } from "./wa";
import { btnGhost, btnPrimary } from "./ui";
import { cn } from "@/lib/format";

export function LeadActions({ l }: { l: LeadFull }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const c = l.customer;
  const first = c?.name.split(" ")[0] ?? "";
  const open = l.status === "new" || l.status === "fitting";
  const wa = c?.phone ? waTo(c.phone, l.status === "fitting" ? fittingMessage(first, l.fitting_at) : `היי ${first}, כאן קרן מ-KEREN’S 🤍`) : null;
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
