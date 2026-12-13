"use client";

import { Fragment, useRef, useState, useTransition } from "react";
import { Camera, ImageIcon } from "lucide-react";
import type { Customer, Item } from "@/server/repo";
import type { PaperRead } from "@/server/paper-contract";
import { readPaperContractAction } from "@/app/admin/rental-actions";
import { saveCustomerAction } from "@/app/admin/actions";
import { formatDate } from "@/lib/rental";
import { namesMatch } from "@/lib/contract";
import { cn, formatPrice } from "@/lib/format";
import { runAction } from "./useAct";
import { uploadPhoto } from "./upload";
import { resizeImage } from "./resize";
import { Alert } from "./Alert";
import { RentalForm, type PaperPrefill } from "./RentalForm";
import { Card, Field, btnGhost, btnPrimary, inputCls, noteCls } from "./ui";

/**
 * New rental from a filled-in paper contract: Keren photographs it, AI reads it, she checks what was
 * found, and the usual rental form opens prefilled. Nothing is saved until she taps "שריון".
 */
export function PaperContractStart(props: React.ComponentProps<typeof RentalForm>) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"idle" | "busy" | "check" | "form">("idle");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState("");
  const [read, setRead] = useState<PaperRead | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [customers, setCustomers] = useState<Customer[]>(props.customers);
  const [customerId, setCustomerId] = useState("");
  const [pending, start] = useTransition();

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setStep("busy");
    try {
      setMsg("מעלה את התמונה…");
      const path = await uploadPhoto(await resizeImage(file, 2400, 0.9), await resizeImage(file, 640, 0.8));
      setPhoto(path);
      setMsg("קוראת את החוזה… (עד חצי דקה)");
      const r = await runAction(() => readPaperContractAction(path));
      if (!r.ok) { setError(r.error); setStep("idle"); return; }
      const d = r.data!;
      setRead(d);
      setName(d.draft.name);
      setPhone(d.draft.phone);
      setCustomerId(d.customer?.id ?? "");
      setStep("check");
    } catch (e) {
      setError(e instanceof Error ? e.message : "משהו השתבש. נסי שוב.");
      setStep("idle");
    }
  }

  function createCustomer() {
    setError(null);
    start(async () => {
      const fd = new FormData();
      fd.set("name", name);
      fd.set("phone", phone);
      fd.set("email", read?.draft.email ?? "");
      const r = await runAction(() => saveCustomerAction(null, fd));
      if (!r.ok) {
        const dup = (r as { dup?: { id: string; name: string; phone: string } }).dup;
        if (dup) { setCustomers((c) => [{ ...dup, email: "", notes: "", created_at: "" }, ...c]); setCustomerId(dup.id); return; }
        setError(r.error);
        return;
      }
      setCustomers((c) => [{ id: r.data!, name, phone, email: "", notes: "", created_at: "" }, ...c]);
      setCustomerId(r.data!);
    });
  }

  if (step === "form" && read) {
    const d = read.draft;
    const extra = [
      d.id_number && `ת״ז: ${d.id_number}`,
      d.address && `כתובת: ${d.address}`,
      d.paid > 0 && `לפי החוזה שולמו ${formatPrice(d.paid)} — לרשום בתשלומים`,
      d.notes,
    ].filter(Boolean).join("\n");
    const paper: PaperPrefill = { photo, pickup: d.pickup_date, ret: d.return_date, notes: extra, deposit: d.deposit, total: d.total };
    return (
      <>
        <p className={cn(noteCls, "mb-4")}>הטופס מולא מהחוזה המצולם. בדקי כל שדה ואז „שריון”. הצילום יישמר בהשכרה והחוזה יסומן „חוזה נייר נחתם”.</p>
        <RentalForm {...props} customers={customers} preselectCustomer={customerId} preselectEvent={d.event_date || undefined}
          preselectItems={read.lines.map((l) => l.item_id).filter(Boolean)} paper={paper} />
      </>
    );
  }

  if (step === "check" && read) {
    const d = read.draft;
    const rows: [string, string][] = ([
      ["שם", d.name], ["טלפון", d.phone], ["ת״ז", d.id_number], ["כתובת", d.address],
      ["אירוע", d.event_date && formatDate(d.event_date)], ["איסוף", d.pickup_date && formatDate(d.pickup_date)], ["החזרה", d.return_date && formatDate(d.return_date)],
      ["סכום", d.total ? formatPrice(d.total) : ""], ["מסגרת/פיקדון", d.deposit ? formatPrice(d.deposit) : ""], ["שולם", d.paid ? formatPrice(d.paid) : ""],
    ] as [string, string][]).filter(([, v]) => v);
    return (
      <div className="space-y-4">
        <Card className="space-y-3">
          <p className="text-[0.9rem] text-mocha">מה קראתי מהחוזה</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <a href={photo} target="_blank" rel="noopener"><img src={`${photo}?w=640`} alt="החוזה המצולם" className="max-h-56 rounded-lg object-contain" /></a>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[0.92rem]">
            {rows.map(([k, v]) => <Fragment key={k}><dt className="text-taupe">{k}</dt><dd>{v}</dd></Fragment>)}
          </dl>
          <div>
            <p className="mb-1 text-[0.9rem] text-mocha">פריטים</p>
            {read.lines.length === 0 && <p className="text-[0.9rem] text-taupe">לא זוהו פריטים — תבחרי בטופס.</p>}
            <ul className="space-y-1 text-[0.9rem]">
              {read.lines.map((l, i) => (
                <li key={i}>{l.item_id ? <>✓ {l.title}</> : <span className="text-[#7a3a24]">✗ „{l.text}” — לא נמצא בקטלוג, תבחרי ידנית</span>}{l.price ? ` · ${formatPrice(l.price)}` : ""}</li>
              ))}
            </ul>
          </div>
          {d.unclear && <p className={noteCls}>לא בטוח: {d.unclear}</p>}
        </Card>

        <Card className="space-y-3">
          <p className="text-[0.9rem] text-mocha">לקוחה</p>
          {customerId ? (
            <>
              <p className="rounded-xl bg-cream px-4 py-3">{customers.find((c) => c.id === customerId)?.name ?? read.customer?.name} ✓{read.customer && " (כבר במערכת לפי הטלפון)"}</p>
              {read.customer && read.draft.name && !namesMatch(read.draft.name, read.customer.name) && (
                <p className={noteCls}>בחוזה כתוב „{read.draft.name}”, אבל הטלפון שייך ל{read.customer.name}. בדקי שזו אותה לקוחה, או <button type="button" onClick={() => setCustomerId("")} className="underline underline-offset-4">צרי לקוחה חדשה</button>.</p>
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Field label="שם"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
                <Field label="טלפון"><input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" dir="ltr" className={inputCls} /></Field>
              </div>
              <button type="button" disabled={pending || (!name && !phone)} onClick={createCustomer} className={cn(btnGhost, "w-full")}>יצירת לקוחה חדשה</button>
              <p className="text-[0.82rem] text-taupe">או דלגי ותבחרי לקוחה קיימת בטופס.</p>
            </>
          )}
        </Card>

        {error && <Alert>{error}</Alert>}
        <button type="button" onClick={() => setStep("form")} className={cn(btnPrimary, "w-full")}>המשך לטופס ההשכרה</button>
        <button type="button" onClick={() => { setStep("idle"); setRead(null); }} className={cn(btnGhost, "w-full")}>צילום מחדש</button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-3">
        <p className="text-[0.9rem] text-mocha">יש חוזה מודפס שמולא ביד?</p>
        <p className="text-[0.88rem] text-taupe">צלמי אותו — אקרא את הפרטים ואמלא את ההשכרה בשבילך.</p>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        {step === "busy" ? (
          <p className="text-[0.92rem]">{msg}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => camera.current?.click()} className={btnGhost}><Camera className="h-4 w-4" strokeWidth={1.4} /> צילום חוזה</button>
            <button type="button" onClick={() => gallery.current?.click()} className={btnGhost}><ImageIcon className="h-4 w-4" strokeWidth={1.4} /> מהגלריה</button>
          </div>
        )}
        {error && <Alert>{error}</Alert>}
      </Card>
      <RentalForm {...props} />
    </div>
  );
}
