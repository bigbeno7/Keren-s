"use client";

import { runAction } from "./useAct";
import { useState, useTransition } from "react";
import { saveSettingsAction } from "@/app/admin/actions";
import { PayQRButton } from "./PayQR";
import { Card, Field, inputCls, btnPrimary } from "./ui";
import { cn } from "@/lib/format";

const DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];

export function SettingsForm({ settings }: { settings: { payment_link: string; payment_note: string; advance_amount: string; samples_on: string; fitting_days: string; fitting_hours: string; fitting_slot: string; fitting_change_hours: string; tryon_on: string; tryon_per_user: string; tryon_daily: string } }) {
  const [days, setDays] = useState<number[]>(settings.fitting_days.split(",").filter(Boolean).map(Number));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(async () => {
        const r = await runAction(() => saveSettingsAction(fd));
        setMsg(r.ok ? { ok: true, text: "נשמר ✓" } : { ok: false, text: r.error });
      }); }}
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
        <Field label="מקדמה לשריון" hint="לא חובה (טיוטה — לפי ההחלטה שלך). סכום קבוע (500) או אחוז מהסכום (30%). ריק = מבקשים את כל הסכום, כמו בתקנון היום.">
          <input name="advance_amount" defaultValue={settings.advance_amount} dir="ltr" placeholder="500 / 30%" className={cn(inputCls, "text-right")} />
        </Field>
      </Card>
      <Card className="space-y-4">
        <div>
          <p className="text-[0.9rem] text-mocha">שעות מדידה בשואורום</p>
          <p className="mt-0.5 text-[0.82rem] text-taupe">רק המועדים האלה מוצעים ללקוחות בקישור האישי. מועד שכבר נקבע (או חופף לו) לא מוצע שוב. ימים סגורים — בכרטיס שמתחת.</p>
        </div>
        <input type="hidden" name="fitting_days" value={days.slice().sort().join(",")} />
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => {
            const on = days.includes(i);
            return (
              <button key={d} type="button" aria-pressed={on} onClick={() => setDays((x) => (on ? x.filter((y) => y !== i) : [...x, i]))}
                className={cn("h-11 w-11 rounded-full border text-[0.95rem]", on ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>
                {d}
              </button>
            );
          })}
        </div>
        <Field label="שעות" hint="טווח אחד או יותר, מופרדים בפסיק. למשל: 10:00-14:00, 17:00-20:00">
          <input name="fitting_hours" defaultValue={settings.fitting_hours} dir="ltr" className={cn(inputCls, "text-right")} />
        </Field>
        <Field label="משך מדידה">
          <select name="fitting_slot" defaultValue={settings.fitting_slot} className={inputCls}>
            {["30", "45", "60", "90"].map((m) => <option key={m} value={m}>{m} דקות</option>)}
          </select>
        </Field>
        <Field label="שינוי וביטול עצמי עד" hint="הלקוחה יכולה להזיז או לבטל את המדידה בקישור שלה עד כמה שעות לפניה. אחר כך היא מתבקשת לכתוב לך.">
          <select name="fitting_change_hours" defaultValue={settings.fitting_change_hours} className={inputCls}>
            {["0", "1", "2", "3", "6", "12", "24"].map((h) => <option key={h} value={h}>{h === "0" ? "עד תחילת המדידה" : `${h} שעות לפני`}</option>)}
          </select>
        </Field>
      </Card>
      <Card className="space-y-3">
        <p className="text-[0.9rem] text-mocha">תא המדידה (הדמיית AI באתר)</p>
        <Field label="מצב" hint="כשסגור, רק את (מחוברת לאדמין) יכולה לנסות אותו — כדי לבדוק לפני הפתיחה. כל הדמיה עולה כסף ב-OpenAI.">
          <select name="tryon_on" defaultValue={settings.tryon_on} className={inputCls}>
            <option value="0">סגור ללקוחות</option>
            <option value="1">פתוח באתר</option>
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="הדמיות ללקוחה"><input name="tryon_per_user" defaultValue={settings.tryon_per_user} inputMode="numeric" dir="ltr" className={inputCls} /></Field>
          <Field label="מקסימום ביום (כל האתר)"><input name="tryon_daily" defaultValue={settings.tryon_daily} inputMode="numeric" dir="ltr" className={inputCls} /></Field>
        </div>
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
