"use client";

import { useEffect, useState } from "react";
import { modelChoicesAction } from "@/app/admin/connect-actions";
import { cn } from "@/lib/format";

type Choice = { id: string; name: string; name_en: string; face: string };
let cache: Choice[] | null = null;

/**
 * House model for an on-model image or video: a row of faces. "" = no house model (the AI picks a woman;
 * only allowed where `allowNone`).
 */
export function ModelPicker({ value, onChange, disabled, allowNone = true, label = "על איזו דוגמנית?" }: { value: string; onChange: (id: string) => void; disabled?: boolean; allowNone?: boolean; label?: string }) {
  const [models, setModels] = useState<Choice[] | null>(cache);
  useEffect(() => {
    if (cache) return;
    void modelChoicesAction().then((r) => { if (r.ok) { cache = r.data as Choice[]; setModels(cache); } else setModels([]); });
  }, []);
  if (models && !models.length) return null;
  const chip = (on: boolean) => cn("flex w-[4.6rem] shrink-0 flex-col items-center gap-1 rounded-2xl border p-1.5 text-[0.78rem] transition-colors", on ? "border-espresso bg-cream" : "border-espresso/10 bg-white");
  return (
    <div className="rounded-2xl border border-espresso/10 bg-white p-4">
      <p className="text-[0.95rem] text-espresso">{label}</p>
      <p className="mt-0.5 text-[0.85rem] text-taupe">דוגמנית הבית נשארת אותה אישה בכל תמונה: הפנים והגוף שלה נלקחים מתמונות העוגן שלה.</p>
      <div role="radiogroup" aria-label="דוגמנית" className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {allowNone && (
          <button type="button" role="radio" aria-checked={value === ""} disabled={disabled} onClick={() => onChange("")} className={chip(value === "")}>
            <span className="grid aspect-square w-full place-items-center rounded-xl bg-cream text-[0.72rem] text-taupe">AI בוחר</span>
            <span>בלי</span>
          </button>
        )}
        {(models ?? []).map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={value === m.id} disabled={disabled} onClick={() => onChange(m.id)} className={chip(value === m.id)}>
            <span className="aspect-square w-full overflow-hidden rounded-xl bg-cream">{m.face && <img src={`${m.face}?w=640`} alt="" className="h-full w-full object-cover object-top" />}</span>
            <span className="truncate">{m.name}</span>
          </button>
        ))}
        {!models && <span className="text-[0.85rem] text-taupe">טוען…</span>}
      </div>
    </div>
  );
}
