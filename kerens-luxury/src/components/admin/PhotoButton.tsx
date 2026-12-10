"use client";

import { runAction } from "./useAct";
import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { addRentalPhotoAction } from "@/app/admin/rental-actions";
import { resizeImage } from "./resize";
import { uploadPhoto } from "./upload";
import { cn } from "@/lib/format";

/** "צילום מצב": photo of a piece at handover or return, kept with the rental for good. */
export function PhotoButton({ rentalId, itemId, stage, count = 0 }: { rentalId: string; itemId: string; stage: "pickup" | "return"; count?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(0);
  // The server count catches up after each upload (page refresh); never count a photo twice.
  const [base] = useState(count);
  const [error, setError] = useState<string | null>(null);
  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const f of Array.from(files).slice(0, 6)) {
        const full = await resizeImage(f, 1600, 0.85);
        const thumb = await resizeImage(f, 640, 0.8);
        const path = await uploadPhoto(full, thumb);
        const r = await runAction(() => addRentalPhotoAction(rentalId, itemId, stage, path));
        if (!r.ok) throw new Error(r.error);
        setAdded((n) => n + 1);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "התמונה לא נשמרה");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  const n = Math.max(count, base + added);
  return (
    <span className="inline-flex flex-col">
      <button type="button" disabled={busy} onClick={() => input.current?.click()}
        className={cn("inline-flex h-11 items-center gap-1.5 rounded-full border border-espresso/15 bg-white px-3.5 text-[0.88rem] disabled:opacity-50")}>
        <Camera className="h-4 w-4" strokeWidth={1.4} /> {busy ? "מעלה…" : n ? `צילום מצב (${n})` : "צילום מצב"}
      </button>
      <input ref={input} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => add(e.target.files)} />
      {error && <span className="mt-1 text-[0.8rem] text-[#7a3a24]">{error}</span>}
    </span>
  );
}
