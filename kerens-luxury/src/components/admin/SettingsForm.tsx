"use client";

import { useState, useTransition } from "react";
import { saveSettingsAction } from "@/app/admin/actions";
import { PayQRButton } from "./PayQR";
import { Card, Field, inputCls, btnPrimary } from "./ui";
import { cn } from "@/lib/format";

export function SettingsForm({ settings }: { settings: { payment_link: string; payment_note: string; samples_on: string } }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      action={(fd) => start(async () => {
        const r = await saveSettingsAction(fd);
        setMsg(r.ok ? { ok: true, text: "נשמר ✓" } : { ok: false, text: r.error });
      })}
      className="space-y-4"
    >
      <Card className="space-y-4">
        <p className="text-[0.9rem] text-mocha">בקשות תשלום</p>
        <Field label="קישור לתשלום" hint="לא חובה. בלי קישור, ההודעה מבקשת תשלום בביט או בפייבוקס למספר של קרן. אפשר להדביק כאן את קישור הביט שלך (או דף תשלום אחר). עם קישור, יופיע גם כפתור להצגת QR ללקוחה בשואורום.">
          <input name="payment_link" defaultValue={settings.payment_link} type="url" dir="ltr" placeholder="https://" className={cn(inputCls, "text-right")} />
        </Field>
        {settings.payment_link && <PayQRButton link={settings.payment_link} className="w-full" />}
        <Field label="הערה בבקשת תשלום" hint="אם תכתבי כאן משהו, הוא יחליף את שורת ברירת המחדל ('אפשר לשלם בביט או בפייבוקס למספר…')">
          <textarea name="payment_note" defaultValue={settings.payment_note} rows={2} className={cn(inputCls, "h-auto py-3")} />
        </Field>
      </Card>
      <Card>
        <Field label="פריטים לדוגמה באתר" hint="ברירת המחדל: רק הפריטים שלך. הדוגמאות מוצגות אוטומטית רק כשאין אף פריט מפורסם.">
          <select name="samples_on" defaultValue={settings.samples_on} className={inputCls}>
            <option value="1">להציג גם פריטים לדוגמה</option>
            <option value="0">להציג רק את הפריטים שלי</option>
          </select>
        </Field>
      </Card>
      {msg && <p role="status" className={cn("rounded-xl px-4 py-3 text-[0.9rem]", msg.ok ? "bg-[#e3e9dd] text-[#3d5230]" : "bg-[#f4dcd3] text-[#7a3a24]")}>{msg.text}</p>}
      <button type="submit" disabled={pending} className={cn(btnPrimary, "w-full")}>{pending ? "שומרת…" : "שמירה"}</button>
    </form>
  );
}
