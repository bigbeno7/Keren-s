"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Star, Trash2, Loader2, Sparkles } from "lucide-react";
import { categories, conditions, designers } from "@/data/catalog";
import type { Item } from "@/server/repo";
import { saveItemAction } from "@/app/admin/actions";
import { uploadPhoto } from "./upload";
import { resizeImage } from "./resize";
import { StudioSheet } from "./StudioSheet";
import { Field, inputCls, btnPrimary, btnGhost, Card } from "./ui";
import { cn } from "@/lib/format";

export function ItemForm({ item }: { item?: Item }) {
  const router = useRouter();
  const [images, setImages] = useState<string[]>(item?.images ?? []);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [studio, setStudio] = useState<string | null>(null);
  const [styleNotes, setStyleNotes] = useState("");
  const [saving, startSave] = useTransition();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files).slice(0, 12);
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const [full, thumb] = await Promise.all([resizeImage(f, 1600), resizeImage(f, 640, 0.8)]);
        const path = await uploadPhoto(full, thumb);
        setImages((im) => [...im, path]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "שגיאה בהעלאת התמונה");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  function submit(fd: FormData) {
    fd.set("images", JSON.stringify(images));
    setError(null);
    startSave(async () => {
      let r;
      try { r = await saveItemAction(item?.id ?? null, fd); }
      catch { setError("השמירה לא הצליחה (בעיית תקשורת עם השרת). נסי שוב."); return; }
      if (!r.ok) { setError(r.error); return; }
      router.push("/admin/items");
      router.refresh();
    });
  }

  return (
    <form action={submit} className="space-y-5">
      <Card>
        <p className="mb-3 text-[0.82rem] text-mocha">תמונות · הראשונה היא התמונה הראשית באתר</p>
        <div className="grid grid-cols-3 gap-2">
          {images.map((src, i) => (
            <div key={src} className="relative aspect-[4/5] overflow-hidden rounded-xl bg-cream">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${src}?w=640`} alt="" className="h-full w-full object-cover" />
              {i === 0 && <span className="absolute top-1.5 right-1.5 rounded-full bg-espresso/80 px-2 py-0.5 text-[0.65rem] text-ivory">ראשית</span>}
              <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between">
                {i > 0 ? (
                  <button type="button" aria-label="קביעה כתמונה ראשית" onClick={() => setImages((im) => [src, ...im.filter((x) => x !== src)])} className="grid h-8 w-8 place-items-center rounded-full bg-white/90">
                    <Star strokeWidth={1.5} className="h-4 w-4" />
                  </button>
                ) : <span />}
                <button type="button" aria-label="צילום סטודיו" onClick={() => setStudio(src)} className="grid h-8 w-8 place-items-center rounded-full bg-white/90 text-champagne">
                  <Sparkles strokeWidth={1.5} className="h-4 w-4" />
                </button>
                <button type="button" aria-label="מחיקת תמונה" onClick={() => setImages((im) => im.filter((x) => x !== src))} className="grid h-8 w-8 place-items-center rounded-full bg-white/90">
                  <Trash2 strokeWidth={1.5} className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
          {Array.from({ length: uploading }, (_, i) => (
            <div key={`u${i}`} className="grid aspect-[4/5] place-items-center rounded-xl bg-cream">
              <Loader2 className="h-6 w-6 animate-spin text-taupe" />
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => camera.current?.click()} className={btnGhost}>
            <Camera strokeWidth={1.4} className="h-5 w-5" /> צילום
          </button>
          <button type="button" onClick={() => gallery.current?.click()} className={btnGhost}>
            <ImagePlus strokeWidth={1.4} className="h-5 w-5" /> מהגלריה
          </button>
        </div>
        {images.length > 0 && (
          <button type="button" onClick={() => setStudio(images[0])} disabled={uploading > 0} className={cn(btnPrimary, "mt-2 w-full bg-champagne text-espresso")}>
            <Sparkles strokeWidth={1.4} className="h-5 w-5" /> צילום סטודיו / על דוגמנית
          </button>
        )}
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <input ref={gallery} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      </Card>

      <Card className="space-y-4">
        <Field label="שם הפריט *">
          <input name="title" defaultValue={item?.title} required placeholder="למשל: שמלת ערב סאטן עם שרוול ארוך" className={inputCls} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="קטגוריה">
            <select name="category" defaultValue={item?.category ?? "ready-to-wear"} className={inputCls}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.he}</option>)}
            </select>
          </Field>
          <Field label="מותג / מעצב">
            <input name="designer" defaultValue={item?.designer} list="designers" dir="auto" placeholder="Dior" className={inputCls} />
            <datalist id="designers">{designers.map((d) => <option key={d.slug} value={d.name} />)}</datalist>
          </Field>
          <Field label="מידה">
            <input name="size" defaultValue={item?.size} dir="auto" placeholder="38 / M" className={inputCls} />
          </Field>
          <Field label="צבע">
            <input name="color" defaultValue={item?.color} placeholder="שחור" className={inputCls} />
          </Field>
          <Field label="מחיר השכרה (₪) *">
            <input name="rental_price" defaultValue={item?.rental_price || ""} inputMode="numeric" placeholder="450" className={inputCls} dir="ltr" />
          </Field>
          <Field label="שווי הפריט (₪)" hint="לא מוצג ללקוחות">
            <input name="value" defaultValue={item?.value || ""} inputMode="numeric" placeholder="6000" className={inputCls} dir="ltr" />
          </Field>
        </div>
        <Field label="מצב">
          <select name="condition" defaultValue={item?.condition ?? "excellent"} className={inputCls}>
            {conditions.map((c) => <option key={c.id} value={c.id}>{c.he}</option>)}
          </select>
        </Field>
        <Field label="תיאור לאתר">
          <textarea name="description" defaultValue={item?.description} rows={4} placeholder="בד, גזרה, למה היא מיוחדת, לאיזה אירוע מתאימה…" className={cn(inputCls, "h-auto py-3 leading-relaxed")} />
        </Field>
      </Card>

      <Card>
        <Field label="סטטוס">
          <select name="status" defaultValue={item?.status ?? "published"} className={inputCls}>
            <option value="published">מפורסם באתר</option>
            <option value="draft">טיוטה (לא מוצג באתר)</option>
            <option value="archived">בארכיון</option>
          </select>
        </Field>
      </Card>

      {studio && (
        <StudioSheet
          src={studio}
          notes={styleNotes}
          onNotes={setStyleNotes}
          onClose={() => setStudio(null)}
          onDone={(path, replace) => {
            setImages((im) => {
              const i = im.indexOf(studio);
              if (i < 0) return [...im, path];
              const next = [...im];
              if (replace) next[i] = path;
              else next.splice(i + 1, 0, path);
              return next;
            });
            setStudio(null);
          }}
        />
      )}
      {error && <p role="alert" className="rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.9rem] text-[#7a3a24]">{error}</p>}
      <div className="flex gap-3">
        <button type="submit" disabled={saving || uploading > 0} className={cn(btnPrimary, "flex-1")}>
          {saving ? "שומרת…" : uploading ? "מעלה תמונות…" : "שמירה"}
        </button>
        <button type="button" onClick={() => router.back()} className={btnGhost}>ביטול</button>
      </div>
    </form>
  );
}
