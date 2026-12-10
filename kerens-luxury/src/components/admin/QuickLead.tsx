"use client";

import { Alert } from "./Alert";
import { runAction } from "./useAct";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Zap } from "lucide-react";
import { quickLeadAction } from "@/app/admin/actions";
import { leadSources } from "./labels";
import { Card, inputCls, btnPrimary, alertCls } from "./ui";
import { cn } from "@/lib/format";

/** "מעוניינת, אפשר פרטים?" from an unknown number: just the phone, then send her the link. */
export function QuickLead() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState<string>("וואטסאפ");
  const [error, setError] = useState<{ text: string; lead?: string } | null>(null);
  const [pending, start] = useTransition();
  function go() {
    setError(null);
    start(async () => {
      const r = await runAction(() => quickLeadAction(phone, source));
      if (!r.ok) { setError({ text: r.error, lead: r.dup?.id }); return; }
      router.push(`/admin/leads/${r.data}`);
    });
  }
  return (
    <Card className="mb-5 space-y-3">
      <p className="flex items-center gap-2 text-[0.95rem]"><Zap strokeWidth={1.4} className="h-4 w-4" /> פנייה מהירה</p>
      <p className="text-[0.85rem] text-taupe">רק מספר טלפון — והקישור האישי מוכן לשליחה. את השם היא תכתוב בעצמה, או שתוסיפי אחר כך.</p>
      <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" dir="ltr" placeholder="050-0000000" aria-label="טלפון" className={cn(inputCls, "text-right")} />
      <div className="flex flex-wrap gap-2">
        {leadSources.slice(0, 4).map((s) => (
          <button key={s} type="button" aria-pressed={source === s} onClick={() => setSource(s)}
            className={cn("h-10 rounded-full border px-3.5 text-[0.9rem]", source === s ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>{s}</button>
        ))}
      </div>
      <button type="button" onClick={go} disabled={pending || phone.replace(/\D/g, "").length < 9} className={cn(btnPrimary, "w-full")}>{pending ? "פותחת…" : "פתיחת פנייה ושליחת קישור"}</button>
      {error && (
        <Alert watch={error.text}>
          {error.text} {error.lead && <Link href={`/admin/leads/${error.lead}`} className="underline underline-offset-4">לפנייה שלה</Link>}
        </Alert>
      )}
    </Card>
  );
}
