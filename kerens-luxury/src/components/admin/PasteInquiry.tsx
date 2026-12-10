"use client";

import { runAction } from "./useAct";
import { Alert } from "./Alert";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ClipboardPaste } from "lucide-react";
import type { Customer, Item } from "@/server/repo";
import { parseInquiryAction } from "@/app/admin/actions";
import { formatDate } from "@/lib/rental";
import { LeadForm, type LeadDraft } from "./LeadForm";
import { Card, btnGhost, inputCls } from "./ui";
import { cn } from "@/lib/format";

/** New inquiry: paste the customer's WhatsApp message and the form fills itself. */
export function PasteInquiry({ customers, items, preselectCustomer }: { customers: Customer[]; items: Item[]; preselectCustomer?: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<LeadDraft | undefined>();
  const [found, setFound] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ customer?: string; openLead?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [pending, start] = useTransition();

  function read(value = text) {
    if (!value.trim()) return;
    setError(null);
    start(async () => {
      const r = await runAction(() => parseInquiryAction(value));
      if (!r.ok) { setError(r.error); return; }
      const d = r.data!;
      if (d.existingLead) { router.push(`/admin/leads/${d.existingLead}`); return; }
      if (d.existingRental) { router.push(`/admin/rentals/${d.existingRental}`); return; }
      const g = d.draft;
      const times = g.times ? `זמנים נוחים למדידה: ${g.times}` : "";
      setDraft({
        customerId: d.customer?.id,
        name: g.name,
        phone: g.phone,
        email: g.email,
        wanted: g.wanted,
        event_date: g.eventDate,
        source: g.source ?? "וואטסאפ",
        notes: times,
        items: d.itemId ? [d.itemId] : [],
      });
      setFound([
        g.name && `שם: ${g.name}`,
        g.phone && `טלפון: ${g.phone}`,
        g.email && `אימייל: ${g.email}`,
        g.eventDate && `אירוע: ${formatDate(g.eventDate)}`,
        g.source === "המלצה" && "הגיעה בהמלצה",
        d.itemId && "פריט מהאתר",
      ].filter((x): x is string => !!x));
      setNotice(d.customer ? { customer: d.customer.name, openLead: d.openLead } : null);
      setRound((n) => n + 1); // restart the form with the new values
    });
  }

  return (
    <>
      <Card className="mb-5">
        <p className="mb-1 flex items-center gap-2 text-[0.95rem]"><ClipboardPaste strokeWidth={1.4} className="h-4 w-4" /> הדבקה מוואטסאפ</p>
        <p className="mb-3 text-[0.85rem] text-taupe">מעתיקים את ההודעה של הלקוחה (או את ההודעה שהגיעה מטופס המדידה באתר), מדביקים כאן, והפרטים ימולאו לבד.</p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => { const v = e.clipboardData.getData("text"); if (v && !text.trim()) { e.preventDefault(); setText(v); read(v); } }}
          rows={4}
          placeholder="הדביקי כאן את ההודעה"
          className={cn(inputCls, "h-auto py-3")}
        />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={async () => {
              try { const v = await navigator.clipboard.readText(); if (v.trim()) { setText(v); read(v); } else setError("הלוח ריק. העתיקי קודם את ההודעה בוואטסאפ."); }
              catch { setError("הדפדפן לא איפשר לקרוא את הלוח. לחצי לחיצה ארוכה בתיבה ובחרי \"הדבק\"."); }
            }}
            className={btnGhost}
          >
            <ClipboardPaste strokeWidth={1.4} className="h-4 w-4" /> הדבקה
          </button>
          <button type="button" onClick={() => read()} disabled={pending || !text.trim()} className={btnGhost}>{pending ? "קוראת…" : "מילוי הפרטים"}</button>
        </div>
        {found.length > 0 && <p className="mt-3 text-[0.85rem] text-mocha">זוהו: {found.join(" · ")}. כדאי לעבור על הפרטים לפני שמירה.</p>}
        {round > 0 && found.length === 0 && <p className="mt-3 text-[0.85rem] text-mocha">לא זוהו שם, טלפון או תאריך. הטקסט נכנס לשדה &quot;מה היא מחפשת&quot;, ואת השאר ממלאים ידנית.</p>}
        {notice?.customer && (
          <p className="mt-3 rounded-xl bg-cream px-3 py-2 text-[0.88rem]">
            {notice.customer} כבר רשומה כלקוחה, הפנייה תשויך אליה.
            {notice.openLead && <> יש לה כבר <Link href={`/admin/leads/${notice.openLead}`} className="underline underline-offset-4">פנייה פתוחה</Link>. אפשר לעדכן אותה במקום לפתוח חדשה.</>}
          </p>
        )}
        {error && <Alert className="mt-3">{error}</Alert>}
      </Card>
      <LeadForm key={round} customers={customers} items={items} preselectCustomer={preselectCustomer} draft={draft} />
    </>
  );
}
