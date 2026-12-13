"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Loader2, X } from "lucide-react";
import { ask } from "./ConfirmSheet";
import { runAction } from "./useAct";
import { Alert } from "./Alert";
import { Card, Chip, btnGhost, btnPrimary, inputCls } from "./ui";
import { makePoster } from "./video";
import { approveAssetAction, rejectAssetAction, setAssetPosterAction, setItemHouseModelAction, setMediaModelAction } from "@/app/admin/connect-actions";
import type { MediaAsset } from "@/server/connect";
import type { ItemVideo } from "@/server/repo";
import { cn } from "@/lib/format";
import { VideoMaker } from "./VideoMaker";
import type { GenJob } from "@/server/genvideo";

type Model = { id: string; name: string; face: string; active: boolean };
type Asset = MediaAsset & { on_site: boolean };

const ORIGIN: Record<string, string> = { chatgpt: "ChatGPT", claude: "Claude", drive: "Google Drive", admin: "ניהול" };
const mb = (b: number) => (b ? `${(b / 1048576).toFixed(b > 10485760 ? 0 : 1)}MB` : "");
const when = (iso: string) => new Date(iso).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });

function ModelSelect({ value, models, onChange, disabled, label = "דוגמנית" }: { value: string; models: Model[]; onChange: (v: string) => void; disabled?: boolean; label?: string }) {
  return (
    <label className="flex items-center gap-2 text-[0.85rem] text-mocha">
      <span className="shrink-0">{label}</span>
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={cn(inputCls, "h-10 min-w-0 flex-1 px-3 text-[0.9rem]")}>
        <option value="">— לא משויכת —</option>
        {models.filter((m) => m.active || m.id === value).map((m) => <option key={m.id} value={m.id}>{m.name} · {m.id}</option>)}
      </select>
    </label>
  );
}

function Media({ a }: { a: Pick<Asset, "kind" | "src" | "poster" | "w" | "h"> }) {
  const style = a.w && a.h ? { aspectRatio: `${a.w} / ${a.h}` } : undefined;
  return a.kind === "video" ? (
    <video src={a.src} poster={a.poster ? `${a.poster}?w=640` : undefined} controls muted loop playsInline preload="metadata" className="max-h-[70vh] w-full bg-cream object-contain" style={style} />
  ) : (
    <img src={a.src} alt="" className="max-h-[70vh] w-full bg-cream object-contain" style={style} />
  );
}

export function MediaPanel({ itemId, houseModel, images, video, assets, models, jobs = [], falReady = false }: { itemId: string; houseModel: string; images: string[]; video: ItemVideo | null; assets: Asset[]; models: Model[]; jobs?: GenJob[]; falReady?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = assets.filter((a) => a.status === "preview");
  const rejected = assets.filter((a) => a.status === "rejected");
  const modelOf = (src: string) => assets.find((a) => a.src === src)?.model_id ?? "";
  const name = (id: string) => models.find((m) => m.id === id)?.name ?? id;

  async function act(key: string, fn: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setBusy(key); setError(null);
    const r = await runAction(fn);
    setBusy(null);
    if (!r.ok) setError(r.error); else router.refresh();
  }

  // Imported videos arrive without a still frame: make it here once (from the stored file), for the gallery.
  useEffect(() => {
    const todo = pending.filter((a) => a.kind === "video" && !a.poster);
    if (!todo.length) return;
    let stop = false;
    (async () => {
      for (const a of todo) {
        if (stop) return;
        try { const p = await makePoster(a.src); await setAssetPosterAction(a.id, p.poster, p.w, p.h); } catch { /* the video still works without it */ }
      }
      if (!stop) router.refresh();
    })();
    return () => { stop = true; };
  }, [pending.map((a) => a.id + a.poster).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5 pb-10">
      {error && <Alert>{error}</Alert>}

      <Card>
        <p className="mb-1 text-[0.95rem]">דוגמנית להפקה הבאה</p>
        <p className="mb-3 text-[0.85rem] text-taupe">ChatGPT ו-Claude יפיקו את התמונות והסרטונים הבאים של הפריט עם הדוגמנית הזאת.</p>
        {models.length ? (
          <ModelSelect value={houseModel} models={models} disabled={!!busy} label="" onChange={(v) => act("hm", () => setItemHouseModelAction(itemId, v))} />
        ) : (
          <a href="/admin/models/new" className="text-[0.9rem] underline">קודם מוסיפים דוגמנית ב-House Models</a>
        )}
      </Card>

      {images.length > 0 && <VideoMaker itemId={itemId} images={images} houseModel={houseModel} jobs={jobs} ready={falReady} modelName={name} />}

      <section>
        <h2 className="mb-2 text-[1.05rem]">ממתינים לאישור {pending.length ? `(${pending.length})` : ""}</h2>
        {!pending.length && <p className="text-[0.9rem] text-taupe">אין מדיה שממתינה. מדיה שמגיעה מ-ChatGPT או מ-Claude נשמרת כאן כתצוגה מקדימה, ולא מופיעה באתר עד שמאשרים.</p>}
        <ul className="space-y-4">
          {pending.map((a) => (
            <li key={a.id}>
              <Card className="overflow-hidden p-0">
                <div className="flex flex-wrap items-center gap-1.5 px-4 py-3">
                  <Chip tone="bg-[#f3e3c3] text-[#6b4a12]">תצוגה מקדימה · לא באתר</Chip>
                  <Chip tone="bg-cream text-mocha">{a.kind === "video" ? "וידאו" : "תמונה"}</Chip>
                  {a.ai_generated === 1 && <Chip tone="bg-cream text-mocha">AI</Chip>}
                  <Chip tone="bg-cream text-mocha">{ORIGIN[a.origin] ?? a.origin}</Chip>
                </div>
                <Media a={a} />
                <div className="space-y-2 px-4 py-3 text-[0.85rem] text-mocha">
                  <ModelSelect value={a.model_id} models={models} disabled={!!busy} onChange={(v) => act(a.id + "m", () => setMediaModelAction(itemId, a.kind, a.src, v))} />
                  <p className="text-taupe">
                    {when(a.created_at)}
                    {a.generator && <> · <bdi dir="ltr">{a.generator}</bdi></>}
                    {a.w > 0 && <> · <bdi dir="ltr">{a.w}×{a.h}</bdi></>}
                    {a.bytes > 0 && <> · <bdi dir="ltr">{mb(a.bytes)}</bdi></>}
                  </p>
                  {a.note && <p className="whitespace-pre-line rounded-lg bg-cream px-3 py-2 text-[0.85rem]"><span className="text-taupe">בקרת איכות: </span>{a.note}</p>}
                </div>
                <div className="grid grid-cols-2 gap-px bg-espresso/8">
                  <a href={`/product/item-${itemId}?media=${a.id}`} target="_blank" rel="noopener" className="flex h-11 items-center justify-center gap-1.5 bg-white text-[0.9rem]"><ExternalLink strokeWidth={1.5} className="h-4 w-4" /> תצוגה בעמוד</a>
                  <button type="button" disabled={!!busy} onClick={async () => { if (await ask("לדחות את המדיה?\nהיא לא תופיע באתר. הקובץ נשמר ביומן.", { ok: "דחייה" })) void act(a.id, () => rejectAssetAction(a.id)); }} className="flex h-11 items-center justify-center gap-1.5 bg-white text-[0.9rem]">
                    <X strokeWidth={1.5} className="h-4 w-4" /> דחייה
                  </button>
                </div>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={async () => {
                    const msg = a.kind === "video" ? (video ? "לפרסם באתר?\nהסרטון יחליף את הסרטון שמוצג עכשיו בפריט." : "לפרסם את הסרטון באתר?\nהוא יופיע בגלריה של הפריט לכל הגולשות.") : "לפרסם את התמונה באתר?\nהיא תתווסף בסוף הגלריה של הפריט (אפשר לשנות סדר בעריכת הפריט).";
                    if (await ask(msg, { ok: "פרסום" })) void act(a.id, () => approveAssetAction(a.id));
                  }}
                  className={cn(btnPrimary, "w-full rounded-none")}
                >
                  {busy === a.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check strokeWidth={1.5} className="h-4 w-4" />} אישור ופרסום באתר
                </button>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-[1.05rem]">באתר עכשיו · שיוך דוגמנית</h2>
        {!images.length && !video && <p className="text-[0.9rem] text-taupe">לפריט עוד אין תמונות באתר.</p>}
        <ul className="grid grid-cols-2 gap-3">
          {video && (
            <li>
              <Card className="overflow-hidden p-0">
                <div className="relative aspect-[4/5] bg-cream">
                  <video src={video.src} poster={video.poster ? `${video.poster}?w=640` : undefined} muted playsInline preload="none" className="h-full w-full object-contain" />
                  <span className="absolute top-2 right-2"><Chip tone="bg-white/90 text-mocha">וידאו</Chip></span>
                </div>
                <div className="p-2"><ModelSelect value={modelOf(video.src)} models={models} disabled={!!busy} onChange={(v) => act("v", () => setMediaModelAction(itemId, "video", video.src, v))} /></div>
              </Card>
            </li>
          )}
          {images.map((src, i) => (
            <li key={src}>
              <Card className="overflow-hidden p-0">
                <div className="relative aspect-[4/5] bg-cream">
                  <img src={src.startsWith("/media/") ? `${src}?w=640` : src} alt="" className="h-full w-full object-cover" />
                  <span className="absolute top-2 right-2"><Chip tone="bg-white/90 text-mocha">{i + 1}</Chip></span>
                </div>
                <div className="p-2"><ModelSelect value={modelOf(src)} models={models} disabled={!!busy} onChange={(v) => act(src, () => setMediaModelAction(itemId, "image", src, v))} /></div>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      {rejected.length > 0 && (
        <details className="rounded-2xl border border-espresso/8 bg-white p-4">
          <summary className="cursor-pointer text-[0.95rem]">נדחו ({rejected.length})</summary>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {rejected.map((a) => (
              <li key={a.id} className="text-[0.75rem] text-taupe">
                <div className="aspect-[4/5] overflow-hidden rounded-lg bg-cream">
                  {a.kind === "video" ? <video src={a.src} muted playsInline preload="none" poster={a.poster ? `${a.poster}?w=640` : undefined} className="h-full w-full object-contain" /> : <img src={`${a.src}?w=640`} alt="" className="h-full w-full object-contain" />}
                </div>
                {ORIGIN[a.origin] ?? a.origin} · {when(a.created_at)}{a.model_id && ` · ${name(a.model_id)}`}
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-center"><a href="/admin/connect" className={cn(btnGhost, "h-10 text-[0.85rem]")}>Media Connect · יומן ייבוא</a></p>
    </div>
  );
}
