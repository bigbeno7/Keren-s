"use client";

import { useState } from "react";
import { Loader2, Sparkles, Share2, Check } from "lucide-react";
import { instagramFrame } from "./compose";
import { resizeImage } from "./resize";
import { uploadPhoto } from "./upload";
import { Card, inputCls, btnPrimary, btnGhost } from "./ui";
import { cn } from "@/lib/format";

type Net = "instagram" | "facebook";
interface Post { network: Net; permalink: string; created_at: string }
const NET_HE: Record<Net, string> = { instagram: "אינסטגרם", facebook: "פייסבוק" };

export function SocialCard({ itemId, images, published, connected, posts }: {
  itemId: string;
  images: string[];
  published: boolean;
  connected: { facebook: boolean; instagram: boolean };
  posts: Post[];
}) {
  const [picked, setPicked] = useState<string[]>(images.slice(0, 3));
  const [caption, setCaption] = useState("");
  const [nets, setNets] = useState<Net[]>((["instagram", "facebook"] as Net[]).filter((n) => connected[n]));
  const [busy, setBusy] = useState<"caption" | "publish" | "share" | null>(null);
  const [step, setStep] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<{ network: Net; ok: boolean; permalink?: string; error?: string }[] | null>(null);
  const [history, setHistory] = useState<Post[]>(posts);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function makeCaption() {
    setBusy("caption"); setError(null);
    try {
      const r = await fetch("/admin/api/social/caption", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itemId }) });
      const j = (await r.json().catch(() => null)) as { caption?: string; error?: string } | null;
      if (!r.ok || !j?.caption) throw new Error(j?.error ?? `קוד ${r.status}`);
      setCaption(j.caption);
    } catch (e) {
      setError(e instanceof Error ? e.message : "כתיבת הטקסט נכשלה");
    } finally { setBusy(null); }
  }

  /** Re-frame the chosen photos to 4:5 and store them (Meta fetches them by URL). */
  async function framed(): Promise<{ paths: string[]; blobs: Blob[] }> {
    const paths: string[] = [], blobs: Blob[] = [];
    for (const [i, src] of picked.entries()) {
      setStep(`מכינה תמונה ${i + 1} מתוך ${picked.length}…`);
      const blob = await instagramFrame(`${src}?w=1600`);
      const thumb = await resizeImage(new File([blob], "t.jpg", { type: "image/jpeg" }), 640, 0.8);
      paths.push(await uploadPhoto(blob, thumb));
      blobs.push(blob);
    }
    return { paths, blobs };
  }

  async function publish() {
    if (!picked.length) return setError("בחרי לפחות תמונה אחת");
    if (!caption.trim()) return setError("כתבי טקסט לפוסט (או לחצי על כתיבה אוטומטית)");
    if (!nets.length) return setError("בחרי איפה לפרסם");
    setBusy("publish"); setError(null); setResults(null);
    try {
      const { paths } = await framed();
      setStep("מפרסמת…");
      const r = await fetch("/admin/api/social/publish", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, images: paths, caption, networks: nets }),
      });
      const j = (await r.json().catch(() => null)) as { results?: typeof results; error?: string } | null;
      if (!r.ok || !j?.results) throw new Error(j?.error ?? `קוד ${r.status}`);
      setResults(j.results);
      const now = new Date().toISOString();
      setHistory((h) => [...j.results!.filter((x) => x.ok).map((x) => ({ network: x.network, permalink: x.permalink ?? "", created_at: now })), ...h]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "הפרסום נכשל");
    } finally { setBusy(null); setStep(""); }
  }

  /** No connection needed: the phone's share sheet (Instagram / Facebook / WhatsApp apps). */
  async function share() {
    setBusy("share"); setError(null);
    try {
      const files: File[] = [];
      for (const [i, src] of picked.entries()) {
        setStep(`מכינה תמונה ${i + 1} מתוך ${picked.length}…`);
        files.push(new File([await instagramFrame(`${src}?w=1600`)], `kerens-${i + 1}.jpg`, { type: "image/jpeg" }));
      }
      if (caption) await navigator.clipboard?.writeText(caption).catch(() => {});
      if (!navigator.canShare?.({ files })) throw new Error("הטלפון לא תומך בשיתוף תמונות מכאן.");
      setStep("");
      await navigator.share({ files, text: caption });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setError(e instanceof Error ? e.message : "השיתוף נכשל");
    } finally { setBusy(null); setStep(""); }
  }

  const none = !connected.facebook && !connected.instagram;

  return (
    <Card className="mt-8 space-y-4">
      <div>
        <h2 className="text-[1.1rem]">פרסום ברשתות</h2>
        {!published && <p className="mt-1 text-[0.8rem] text-[#9a6650]">הפריט עוד לא מפורסם באתר — כדאי לפרסם אותו קודם, כדי שהקישור בפוסט יעבוד.</p>}
      </div>

      <div>
        <p className="mb-2 text-[0.82rem] text-mocha">תמונות לפוסט ({picked.length}) · לפי סדר הבחירה</p>
        <div className="grid grid-cols-4 gap-2">
          {images.map((src) => {
            const i = picked.indexOf(src);
            return (
              <button key={src} type="button" onClick={() => setPicked((p) => toggle(p, src).slice(0, 10))} aria-pressed={i >= 0} className={cn("relative aspect-[4/5] overflow-hidden rounded-lg border-2", i >= 0 ? "border-espresso" : "border-transparent opacity-60")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${src}?w=640`} alt="" className="h-full w-full object-cover" />
                {i >= 0 && <span className="absolute top-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-espresso text-[0.7rem] text-ivory">{i + 1}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[0.82rem] text-mocha">טקסט לפוסט</span>
          <button type="button" onClick={makeCaption} disabled={!!busy} className="inline-flex items-center gap-1.5 text-[0.82rem] text-espresso disabled:opacity-50">
            {busy === "caption" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles strokeWidth={1.4} className="h-4 w-4 text-champagne" />} כתיבה אוטומטית
          </button>
        </div>
        <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={7} maxLength={2200} placeholder="הטקסט שיופיע מתחת לתמונות" className={cn(inputCls, "h-auto py-3 text-[0.9rem] leading-relaxed")} />
      </div>

      {!none && (
        <div className="flex gap-2">
          {(["instagram", "facebook"] as Net[]).map((n) => (
            <button key={n} type="button" disabled={!connected[n]} aria-pressed={nets.includes(n)} onClick={() => setNets((x) => toggle(x, n))}
              className={cn("flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border text-[0.9rem] disabled:opacity-40", nets.includes(n) ? "border-espresso bg-espresso text-ivory" : "border-espresso/15 bg-white")}>
              {nets.includes(n) && <Check className="h-4 w-4" />} {NET_HE[n]}
            </button>
          ))}
        </div>
      )}

      {step && <p className="flex items-center gap-2 text-[0.85rem] text-mocha"><Loader2 className="h-4 w-4 animate-spin" /> {step}</p>}
      {error && <p role="alert" className="rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.88rem] text-[#7a3a24]">{error}</p>}
      {results && (
        <ul className="space-y-1.5">
          {results.map((r) => (
            <li key={r.network} className={cn("rounded-xl px-4 py-3 text-[0.88rem]", r.ok ? "bg-[#e3e9dd] text-[#3d5230]" : "bg-[#f4dcd3] text-[#7a3a24]")}>
              {NET_HE[r.network]}: {r.ok ? <>פורסם ✓ {r.permalink && <a href={r.permalink} target="_blank" rel="noreferrer" className="underline underline-offset-4">לפוסט ↗</a>}</> : r.error}
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-1 gap-2">
        {!none && (
          <button type="button" onClick={publish} disabled={!!busy} className={btnPrimary}>
            {busy === "publish" ? "מפרסמת…" : `פרסום עכשיו ב${nets.map((n) => NET_HE[n]).join(" וב")}`}
          </button>
        )}
        <button type="button" onClick={share} disabled={!!busy} className={btnGhost}>
          <Share2 strokeWidth={1.4} className="h-4 w-4" /> שיתוף ידני מהטלפון
        </button>
        <p className="text-[0.75rem] leading-relaxed text-taupe">
          {none ? "פרסום אוטומטי יעבוד אחרי חיבור אינסטגרם ופייסבוק בהגדרות. בינתיים: " : ""}
          בשיתוף ידני הטקסט מועתק — באינסטגרם מדביקים אותו בכיתוב (לחיצה ארוכה ← הדבקה).
        </p>
      </div>

      {history.length > 0 && (
        <div className="border-t border-espresso/10 pt-3">
          <p className="mb-1.5 text-[0.82rem] text-mocha">פורסם</p>
          <ul className="space-y-1 text-[0.85rem]">
            {history.map((p, i) => (
              <li key={i}>
                {NET_HE[p.network]} · {new Date(p.created_at).toLocaleDateString("he-IL")}
                {p.permalink && <> · <a href={p.permalink} target="_blank" rel="noreferrer" className="underline underline-offset-4">לפוסט ↗</a></>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
