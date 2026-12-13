"use client";

import { useEffect, useState } from "react";
import { Sparkles, Shirt, UserRound, X, Loader2, RotateCcw, Copy, Download, Palette } from "lucide-react";
import { studioImage, uploadPhoto, type Editorial } from "./upload";
import { composeStudio, dataUrlToBlob, matchColour } from "./compose";
import { resizeImage, frameImage } from "./resize";
import { VoiceNotes } from "./VoiceNotes";
import { ModelPicker } from "./ModelPicker";
import { btnPrimary, btnGhost } from "./ui";
import { cn } from "@/lib/format";

type Mode = "clean" | "ai_studio" | "ai_model" | "match";
type View = "front" | "back" | "side" | "detail";
const VIEWS: { id: View; he: string }[] = [
  { id: "front", he: "חזית" },
  { id: "back", he: "גב" },
  { id: "side", he: "צד" },
  { id: "detail", he: "פרט מקרוב" },
];

const MODES: { id: Mode; icon: typeof Sparkles; title: string; text: string; time: string }[] = [
  { id: "clean", icon: Sparkles, title: "רקע סטודיו", text: "מוריד את הרקע ומעמיד את הפריט על רקע שמנת של האתר. הפריט נשאר בדיוק כמו בצילום. הכי טוב כשהפריט תלוי בלי ידיים בתמונה.", time: "חינם · כמה שניות" },
  { id: "ai_studio", icon: Shirt, title: "סטודיו AI", text: "מסיר ידיים, קולב ורקע, מיישר ומאיר — כמו צילום סטודיו מקצועי על בובה שקופה.", time: "OpenAI · כחצי דקה" },
  { id: "ai_model", icon: UserRound, title: "הפקת אופנה על דוגמנית", text: "מנהל קריאייטיב AI מנתח את הפריט, בוחר דוגמנית, סטיילינג וסצנה שמתאימים לאופי שלו — ומסביר את הלוק. בלבוש צנוע. הדמיה בלבד — כדאי להשאיר גם תמונה אמיתית.", time: "OpenAI · כדקה" },
];

export type StudioState = "idle" | "busy" | "ready" | "error";

/** Full-screen studio. While an AI image is being made, Keren can minimise it (`hidden`) and keep editing the item;
 *  the request keeps running because the component stays mounted. */
export function StudioSheet({ src, refs = [], facts, info, notes, onNotes, onDone, onClose, hidden = false, onMinimize, onState, defaultModel = "" }: { src: string; refs?: string[]; facts?: () => string; info?: string[]; notes: string; onNotes: (v: string) => void; onDone: (path: string, replace: boolean) => void; onClose: () => void; hidden?: boolean; onMinimize?: () => void; onState?: (s: StudioState) => void; defaultModel?: string }) {
  const [model, setModel] = useState(defaultModel);
  const [mode, setMode] = useState<Mode | null>(null);
  const [view, setView] = useState<View>("front");
  const [busy, setBusy] = useState<"make" | "save" | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [showOrig, setShowOrig] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editorial, setEditorial] = useState<Editorial | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => () => { if (result?.startsWith("blob:")) URL.revokeObjectURL(result); }, [result]);
  useEffect(() => {
    if (hidden) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [hidden]);
  const state: StudioState = busy === "make" ? "busy" : result ? "ready" : error ? "error" : "idle";
  useEffect(() => { onState?.(state); }, [state, onState]);

  async function make(m: Mode) {
    setMode(m);
    setError(null);
    setResult(null);
    setEditorial(null);
    setBusy("make");
    try {
      const out = await studioImage(src, m, m === "clean" ? "" : notes, m === "clean" ? "" : facts?.() ?? "", m === "ai_model" ? info ?? [] : [], view, m === "clean" ? [] : refs, m === "ai_model" ? model : "");
      setEditorial(out.editorial);
      const img = out.blob;
      let blob = img;
      if (m === "clean") {
        const u = URL.createObjectURL(img);
        try { blob = await composeStudio(u); } finally { URL.revokeObjectURL(u); }
      }
      setResult(URL.createObjectURL(blob));
    } catch (e) {
      setError(e instanceof Error ? e.message : "משהו השתבש");
    } finally {
      setBusy(null);
    }
  }

  /** Free, deterministic: shift this photo's garment colour to match another photo of the same item. */
  async function matchTo(ref: string) {
    setMode("match");
    setError(null);
    setResult(null);
    setEditorial(null);
    setBusy("make");
    const urls: string[] = [];
    try {
      const [a, b] = await Promise.all([studioImage(src, "clean"), studioImage(ref, "clean")]);
      urls.push(URL.createObjectURL(a.blob), URL.createObjectURL(b.blob));
      setResult(URL.createObjectURL(await matchColour(urls[0], urls[1])));
    } catch (e) {
      setError(e instanceof Error ? e.message : "התאמת הצבע לא הצליחה");
    } finally {
      urls.forEach((u) => URL.revokeObjectURL(u));
      setBusy(null);
    }
  }

  /** Save to the phone: the share sheet ("Save Image" → Photos) where supported, else a download. */
  async function saveToPhone() {
    if (!result) return;
    setError(null);
    const blob = await dataUrlToBlob(result);
    const file = new File([blob], `kerens-${mode ?? "studio"}-${new Date().toISOString().slice(0, 10)}.jpg`, { type: blob.type || "image/jpeg" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  async function save(replace: boolean) {
    if (!result) return;
    setBusy("save");
    setError(null);
    try {
      const file = new File([await dataUrlToBlob(result)], "studio.jpg", { type: "image/jpeg" });
      const full = await frameImage(file, 1600, 0.9);
      const thumb = await resizeImage(new File([full], "t.jpg", { type: "image/jpeg" }), 640, 0.8);
      onDone(await uploadPhoto(full, thumb), replace);
    } catch (e) {
      setError(e instanceof Error ? e.message : "השמירה נכשלה");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="צילום סטודיו" className={cn("fixed inset-0 z-50 flex-col bg-ivory", hidden ? "hidden" : "flex")}>
      <div className="flex items-center justify-between border-b border-espresso/10 px-4 py-3">
        <p className="display text-[1.3rem]">צילום סטודיו</p>
        <button type="button" onClick={onClose} aria-label="סגירה" className="grid h-10 w-10 place-items-center rounded-full active:bg-cream">
          <X strokeWidth={1.5} className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className={cn("relative mx-auto aspect-[4/5] w-full overflow-hidden rounded-2xl bg-cream transition-all", result || busy ? "max-w-sm" : "max-w-[13rem]")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={result && !showOrig ? result : `${src}?w=1600`} alt="" className="h-full w-full object-contain" />
          {busy === "make" && (
            <div className="absolute inset-0 grid place-items-center bg-ivory/70 text-center">
              <div>
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-mocha" />
                <p className="mt-3 text-[0.9rem] text-mocha">{mode === "clean" ? "מורידה רקע…" : mode === "match" ? "מתאימה את הצבע…" : mode === "ai_model" ? "מנתחת את הפריט ומפיקה את הצילום. זה לוקח כדקה–שתיים…" : "יוצרת תמונה, זה לוקח כחצי דקה…"}</p>
                {mode !== "clean" && mode !== "match" && onMinimize && (
                  <button type="button" onClick={onMinimize} className={cn(btnGhost, "mt-4 bg-white")}>
                    להמשיך לעבוד על הפריט בינתיים
                  </button>
                )}
              </div>
            </div>
          )}
          {result && (
            <button
              type="button"
              onPointerDown={() => setShowOrig(true)}
              onPointerUp={() => setShowOrig(false)}
              onPointerLeave={() => setShowOrig(false)}
              className="absolute bottom-2 left-2 rounded-full bg-white/90 px-3 py-1.5 text-[0.82rem] text-espresso"
            >
              {showOrig ? "המקור" : "לחיצה ארוכה: המקור"}
            </button>
          )}
        </div>

        {result && editorial && (
          <section aria-label="הסבר הלוק" className="mx-auto mt-4 max-w-sm space-y-3 rounded-2xl bg-white p-4 text-[0.95rem] leading-relaxed text-mocha">
            {([["שם הסגנון", editorial.style], ["ההשראה", editorial.inspiration], ["הסטיילינג", editorial.styling], ["מה הלוק משדר", editorial.message]] as const).map(([k, v], i) => (
              <p key={k}><span className="text-espresso">{i + 1}. {k}:</span> {v}</p>
            ))}
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(`שם הסגנון: ${editorial.style}\nההשראה: ${editorial.inspiration}\nהסטיילינג: ${editorial.styling}\nמה הלוק משדר: ${editorial.message}`).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 text-[0.88rem] text-espresso"
            >
              <Copy strokeWidth={1.5} className="h-3.5 w-3.5" /> {copied ? "הועתק" : "העתקת ההסבר"}
            </button>
          </section>
        )}

        {error && <p role="alert" className="mx-auto mt-4 max-w-sm rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.9rem] text-[#7a3a24]">{error}</p>}

        {!result && (
          <div className="mx-auto mt-5 max-w-sm space-y-2.5">
            <div className="rounded-2xl border border-espresso/10 bg-white p-4">
              <p className="text-[0.95rem] text-espresso">מה רואים בתמונה?</p>
              <p className="mt-0.5 text-[0.85rem] text-taupe">כדי שה-AI ישמור על הצד הזה ולא יהפוך אותו לחזית.</p>
              <div role="radiogroup" aria-label="צד הפריט בתמונה" className="mt-3 grid grid-cols-4 gap-1.5">
                {VIEWS.map((v) => (
                  <button key={v.id} type="button" role="radio" aria-checked={view === v.id} disabled={!!busy} onClick={() => setView(v.id)}
                    className={cn("h-10 rounded-full border text-[0.88rem] transition-colors", view === v.id ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 text-espresso active:bg-cream")}>
                    {v.he}
                  </button>
                ))}
              </div>
            </div>
            <ModelPicker value={model} onChange={setModel} disabled={!!busy} />
            <VoiceNotes value={notes} onChange={onNotes} disabled={!!busy} />
            <p className="px-1 pt-2 text-[0.85rem] text-taupe">ההנחיות חלות על סטודיו AI ועל הפקת האופנה. בלי הנחיות — ה-AI בוחר הכול לבד.</p>
            {MODES.map(({ id, icon: Icon, title, text, time }) => (
              <button
                key={id}
                type="button"
                disabled={!!busy}
                onClick={() => make(id)}
                className={cn("flex w-full items-start gap-3 rounded-2xl border bg-white p-4 text-right transition-colors disabled:opacity-50", mode === id ? "border-espresso" : "border-espresso/10 active:bg-cream")}
              >
                <Icon strokeWidth={1.3} className="mt-0.5 h-6 w-6 shrink-0 text-champagne" />
                <span>
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[1rem] text-espresso">{title}</span>
                    <span className="text-[0.8rem] text-taupe">{time}</span>
                  </span>
                  <span className="mt-1 block text-[0.9rem] leading-relaxed text-mocha">{text}</span>
                </span>
              </button>
            ))}
            {refs.length > 0 && (
              <div className={cn("rounded-2xl border bg-white p-4", mode === "match" ? "border-espresso" : "border-espresso/10")}>
                <div className="flex items-start gap-3">
                  <Palette strokeWidth={1.3} className="mt-0.5 h-6 w-6 shrink-0 text-champagne" />
                  <span>
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-[1rem] text-espresso">התאמת צבע לתמונה אחרת</span>
                      <span className="text-[0.8rem] text-taupe">חינם · כמה שניות</span>
                    </span>
                    <span className="mt-1 block text-[0.9rem] leading-relaxed text-mocha">כשתמונות של אותו פריט יצאו בגוונים שונים: בוחרים את התמונה שהצבע בה נכון, והצבע בתמונה הזאת מותאם אליה בדיוק. הגזרה והפרטים לא משתנים.</span>
                  </span>
                </div>
                <div className="mt-3 flex gap-2">
                  {refs.map((r) => (
                    <button key={r} type="button" disabled={!!busy} onClick={() => matchTo(r)} aria-label="התאמה לצבע של התמונה הזאת" className="aspect-[4/5] w-16 overflow-hidden rounded-lg border border-espresso/15 bg-cream disabled:opacity-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${r}?w=640`} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {result && (
        <div className="space-y-2 border-t border-espresso/10 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {mode === "ai_model" && <p className="text-center text-[0.82rem] text-taupe">בדקי שהפריט נראה נאמן למקור לפני שמפרסמים.</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!!busy} onClick={() => save(true)} className={btnPrimary}>
              {busy === "save" ? "שומרת…" : "להחליף את המקור"}
            </button>
            <button type="button" disabled={!!busy} onClick={() => save(false)} className={btnGhost}>להוסיף כתמונה</button>
          </div>
          <button type="button" disabled={!!busy} onClick={saveToPhone} className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-espresso/15 bg-white py-2.5 text-[0.9rem] text-espresso">
            <Download strokeWidth={1.5} className="h-4 w-4" /> שמירה בטלפון
          </button>
          <button type="button" disabled={!!busy} onClick={() => { setResult(null); setError(null); setEditorial(null); }} className="flex w-full items-center justify-center gap-1.5 py-2 text-[0.95rem] text-mocha">
            <RotateCcw strokeWidth={1.5} className="h-4 w-4" /> לנסות סגנון אחר / שוב
          </button>
        </div>
      )}
    </div>
  );
}
