"use client";

import { runAction } from "./useAct";
import { useRef, useState, useTransition } from "react";
import { saveSettingsAction } from "@/app/admin/actions";
import { uploadPhoto } from "./upload";
import { resizeImage } from "./resize";
import { Card, btnGhost } from "./ui";
import { cn } from "@/lib/format";

/** One slot: pick a photo, it is uploaded at full size and saved as the site's cover at once. */
function Slot({ name, label, hint, value, tall }: { name: "hero_image" | "hero_image_mobile"; label: string; hint: string; value: string; tall?: boolean }) {
  const [src, setSrc] = useState(value);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  async function save(path: string) {
    const fd = new FormData();
    fd.set(name, path);
    const r = await runAction(() => saveSettingsAction(fd));
    if (!r.ok) throw new Error(r.error);
  }

  async function pick(file: File) {
    setBusy(true);
    setMsg(null);
    try {
      const full = await resizeImage(file, 2400, 0.88);
      const thumb = await resizeImage(file, 640, 0.8);
      const path = await uploadPhoto(full, thumb);
      await save(path);
      setSrc(path);
      setMsg({ ok: true, text: "התמונה עלתה לאתר ✓" });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "ההעלאה לא הצליחה. נסי שוב." });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-[0.95rem]">{label}</p>
      <p className="text-[0.82rem] text-taupe">{hint}</p>
      <div className={cn("relative overflow-hidden bg-cream", tall ? "aspect-[4/5] w-1/2" : "aspect-[16/9] w-full")}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`${src}?w=640`} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-[0.85rem] text-taupe">התמונה הנוכחית של האתר</span>
        )}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className={cn(btnGhost, "flex-1")}>
          {busy ? "מעלה…" : src ? "החלפת תמונה" : "בחירת תמונה"}
        </button>
        {src && !busy && (
          <button
            type="button"
            onClick={() => start(async () => {
              try { await save(""); setSrc(""); setMsg({ ok: true, text: "חזרנו לתמונה הקודמת ✓" }); }
              catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "לא נשמר" }); }
            })}
            className={cn(btnGhost, "flex-1")}
          >
            הסרה
          </button>
        )}
      </div>
      {msg && <p role="status" className={cn("text-[0.85rem]", msg.ok ? "text-[#4d6b4f]" : "text-[#a4472d]")}>{msg.text}</p>}
    </div>
  );
}

export function HeroImageForm({ image, mobile }: { image: string; mobile: string }) {
  return (
    <Card className="mb-4 space-y-5">
      <div>
        <p className="text-[0.9rem] text-mocha">תמונת השער של האתר</p>
        <p className="mt-0.5 text-[0.82rem] text-taupe">התמונה הגדולה בראש דף הבית. כדאי צילום רחב ובהיר, עם מקום פנוי באמצע למטה לכותרת. התמונה מתחלפת באתר מיד.</p>
      </div>
      <Slot name="hero_image" label="מחשב (רחבה)" hint="רוחב לפחות 2000 פיקסלים, ביחס של בערך 16:9." value={image} />
      <Slot name="hero_image_mobile" label="טלפון (לגובה, לא חובה)" hint="בלי תמונה כאן, הטלפון מציג את מרכז התמונה הרחבה." value={mobile} tall />
    </Card>
  );
}
