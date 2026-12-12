"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Video, ImagePlus, Link2, Loader2, Trash2, Eye, EyeOff, ExternalLink } from "lucide-react";
import { ask } from "./ConfirmSheet";
import { runAction } from "./useAct";
import { Alert } from "./Alert";
import { btnGhost, btnPrimary, inputCls, Card } from "./ui";
import { uploadItemVideo, importItemVideo } from "./video";
import { setItemVideoAction, publishItemVideoAction } from "@/app/admin/actions";
import type { ItemVideo } from "@/server/repo";
import { cn } from "@/lib/format";

type Job = { stage: "load" | "compress" | "upload" | "import"; ratio: number };

/**
 * The item's video. Saved right away (not with the form). A new video is a preview only: it shows on
 * the site after "פרסום באתר". The preview link opens the item page with the video, for the admin only.
 */
export function ItemVideoCard({ itemId, video }: { itemId?: string; video: ItemVideo | null }) {
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  async function save(make: () => Promise<Omit<ItemVideo, "published">>, stage: Job["stage"]) {
    if (!itemId) return;
    setError(null);
    setJob({ stage, ratio: 0 });
    try {
      const v = await make();
      const r = await runAction(() => setItemVideoAction(itemId, v));
      if (!r.ok) throw new Error(r.error);
      setUrl("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "שגיאה בהעלאת הסרטון");
    } finally {
      setJob(null);
    }
  }

  const fromFile = (files: FileList | null) => {
    const f = files?.[0];
    if (f) void save(() => uploadItemVideo(f, (stage, ratio) => setJob({ stage, ratio })), "load");
  };
  const fromLink = () => {
    const u = url.trim();
    if (!/^https?:\/\/\S+$/i.test(u)) { setError("צריך קישור מלא לקובץ הווידאו (מתחיל ב-https://)."); return; }
    void save(() => importItemVideo(u, (_, ratio) => setJob({ stage: "import", ratio })), "import");
  };

  async function run(fn: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setBusy(true);
    setError(null);
    const r = await runAction(fn);
    setBusy(false);
    if (!r.ok) setError(r.error);
    else router.refresh();
  }

  const working = !!job || busy;
  const label = job
    ? job.stage === "load" ? "פותחת את הסרטון…"
      : job.stage === "compress" ? `מכווצת את הסרטון… ${Math.round(job.ratio * 100)}%`
      : job.stage === "import" ? "מורידה את הסרטון מהקישור ושומרת אצלנו…"
      : `מעלה… ${Math.round(job.ratio * 100)}%`
    : "";

  return (
    <Card>
      <div className="mb-3 flex items-start gap-2">
        <Video strokeWidth={1.4} className="mt-0.5 h-5 w-5 shrink-0 text-champagne" />
        <div>
          <p className="text-[0.95rem] text-espresso">וידאו של הפריט · לא חובה</p>
          <p className="mt-0.5 text-[0.85rem] leading-relaxed text-taupe">
            סרטון קצר (MP4) שמוצג בגלריית הפריט, בלופ ובלי קול. סרטון חדש נשמר כתצוגה מקדימה ומופיע באתר רק אחרי “פרסום באתר”.
          </p>
        </div>
      </div>

      {!itemId ? (
        <p className="rounded-xl bg-cream px-4 py-3 text-[0.9rem] text-mocha">שמרי את הפריט קודם, ואז אפשר להוסיף לו סרטון.</p>
      ) : (
        <>
          {video && !job && (
            <div className="mb-3 overflow-hidden rounded-xl border border-espresso/8 bg-cream">
              <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                <span className={cn("rounded-full px-3 py-1 text-[0.8rem]", video.published ? "bg-[#e3e9dd] text-[#3d5230]" : "bg-[#f3e3c3] text-[#6b4a12]")}>
                  {video.published ? "מוצג באתר" : "תצוגה מקדימה · לא מוצג באתר"}
                </span>
                {video.w > 0 && <span className="text-[0.8rem] text-taupe" dir="ltr">{video.w}×{video.h}</span>}
              </div>
              <video
                src={video.src}
                poster={video.poster ? `${video.poster}?w=640` : undefined}
                controls
                playsInline
                muted
                loop
                preload="metadata"
                className="max-h-[70vh] w-full bg-cream object-contain"
                style={video.w && video.h ? { aspectRatio: `${video.w} / ${video.h}` } : undefined}
              />
              <div className="grid grid-cols-2 gap-px bg-espresso/8">
                <a href={`/product/item-${itemId}?preview=1`} target="_blank" rel="noopener" className="flex h-11 items-center justify-center gap-1.5 bg-white text-[0.9rem]">
                  <ExternalLink strokeWidth={1.5} className="h-4 w-4" /> תצוגה מקדימה בעמוד
                </a>
                <button type="button" disabled={working} onClick={async () => { if (await ask("להסיר את הסרטון מהפריט?", { ok: "הסרה" })) void run(() => setItemVideoAction(itemId, null)); }} className="flex h-11 items-center justify-center gap-1.5 bg-white text-[0.9rem]">
                  <Trash2 strokeWidth={1.5} className="h-4 w-4" /> הסרה
                </button>
              </div>
              <button
                type="button"
                disabled={working}
                onClick={async () => {
                  if (video.published) { if (await ask("להסתיר את הסרטון מהאתר?\nהוא יישאר כאן כתצוגה מקדימה.", { ok: "הסתרה" })) void run(() => publishItemVideoAction(itemId, false)); }
                  else if (await ask("לפרסם את הסרטון באתר?\nהוא יופיע בגלריה של הפריט לכל הגולשות.", { ok: "פרסום" })) void run(() => publishItemVideoAction(itemId, true));
                }}
                className={cn(video.published ? btnGhost : btnPrimary, "w-full rounded-none")}
              >
                {video.published ? <><EyeOff strokeWidth={1.5} className="h-4 w-4" /> הסתרה מהאתר</> : <><Eye strokeWidth={1.5} className="h-4 w-4" /> פרסום באתר</>}
              </button>
            </div>
          )}

          {job && (
            <div className="mb-3 rounded-xl bg-cream p-4 text-[0.9rem] text-mocha" role="status">
              <div className="flex items-center gap-2"><Loader2 className="h-5 w-5 animate-spin text-taupe" /> {label}</div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full bg-espresso transition-[width]" style={{ width: `${Math.round(job.ratio * 100)}%` }} /></div>
              {job.stage !== "import" && <p className="mt-2 text-[0.8rem] text-taupe">להשאיר את המסך פתוח עד שזה נגמר.</p>}
            </div>
          )}
          {error && <Alert>{error}</Alert>}

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => camera.current?.click()} disabled={working} className={btnGhost}>
              <Video strokeWidth={1.4} className="h-5 w-5" /> {video ? "צילום חדש" : "צילום סרטון"}
            </button>
            <button type="button" onClick={() => gallery.current?.click()} disabled={working} className={btnGhost}>
              <ImagePlus strokeWidth={1.4} className="h-5 w-5" /> קובץ MP4
            </button>
          </div>
          <div className="mt-3">
            <label className="mb-1.5 block text-[0.85rem] text-taupe" htmlFor="video-url">או ייבוא מקישור (למשל סרטון מ-ChatGPT)</label>
            <div className="flex gap-2">
              <input id="video-url" dir="ltr" inputMode="url" placeholder="https://…/video.mp4" value={url} onChange={(e) => setUrl(e.target.value)} disabled={working} className={cn(inputCls, "min-w-0 flex-1 text-left")} />
              <button type="button" onClick={fromLink} disabled={working || !url.trim()} className={cn(btnGhost, "shrink-0 px-4")}>
                <Link2 strokeWidth={1.4} className="h-5 w-5" /> ייבוא
              </button>
            </div>
          </div>
          {video && <p className="mt-2 text-[0.8rem] text-taupe">סרטון חדש מחליף את הקיים ומתחיל שוב כתצוגה מקדימה.</p>}
          <input ref={camera} type="file" accept="video/*" capture="environment" className="hidden" onChange={(e) => { fromFile(e.target.files); e.target.value = ""; }} />
          <input ref={gallery} type="file" accept="video/mp4,video/*" className="hidden" onChange={(e) => { fromFile(e.target.files); e.target.value = ""; }} />
        </>
      )}
    </Card>
  );
}
