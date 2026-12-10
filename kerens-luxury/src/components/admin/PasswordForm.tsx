"use client";

import { runAction } from "./useAct";
import { useRef, useState, useTransition } from "react";
import { changePasswordAction } from "@/app/admin/actions";
import { Card, Field, inputCls, btnGhost } from "./ui";
import { cn } from "@/lib/format";

export function PasswordForm() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      action={(fd) => start(async () => {
        const r = await runAction(() => changePasswordAction(fd));
        setMsg(r.ok ? { ok: true, text: "הסיסמה הוחלפה ✓" } : { ok: false, text: r.error });
        if (r.ok) ref.current?.reset();
      })}
      className="mt-6"
    >
      <Card className="space-y-4">
        <p className="text-[0.9rem] text-mocha">החלפת סיסמה</p>
        <Field label="סיסמה נוכחית">
          <input name="current" type="password" autoComplete="current-password" required className={inputCls} />
        </Field>
        <Field label="סיסמה חדשה" hint="לפחות 8 תווים. מכשירים אחרים יתנתקו.">
          <input name="next" type="password" autoComplete="new-password" minLength={8} required className={inputCls} />
        </Field>
        <Field label="שוב את הסיסמה החדשה">
          <input name="confirm" type="password" autoComplete="new-password" minLength={8} required className={inputCls} />
        </Field>
        {msg && <p role="status" className={cn("rounded-xl px-4 py-3 text-[0.9rem]", msg.ok ? "bg-[#e3e9dd] text-[#3d5230]" : "bg-[#f4dcd3] text-[#7a3a24]")}>{msg.text}</p>}
        <button type="submit" disabled={pending} className={cn(btnGhost, "w-full")}>{pending ? "מחליפה…" : "החלפת סיסמה"}</button>
      </Card>
    </form>
  );
}
