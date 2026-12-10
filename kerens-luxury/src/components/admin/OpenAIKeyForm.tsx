"use client";

import { runAction } from "./useAct";
import { useState, useTransition } from "react";
import { saveOpenAIKeyAction } from "@/app/admin/actions";
import { Card, Field, inputCls, btnGhost } from "./ui";
import { cn } from "@/lib/format";

/** Write-only: the saved key is never sent back to the browser, only its last 4 characters. */
export function OpenAIKeyForm({ hint }: { hint: string }) {
  const [saved, setSaved] = useState(hint);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const run = (fd: FormData, clear = false) => start(async () => {
    if (clear) fd.set("clear", "1");
    const r = await runAction(() => saveOpenAIKeyAction(fd));
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    const k = String(fd.get("openai_key") ?? "").trim();
    setSaved(clear ? "" : `…${k.slice(-4)}`);
    setMsg({ ok: true, text: clear ? "המפתח הוסר" : "נשמר ✓" });
  });
  return (
    <form action={(fd) => run(fd)} className="mt-6">
      <Card className="space-y-4">
        <div>
          <p className="text-[0.9rem] text-mocha">חיבור ל-OpenAI (צילומי סטודיו AI)</p>
          <p className="mt-1 text-[0.92rem]">{saved ? <>מחובר ✓ <bdi dir="ltr" className="font-mono text-taupe">{saved}</bdi></> : <span className="text-taupe">לא מחובר</span>}</p>
        </div>
        <Field label={saved ? "החלפת מפתח" : "מפתח API"} hint="platform.openai.com ← API keys ← Create new secret key. נשמר רק בשרת ולא מוצג שוב.">
          <input name="openai_key" type="password" autoComplete="off" dir="ltr" placeholder="sk-…" className={cn(inputCls, "text-left font-mono")} />
        </Field>
        {msg && <p role="status" className={cn("rounded-xl px-4 py-3 text-[0.9rem]", msg.ok ? "bg-[#e3e9dd] text-[#3d5230]" : "bg-[#f4dcd3] text-[#7a3a24]")}>{msg.text}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={pending} className={cn(btnGhost, "flex-1")}>{pending ? "שומרת…" : "שמירת מפתח"}</button>
          {saved && (
            <button type="button" disabled={pending} onClick={() => run(new FormData(), true)} className="inline-flex min-h-11 items-center px-2 text-[0.92rem] text-taupe underline underline-offset-4">הסרה</button>
          )}
        </div>
      </Card>
    </form>
  );
}
