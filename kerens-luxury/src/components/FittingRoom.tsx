"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { Camera, Check, ImageIcon, MessageCircle, Share2, Sparkles } from "lucide-react";
import { joinAction, generateAction, detailsAction, leaveAction } from "@/app/(site)/fitting-room/actions";
import { resizeImage } from "@/components/admin/resize";
import { fitCheck, SIZE_OPTIONS, type FitVerdict } from "@/lib/size";
import { whatsappLink } from "@/lib/rental";
import { brand } from "@/config/brand";
import { cn } from "@/lib/format";

export interface RoomItem { id: string; code: string; name: string; image: string; size: string; slug: string }
interface Me { first: string; height: number; size: string; hasPhoto: boolean }
interface Result { id: string; items: string[]; at: string }

const field = "h-14 w-full border-b border-espresso/25 bg-transparent transition-colors focus:border-espresso focus:outline-none";
const tone: Record<FitVerdict, string> = {
  match: "bg-[#e3e9dd] text-[#3d5230]",
  bigger: "bg-[#f3e3c3] text-[#6b4a12]",
  smaller: "bg-[#f3e3c3] text-[#6b4a12]",
  far: "bg-[#f4dcd3] text-[#7a3a24]",
  unknown: "bg-linen text-mocha",
};

/** An image she can look at and share, but not long-press to save (a background, not an <img>). */
function Protected({ src, label, className }: { src: string; label: string; className?: string }) {
  return (
    <div
      role="img"
      aria-label={label}
      onContextMenu={(e) => e.preventDefault()}
      className={cn("select-none bg-cover bg-center [-webkit-touch-callout:none]", className)}
      style={{ backgroundImage: `url(${src})` }}
    />
  );
}

export function FittingRoom({ open, perUser, keepDays, maxPieces, items, preselect, me, remaining, results }: {
  open: boolean; perUser: number; keepDays: number; maxPieces: number; items: RoomItem[]; preselect?: string;
  me: Me | null; remaining: number; results: Result[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="pt-[calc(64px+34px)] md:pt-[calc(76px+34px)]">
      <section className="px-6 pt-12 pb-20 md:pt-20 md:pb-28">
        <div className="mx-auto max-w-3xl">
          <p className="eyebrow text-taupe" dir="ltr" style={{ textAlign: "right" }}>Virtual fitting room</p>
          <h1 className="display mt-4 text-[2.6rem] md:text-[3.6rem]">תא המדידה</h1>
          {!open ? (
            <p className="mt-4 max-w-lg text-[1.02rem] leading-[1.9] text-mocha">
              תא המדידה הווירטואלי ייפתח בקרוב. בינתיים אפשר <Link href="/fitting" className="link-luxe">לקבוע מדידה אמיתית בשואורום</Link>.
            </p>
          ) : !me ? (
            <Join perUser={perUser} keepDays={keepDays} pending={pending} error={error} onSubmit={(v) => {
              setError(null);
              start(async () => {
                const r = await joinAction(v);
                if (!r.ok) { setError(r.error); return; }
                router.refresh();
              });
            }} />
          ) : (
            <Room me={me} items={items} preselect={preselect} remaining={remaining} perUser={perUser} maxPieces={maxPieces} results={results} keepDays={keepDays} />
          )}
        </div>
      </section>
    </div>
  );
}

function Join({ perUser, keepDays, pending, error, onSubmit }: {
  perUser: number; keepDays: number; pending: boolean; error: string | null;
  onSubmit: (v: { name: string; phone: string; height: string; size: string; consent: boolean; marketing: boolean; website: string }) => void;
}) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const g = (k: string) => String(f.get(k) ?? "").trim();
        onSubmit({ name: g("name"), phone: g("phone"), height: g("height"), size: g("size"), consent: f.get("consent") === "1", marketing: f.get("marketing") === "1", website: g("website") });
      }}
    >
      <p className="mt-4 max-w-lg text-[1.02rem] leading-[1.9] text-mocha">
        מעלות תמונה שלך, בוחרות פריט אחד או שניים, וה־AI מלביש אותך — כדי לראות איך זה נראה עלייך לפני שמגיעות למדידה.
        כל אחת יכולה ליצור עד {perUser} הדמיות.
      </p>
      <div className="mt-10 grid gap-x-8 gap-y-6 md:grid-cols-2">
        <label className="block"><span className="text-[0.85rem] text-taupe">שם *</span><input name="name" autoComplete="name" className={field} /></label>
        <label className="block"><span className="text-[0.85rem] text-taupe">טלפון *</span><input name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" className={cn(field, "text-right")} /></label>
        <label className="block"><span className="text-[0.85rem] text-taupe">גובה (ס״מ) *</span><input name="height" inputMode="numeric" placeholder="165" dir="ltr" className={cn(field, "text-right placeholder:text-taupe/50")} /></label>
        <label className="block">
          <span className="text-[0.85rem] text-taupe">המידה שאת לובשת בדרך כלל *</span>
          <select name="size" defaultValue="" className={cn(field, "appearance-none")}>
            <option value="" disabled>בחרי</option>
            {SIZE_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <label className="flex items-start gap-3 md:col-span-2">
          <input type="checkbox" name="consent" value="1" className="mt-1.5 h-5 w-5 accent-[#2a1d15]" />
          <span className="text-[0.9rem] leading-[1.8] text-mocha">
            התמונה שאעלה היא שלי, ואני בת 18 ומעלה. אני מסכימה שהתמונה תישלח לעיבוד AI, ושהתמונה וההדמיות יישמרו {keepDays} יום — רק לצורך תא המדידה — ואז יימחקו. ההדמיה היא המחשה בלבד ואינה מבטיחה התאמה.
          </span>
        </label>
        <label className="flex items-start gap-3 md:col-span-2">
          <input type="checkbox" name="marketing" value="1" className="mt-1.5 h-5 w-5 accent-[#2a1d15]" />
          <span className="text-[0.9rem] leading-[1.8] text-mocha">אשמח לקבל מקרן עדכונים על פריטים חדשים (לא חובה)</span>
        </label>
      </div>
      {error && <p className="mt-6 text-[0.92rem] text-[#7a3a24]" role="alert">{error}</p>}
      <button type="submit" disabled={pending} className="btn-primary mt-8 w-full md:w-auto">{pending ? "רגע…" : "כניסה לתא המדידה"}</button>
    </form>
  );
}

function Room({ me, items, preselect, remaining, perUser, maxPieces, results, keepDays }: {
  me: Me; items: RoomItem[]; preselect?: string; remaining: number; perUser: number; maxPieces: number; results: Result[]; keepDays: number;
}) {
  const router = useRouter();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [photoV, setPhotoV] = useState(me.hasPhoto ? 1 : 0);
  const [uploading, setUploading] = useState(false);
  const [chosen, setChosen] = useState<string[]>(preselect && items.some((i) => i.id === preselect) ? [preselect] : []);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(remaining);
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const byId = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items]);
  const shown = items.filter((i) => !q.trim() || i.name.includes(q.trim()) || i.code.toLowerCase().includes(q.trim().toLowerCase()));

  async function upload(file?: File) {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const blob = await resizeImage(file, 1600, 0.88);
      const r = await fetch("/api/fit/photo", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob });
      if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "העלאת התמונה לא הצליחה");
      setPhotoV((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "העלאת התמונה לא הצליחה");
    } finally {
      setUploading(false);
    }
  }

  function dress() {
    setError(null);
    setBusy(true);
    start(async () => {
      const r = await generateAction(chosen);
      setBusy(false);
      if (!r.ok) { setError(r.error); return; }
      setLeft(r.data!.remaining);
      router.refresh();
      setTimeout(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth" }), 400);
    });
  }

  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= maxPieces ? [...c.slice(1), id] : [...c, id]));

  return (
    <div className="mt-6 space-y-12">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-y border-espresso/10 py-4 text-[0.92rem]">
        <span>שלום {me.first} · גובה {me.height} · מידה {me.size} <button type="button" onClick={() => setEditing((x) => !x)} className="link-luxe ms-2 text-taupe">שינוי</button></span>
        <span className="text-mocha">נשארו לך <b>{left}</b> מתוך {perUser} הדמיות</span>
      </div>
      {editing && (
        <form className="grid grid-cols-2 gap-4" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          start(async () => {
            const r = await detailsAction({ height: String(f.get("height") ?? ""), size: String(f.get("size") ?? "") });
            if (!r.ok) { setError(r.error); return; }
            setEditing(false);
            router.refresh();
          });
        }}>
          <label><span className="text-[0.85rem] text-taupe">גובה (ס״מ)</span><input name="height" defaultValue={me.height} inputMode="numeric" dir="ltr" className={cn(field, "text-right")} /></label>
          <label><span className="text-[0.85rem] text-taupe">מידה</span>
            <select name="size" defaultValue={me.size} className={field}>{SIZE_OPTIONS.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
          <button type="submit" disabled={pending} className="btn-outline col-span-2">שמירה</button>
        </form>
      )}

      {/* 1. Her photo */}
      <div>
        <h2 className="display text-[1.6rem]">1 · התמונה שלך</h2>
        <p className="mt-2 text-[0.92rem] leading-[1.8] text-mocha">תמונה שלך לבד, בעמידה, מכף רגל ועד ראש, באור טוב. עדיף בבגדים צמודים יחסית ורקע פשוט.</p>
        <input ref={camera} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="mt-4 flex items-end gap-4">
          {photoV > 0 && <Protected src={`/api/fit/img/me?k=photo&v=${photoV}`} label="התמונה שלך" className="frame h-[150px] w-[120px] shrink-0" />}
          <div className="grid flex-1 grid-cols-2 gap-2">
            <button type="button" disabled={uploading} onClick={() => camera.current?.click()} className="btn-outline px-3 text-[0.88rem]"><Camera className="h-4 w-4" strokeWidth={1.3} /> צילום</button>
            <button type="button" disabled={uploading} onClick={() => gallery.current?.click()} className="btn-outline px-3 text-[0.88rem]"><ImageIcon className="h-4 w-4" strokeWidth={1.3} /> מהגלריה</button>
          </div>
        </div>
        {uploading && <p className="mt-2 text-[0.88rem] text-taupe">מעלה…</p>}
      </div>

      {/* 2. Pieces */}
      <div>
        <h2 className="display text-[1.6rem]">2 · מה למדוד</h2>
        <p className="mt-2 text-[0.92rem] text-mocha">אפשר לבחור עד {maxPieces} פריטים שנלבשים יחד (למשל ז׳קט וחצאית).</p>
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="חיפוש" className={cn(field, "mt-2 placeholder:text-taupe/60")} />
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shown.map((it) => {
            const on = chosen.includes(it.id);
            const fit = fitCheck(it.size, me.size);
            return (
              <li key={it.id}>
                <button type="button" aria-pressed={on} onClick={() => toggle(it.id)} className={cn("block w-full border text-start transition-colors", on ? "border-espresso" : "border-transparent")}>
                  <div className="frame relative aspect-[4/5] w-full overflow-hidden">
                    <Image src={it.image} alt="" fill sizes="(min-width: 640px) 30vw, 45vw" className="grade object-cover" />
                    {on && <span className="absolute end-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-espresso text-ivory"><Check className="h-4 w-4" /></span>}
                  </div>
                  <div className="p-2">
                    <p className="line-clamp-2 text-[0.85rem] leading-snug">{it.name}</p>
                    <p className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-[0.72rem]", tone[fit.verdict])}>{it.size ? `מידה ${it.size} · ` : ""}{fit.he}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* 3. Go */}
      <div className="sticky bottom-4 z-10">
        {error && <p className="mb-3 bg-ivory/95 p-3 text-[0.92rem] text-[#7a3a24]" role="alert">{error}</p>}
        <button type="button" onClick={dress} disabled={busy || !photoV || !chosen.length || left <= 0} className="btn-primary w-full shadow-lg">
          <Sparkles className="h-4 w-4" strokeWidth={1.3} />
          {busy ? "מלבישה אותך… (עד דקה)" : left <= 0 ? "ניצלת את ההדמיות" : !photoV ? "קודם מעלים תמונה" : !chosen.length ? "בחרי פריט" : `להלביש אותי · ${chosen.length === 1 ? "פריט אחד" : `${chosen.length} פריטים`}`}
        </button>
      </div>

      {/* Results */}
      {results.length > 0 && (
        <div id="results">
          <h2 className="display text-[1.6rem]">ההדמיות שלך</h2>
          <p className="mt-2 text-[0.85rem] text-taupe">הדמיית AI — המחשה בלבד. הגזרה והאורך האמיתיים נבדקים במדידה. נשמר {keepDays} יום.</p>
          <ul className="mt-5 space-y-10">
            {results.map((r) => <ResultCard key={r.id} r={r} pieces={r.items.map((id) => byId[id]).filter(Boolean)} />)}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-espresso/10 pt-6 text-[0.88rem]">
        <Link href={`/fitting${chosen[0] ? `?item=KR-${chosen[0].toUpperCase()}` : ""}`} className="link-luxe">לקביעת מדידה אמיתית בשואורום</Link>
        <button type="button" onClick={() => start(async () => { await leaveAction(); router.refresh(); })} className="link-luxe text-taupe">יציאה</button>
      </div>
    </div>
  );
}

function ResultCard({ r, pieces }: { r: Result; pieces: RoomItem[] }) {
  const [sharing, setSharing] = useState(false);
  const src = `/api/fit/img/${r.id}`;
  const names = pieces.map((p) => p.name).join(" + ");
  const shareText = `ככה זה נראה עליי בתא המדידה של KEREN'S ✨ ${names}\n${brand.siteUrl}/fitting-room`;
  const wa = whatsappLink(`היי קרן, ראיתי את עצמי בתא המדידה עם ${names} (${pieces.map((p) => p.code).join(", ")}) ואשמח לשמוע על זמינות 🤍`);

  async function share() {
    setSharing(true);
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], "kerens-fitting-room.jpg", { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: shareText, title: "KEREN'S · תא המדידה" });
      } else if (navigator.share) {
        await navigator.share({ text: shareText, url: `${brand.siteUrl}/fitting-room`, title: "KEREN'S · תא המדידה" });
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank", "noopener");
      }
    } catch {
      // She closed the share sheet.
    } finally {
      setSharing(false);
    }
  }

  return (
    <li>
      <Protected src={src} label={`הדמיה: ${names}`} className="frame mx-auto aspect-[4/5] w-full max-w-md" />
      <p className="mx-auto mt-3 max-w-md text-[0.9rem]">{names}</p>
      <div className="mx-auto mt-3 grid max-w-md grid-cols-2 gap-2">
        <button type="button" onClick={share} disabled={sharing} className="btn-outline px-3 text-[0.88rem]"><Share2 className="h-4 w-4" strokeWidth={1.3} /> שיתוף</button>
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary px-3 text-[0.88rem]"><MessageCircle className="h-4 w-4" strokeWidth={1.3} /> לשריין</a>}
      </div>
      {pieces.map((p) => <Link key={p.id} href={`/product/${p.slug}`} className="link-luxe mx-auto mt-2 block max-w-md text-[0.82rem] text-taupe">לעמוד של {p.name}</Link>)}
    </li>
  );
}
