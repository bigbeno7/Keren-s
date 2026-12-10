"use client";

import { useEffect, useRef, useState } from "react";
import { btnPrimary, btnGhost } from "./ui";
import { cn } from "@/lib/format";

type Req = { message: string; ok: string; res: (v: boolean) => void };
let show: ((r: Req) => void) | null = null;

/**
 * "Are you sure?" as a calm bottom sheet in the admin's own look (a native confirm() in the
 * home-screen app shows the web address and looks foreign). Resolves true on "yes".
 * The first line of `message` is the question; further lines are details.
 */
export function ask(message: string, o: { ok?: string } = {}): Promise<boolean> {
  if (!show) return Promise.resolve(window.confirm(message));
  // Outside the caller's transition (a form action holds its updates until it finishes).
  return new Promise((res) => setTimeout(() => (show ? show({ message, ok: o.ok ?? "כן, להמשיך", res }) : res(window.confirm(message))), 0));
}

/** Mounted once in the admin layout. */
export function ConfirmHost() {
  const [req, setReq] = useState<Req | null>(null);
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    show = (r) => setReq((cur) => { cur?.res(false); return r; });
    return () => { show = null; };
  }, []);
  useEffect(() => {
    if (!req) return;
    yes.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") done(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  });
  if (!req) return null;
  function done(v: boolean) { req?.res(v); setReq(null); }
  const [title, ...rest] = req.message.split("\n");
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-espresso/30 md:items-center" onClick={() => done(false)}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-2xl border border-espresso/8 bg-white px-5 pt-5 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-10px_30px_-12px_rgba(42,29,21,0.35)] md:rounded-2xl md:pb-5">
        <p id="confirm-title" className="text-[1.05rem] leading-snug">{title}</p>
        {rest.filter(Boolean).map((l, i) => <p key={i} className="mt-1.5 text-[0.92rem] text-mocha">{l}</p>)}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button ref={yes} type="button" onClick={() => done(true)} className={cn(btnPrimary)}>{req.ok}</button>
          <button type="button" onClick={() => done(false)} className={btnGhost}>ביטול</button>
        </div>
      </div>
    </div>
  );
}
