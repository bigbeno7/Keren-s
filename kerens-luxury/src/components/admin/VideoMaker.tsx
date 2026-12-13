"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, Loader2 } from "lucide-react";
import { runAction } from "./useAct";
import { Card, btnPrimary, inputCls } from "./ui";
import { ModelPicker } from "./ModelPicker";
import { studioImage, uploadPhoto } from "./upload";
import { resizeImage } from "./resize";
import { checkVideoAction, startVideoAction } from "@/app/admin/connect-actions";
import type { GenJob } from "@/server/genvideo";
import { cn } from "@/lib/format";

const PHASE: Record<string, string> = { IN_QUEUE: "בתור ב-fal", IN_PROGRESS: "fal מפיק את הסרטון", COMPLETED: "שומר את הסרטון" };
const when = (iso: string) => new Date(iso).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });

/**
 * One button: the garment on the chosen house model (studio, OpenAI), then a short video from it (fal).
 * The result lands in "ממתינים לאישור" below; nothing reaches the site until it is approved.
 */
export function VideoMaker({ itemId, images, houseModel, jobs, ready, modelName }: { itemId: string; images: string[]; houseModel: string; jobs: GenJob[]; ready: boolean; modelName: (id: string) => string }) {
  const router = useRouter();
  const [model, setModel] = useState(houseModel);
  const [photo, setPhoto] = useState(images[0] ?? "");
  const [onModel, setOnModel] = useState(false);
  const [notes, setNotes] = useState("");
  const [seconds, setSeconds] = useState(5);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<GenJob[]>(jobs);
  useEffect(() => setLive(jobs), [jobs]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const running = live.filter((j) => j.status === "running");
  const poll = useCallback(async () => {
    const ids = live.filter((j) => j.status === "running").map((j) => j.id);
    if (!ids.length) return;
    let changed = false;
    const next = await Promise.all(live.map(async (j) => {
      if (j.status !== "running") return j;
      const r = await runAction(() => checkVideoAction(j.id));
      if (!r.ok) return j;
      const nj = r.data as GenJob;
      if (nj.status !== "running") changed = true;
      return nj;
    }));
    setLive(next);
    if (changed) router.refresh();
  }, [live, router]);
  useEffect(() => {
    if (!running.length) return;
    timer.current = setTimeout(() => void poll(), 10000);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [running.length, poll, live]);

  async function make() {
    if (!model || !photo) return;
    setError(null);
    try {
      let start = photo;
      if (!onModel) {
        setStep("1/2 · מפיקה את הפריט על הדוגמנית (כדקה–שתיים)…");
        const others = images.filter((x) => x !== photo).slice(0, 3);
        const out = await studioImage(photo, "ai_model", notes, "", [], "front", others, model);
        setStep("1/2 · שומרת את התמונה…");
        const [full, thumb] = await Promise.all([resizeImage(out.blob as File, 2048, 0.92), resizeImage(out.blob as File, 640, 0.8)]);
        start = await uploadPhoto(full, thumb);
      }
      setStep("2/2 · שולחת ל-fal…");
      const r = await runAction(() => startVideoAction({ itemId, imageSrc: start, modelId: model, notes, seconds, still: !onModel }));
      if (!r.ok) throw new Error(r.error);
      setLive((x) => [r.data as GenJob, ...x]);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "היצירה נכשלה");
    } finally {
      setStep(null);
    }
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <Clapperboard strokeWidth={1.4} className="h-5 w-5" />
        <p className="text-[1rem]">סרטון על דוגמנית</p>
      </div>
      <p className="text-[0.85rem] leading-relaxed text-taupe">
        בוחרים דוגמנית ותמונה של הפריט. קודם נוצרת תמונה של הפריט על הדוגמנית, ממנה נוצר סרטון קצר. התמונה והסרטון מגיעים ל"ממתינים לאישור" ולא עולים לאתר בלי אישור.
      </p>
      {!ready && <p className="rounded-xl bg-[#f3e3c3] px-4 py-3 text-[0.88rem] text-[#6b4a12]">כדי ליצור סרטונים צריך להוסיף ב-Cloudflare את הסוד FAL_KEY (מפתח fal).</p>}
      <ModelPicker value={model} onChange={setModel} disabled={!!step} allowNone={false} />
      <div>
        <p className="mb-1.5 text-[0.9rem] text-mocha">תמונת הפריט</p>
        <div role="radiogroup" aria-label="תמונת הפריט" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {images.map((src) => (
            <button key={src} type="button" role="radio" aria-checked={photo === src} disabled={!!step} onClick={() => setPhoto(src)}
              className={cn("aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-xl border-2", photo === src ? "border-espresso" : "border-transparent")}>
              <img src={`${src}?w=640`} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        <label className="mt-2 flex items-center gap-2 text-[0.88rem]">
          <input type="checkbox" checked={onModel} disabled={!!step} onChange={(e) => setOnModel(e.target.checked)} className="h-5 w-5 accent-espresso" />
          התמונה כבר על הדוגמנית הזו — לדלג על שלב 1
        </label>
      </div>
      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!!step} rows={2} placeholder="הנחיות (לא חובה): תנועה, אווירה, מקום…" className={cn(inputCls, "h-auto py-3")} />
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="אורך">
        {[5, 10].map((s) => (
          <button key={s} type="button" role="radio" aria-checked={seconds === s} disabled={!!step} onClick={() => setSeconds(s)}
            className={cn("h-10 rounded-full border text-[0.88rem]", seconds === s ? "border-espresso bg-espresso text-ivory" : "border-espresso/15")}>{s} שניות</button>
        ))}
      </div>
      <button type="button" onClick={make} disabled={!!step || !model || !photo || !ready} className={cn(btnPrimary, "w-full")}>
        {step ? <Loader2 className="h-5 w-5 animate-spin" /> : <Clapperboard strokeWidth={1.4} className="h-5 w-5" />} יצירת סרטון על הדוגמנית
      </button>
      {step && <p className="text-[0.88rem] text-mocha">{step} — להשאיר את המסך פתוח עד שזה נשלח.</p>}
      {error && <p role="alert" className="rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.9rem] text-[#7a3a24]">{error}</p>}
      {live.length > 0 && (
        <ul className="space-y-1.5 text-[0.85rem]" data-testid="gen-jobs">
          {live.map((j) => (
            <li key={j.id} className="flex items-center gap-2 rounded-lg border border-espresso/8 px-3 py-2">
              {j.status === "running" && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
              <span className="min-w-0 flex-1">
                {when(j.created_at)} · {j.model_id ? modelName(j.model_id) : "—"} ·{" "}
                {j.status === "running" ? `${PHASE[j.phase] ?? "בעבודה"} (2–5 דקות, אפשר לסגור את הדף)` : j.status === "done" ? "מוכן — בממתינים לאישור" : `נכשל: ${j.error}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
