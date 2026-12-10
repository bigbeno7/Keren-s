"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Customer } from "@/server/repo";
import { saveCustomerAction } from "@/app/admin/actions";
import { Card, Field, inputCls, btnPrimary, btnGhost } from "./ui";
import { cn } from "@/lib/format";

/** Used as a page and inline (new rental). `onSaved` switches to inline mode. */
export function CustomerForm({ customer, onSaved, defaults }: {
  customer?: Customer;
  onSaved?: (id: string, name: string, phone: string) => void;
  /** Prefill for a new customer (e.g. from a pasted WhatsApp message). */
  defaults?: Partial<Pick<Customer, "name" | "phone" | "email" | "notes">>;
}) {
  const v = customer ?? defaults;
  const [email, setEmail] = useState(v?.email ?? "");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [dup, setDup] = useState<{ id: string; name: string; phone?: string } | null>(null);
  const [pending, start] = useTransition();
  function submit(fd: FormData) {
    setError(null);
    setDup(null);
    start(async () => {
      const r = await saveCustomerAction(customer?.id ?? null, fd);
      if (!r.ok) { setError(r.error); setDup(r.dup ?? null); return; }
      if (onSaved) { onSaved(r.data!, String(fd.get("name")), String(fd.get("phone"))); return; }
      router.push(`/admin/customers/${r.data}`);
      router.refresh();
    });
  }
  return (
    <form action={submit} className="space-y-4">
      <Card className="space-y-4">
        <Field label="שם מלא" hint={customer ? undefined : "אפשר להשאיר ריק אם יש טלפון — יופיע המספר עד שתדעי את השם"}><input name="name" defaultValue={v?.name} autoComplete="off" className={inputCls} /></Field>
        <Field label="טלפון"><input name="phone" defaultValue={v?.phone} type="tel" inputMode="tel" dir="ltr" placeholder="050-0000000" className={cn(inputCls, "text-right")} /></Field>
        <Field label="אימייל"><input name="email" value={email} onChange={(e) => setEmail(e.target.value)} type="email" dir="ltr" className={cn(inputCls, "text-right")} /></Field>
        {email.trim() && (
          <label className="flex cursor-pointer items-start gap-3 text-[0.9rem] text-mocha">
            <input type="checkbox" name="consent" value="1" className="mt-1 h-4 w-4 accent-[#2a1d15]" />
            <span>היא הסכימה לקבל עדכונים במייל (מצטרפת לרשימת התפוצה). לסמן רק אחרי שאמרה כן.</span>
          </label>
        )}
        <Field label="הערות" hint="מידות, העדפות, אירועים קרובים">
          <textarea name="notes" defaultValue={v?.notes} rows={onSaved ? 2 : 3} className={cn(inputCls, "h-auto py-3")} />
        </Field>
      </Card>
      {error && (
        <div role="alert" className="space-y-2 rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.9rem] text-[#7a3a24]">
          <p>{error}</p>
          {dup && (onSaved
            ? <button type="button" onClick={() => onSaved(dup.id, dup.name, dup.phone ?? "")} className={cn(btnPrimary, "w-full")}>זו היא · להשתמש ב{dup.name}</button>
            : <Link href={`/admin/customers/${dup.id}`} className={cn(btnGhost, "w-full")}>לכרטיס של {dup.name}</Link>)}
        </div>
      )}
      <div className="flex gap-3">
        <button type="submit" disabled={pending} className={cn(btnPrimary, "flex-1")}>{pending ? "שומרת…" : "שמירה"}</button>
        {!onSaved && <button type="button" onClick={() => router.back()} className={btnGhost}>ביטול</button>}
      </div>
    </form>
  );
}
