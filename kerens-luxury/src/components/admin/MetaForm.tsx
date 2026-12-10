"use client";

import { runAction } from "./useAct";
import { useState, useTransition } from "react";
import { saveMetaAction } from "@/app/admin/actions";
import { Card, Field, inputCls, btnGhost } from "./ui";
import { cn } from "@/lib/format";

/** Connect the Facebook Page (+ its Instagram account). The token is write-only. */
export function MetaForm({ pageId, hasToken, igLinked }: { pageId: string; hasToken: boolean; igLinked: boolean }) {
  const [status, setStatus] = useState<{ page: string; ig: string } | null>(null);
  const [connected, setConnected] = useState(hasToken && !!pageId);
  const [ig, setIg] = useState(igLinked);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const run = (fd: FormData, clear = false) => start(async () => {
    if (clear) fd.set("clear", "1");
    const r = await runAction(() => saveMetaAction(fd));
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    if (clear) { setConnected(false); setIg(false); setStatus(null); setMsg({ ok: true, text: "החיבור הוסר" }); return; }
    setConnected(true);
    setIg(!!r.data?.igUser);
    setStatus({ page: r.data!.pageName, ig: r.data!.igUser });
    setMsg({ ok: true, text: r.data?.igUser ? "מחובר ✓" : "פייסבוק מחובר ✓ — אבל לא נמצא חשבון אינסטגרם מקושר לעמוד" });
  });

  return (
    <form action={(fd) => run(fd)} className="mt-6">
      <Card className="space-y-4">
        <div>
          <p className="text-[0.9rem] text-mocha">אינסטגרם ופייסבוק</p>
          <p className="mt-1 text-[0.92rem]">
            {connected ? (
              <>פייסבוק ✓{status?.page && <> · {status.page}</>} · אינסטגרם {ig ? <>✓{status?.ig && <> · <bdi dir="ltr">@{status.ig}</bdi></>}</> : "✗"}</>
            ) : <span className="text-taupe">לא מחובר</span>}
          </p>
        </div>
        <Field label="מזהה עמוד הפייסבוק (Page ID)" hint="בעמוד העסקי בפייסבוק: About ← Page transparency, או Meta Business Suite ← Settings.">
          <input name="page_id" defaultValue={pageId} inputMode="numeric" dir="ltr" placeholder="123456789012345" className={cn(inputCls, "text-left font-mono")} />
        </Field>
        <Field label={connected ? "החלפת טוקן (לא חובה)" : "טוקן גישה של Meta"} hint="טוקן של System User עם הרשאות לעמוד ולאינסטגרם. נשמר רק בשרת ולא מוצג שוב.">
          <input name="token" type="password" autoComplete="off" dir="ltr" placeholder="EAA…" className={cn(inputCls, "text-left font-mono")} />
        </Field>
        {msg && <p role="status" className={cn("rounded-xl px-4 py-3 text-[0.9rem]", msg.ok ? "bg-[#e3e9dd] text-[#3d5230]" : "bg-[#f4dcd3] text-[#7a3a24]")}>{msg.text}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={pending} className={cn(btnGhost, "flex-1")}>{pending ? "בודקת חיבור…" : "שמירה ובדיקת חיבור"}</button>
          {connected && <button type="button" disabled={pending} onClick={() => run(new FormData(), true)} className="inline-flex min-h-11 items-center px-2 text-[0.92rem] text-taupe underline underline-offset-4">ניתוק</button>}
        </div>
      </Card>
    </form>
  );
}
