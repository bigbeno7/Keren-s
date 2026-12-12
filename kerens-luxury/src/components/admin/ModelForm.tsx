"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Alert } from "./Alert";
import { runAction } from "./useAct";
import { Card, Field, btnGhost, btnPrimary, inputCls } from "./ui";
import { resizeImage } from "./resize";
import { uploadPhoto } from "./upload";
import { saveModelAction } from "@/app/admin/connect-actions";
import type { HouseModel } from "@/server/connect";
import { cn } from "@/lib/format";

/** Reference photos are kept large (2048px): they are what the AI copies the face and body from. */
async function upload(f: File) {
  const [full, thumb] = await Promise.all([resizeImage(f, 2048, 0.92), resizeImage(f, 640, 0.8)]);
  return uploadPhoto(full, thumb);
}

function Slot({ label, hint, src, onPick, onClear, busy }: { label: string; hint: string; src: string; onPick: (f: File) => void; onClear: () => void; busy: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <p className="mb-1 text-[0.9rem] text-mocha">{label}</p>
      <button type="button" onClick={() => input.current?.click()} disabled={busy} className="relative block aspect-[4/5] w-full overflow-hidden rounded-xl border border-dashed border-espresso/20 bg-cream">
        {src ? <img src={`${src}?w=640`} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full flex-col items-center justify-center gap-1 text-[0.85rem] text-taupe">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus strokeWidth={1.4} className="h-6 w-6" />}{hint}</span>}
      </button>
      {src && <button type="button" onClick={onClear} className="mt-1 text-[0.82rem] text-taupe underline">הסרה</button>}
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ""; }} />
    </div>
  );
}

export function ModelForm({ model }: { model?: HouseModel }) {
  const router = useRouter();
  const [name, setName] = useState(model?.name ?? "");
  const [notes, setNotes] = useState(model?.notes ?? "");
  const [face, setFace] = useState(model?.face ?? "");
  const [body, setBody] = useState(model?.body ?? "");
  const [refs, setRefs] = useState<string[]>(model?.refs ?? []);
  const [active, setActive] = useState(model?.active ?? true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const more = useRef<HTMLInputElement>(null);

  const pick = (slot: string, set: (s: string) => void) => async (f: File) => {
    setBusy(slot); setError(null);
    try { set(await upload(f)); } catch (e) { setError(e instanceof Error ? e.message : "שגיאה בהעלאה"); } finally { setBusy(null); }
  };
  async function addRefs(files: FileList | null) {
    if (!files?.length) return;
    setBusy("refs"); setError(null);
    try { for (const f of Array.from(files)) { const p = await upload(f); setRefs((r) => [...r, p]); } }
    catch (e) { setError(e instanceof Error ? e.message : "שגיאה בהעלאה"); } finally { setBusy(null); }
  }
  async function save() {
    setSaving(true); setError(null);
    const r = await runAction(() => saveModelAction(model?.id ?? null, { name, notes, face, body, refs, active }));
    setSaving(false);
    if (!r.ok) { setError(r.error); return; }
    router.push("/admin/models");
    router.refresh();
  }

  return (
    <div className="space-y-4 pb-28">
      <Card className="space-y-4">
        <Field label="שם הדוגמנית"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="למשל: Noa" /></Field>
        {model && <p className="text-[0.85rem] text-taupe">מזהה קבוע: <bdi dir="ltr">{model.id}</bdi></p>}
        <Field label="תיאור ורפרנס" hint="מראה, גובה, מידה, שיער, סגנון הצילום — מה שצריך כדי שכל הפקה תיראה כמו אותה דוגמנית.">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} className={cn(inputCls, "h-auto py-3")} />
        </Field>
        <label className="flex items-center gap-2 text-[0.92rem]"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-espresso" /> פעילה (מופיעה לבחירה בהפקות חדשות)</label>
      </Card>
      <Card>
        <div className="grid grid-cols-2 gap-3">
          <Slot label="תמונת פנים" hint="פנים, חזית" src={face} busy={busy === "face"} onPick={pick("face", setFace)} onClear={() => setFace("")} />
          <Slot label="גוף מלא" hint="עמידה, מכף רגל ועד ראש" src={body} busy={busy === "body"} onPick={pick("body", setBody)} onClear={() => setBody("")} />
        </div>
      </Card>
      <Card>
        <p className="mb-1 text-[0.95rem]">תמונות רפרנס נוספות</p>
        <p className="mb-3 text-[0.85rem] text-taupe">זוויות נוספות: פרופיל, חצי גוף, מאחור, הליכה.</p>
        {refs.length > 0 && (
          <ul className="mb-3 grid grid-cols-3 gap-2">
            {refs.map((r) => (
              <li key={r} className="relative aspect-[4/5] overflow-hidden rounded-lg bg-cream">
                <img src={`${r}?w=640`} alt="" className="h-full w-full object-cover" />
                <button type="button" onClick={() => setRefs((x) => x.filter((y) => y !== r))} aria-label="הסרה" className="absolute bottom-1 left-1 grid h-8 w-8 place-items-center rounded-full bg-white/90"><Trash2 strokeWidth={1.5} className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => more.current?.click()} disabled={!!busy} className={cn(btnGhost, "w-full")}>
          {busy === "refs" ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus strokeWidth={1.4} className="h-5 w-5" />} הוספת תמונות
        </button>
        <input ref={more} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void addRefs(e.target.files); e.target.value = ""; }} />
      </Card>
      {error && <Alert>{error}</Alert>}
      <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 border-t border-espresso/8 bg-ivory/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
        <button type="button" onClick={save} disabled={saving || !!busy || !name.trim()} className={cn(btnPrimary, "w-full")}>{saving ? "שומרת…" : "שמירה"}</button>
      </div>
    </div>
  );
}
