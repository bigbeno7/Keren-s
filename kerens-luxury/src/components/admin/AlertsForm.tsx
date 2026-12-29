"use client";

import { useState, useTransition } from "react";
import { runAction } from "./useAct";
import { saveAlertEmailAction, testAlertAction } from "@/app/admin/actions";
import { Card, Field, inputCls, btnPrimary, btnGhost } from "./ui";
import { cn } from "@/lib/format";

/** Where Keren hears about a new request from the site. */
export function AlertsForm({ email }: { email: string }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(email);
  return (
    <Card className="mb-4">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(async () => {
        const r = await runAction(() => saveAlertEmailAction(fd));
        if (r.ok) setSaved(String(fd.get("alert_email") ?? "").trim());
        setMsg(r.ok ? { ok: true, text: "נשמר ✓" } : { ok: false, text: r.error });
      }); }}>
        <p className="text-[0.9rem] text-mocha">התראות על פניות חדשות</p>
        <Field label="לאיזה מייל לשלוח" hint="מייל קצר על כל בקשת השכרה, פנייה, מדידה או הצעה להשכיר דרככם. בלי שמות וטלפונים במייל עצמו. ריק = בלי התראות.">
          <input name="alert_email" type="email" defaultValue={email} dir="ltr" autoComplete="email" className={cn(inputCls, "text-right")} />
        </Field>
        {msg && <p role="status" className={cn("rounded-xl px-4 py-3 text-[0.9rem]", msg.ok ? "bg-[#e3e9dd] text-[#3d5230]" : "bg-[#f4dcd3] text-[#7a3a24]")}>{msg.text}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="submit" disabled={pending} className={btnPrimary}>שמירה</button>
          <button type="button" disabled={pending || !saved} className={cn(btnGhost, "disabled:opacity-50")} onClick={() => start(async () => {
            const r = await runAction(() => testAlertAction());
            setMsg(r.ok ? { ok: true, text: "נשלח. כדאי לבדוק שהמייל הגיע." } : { ok: false, text: r.error });
          })}>שליחת בדיקה</button>
        </div>
      </form>
    </Card>
  );
}
