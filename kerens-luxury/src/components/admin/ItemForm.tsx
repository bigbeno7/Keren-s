"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Star, Trash2, Loader2, Sparkles, Undo2, FileSearch, Layers, Check } from "lucide-react";
import { categories, conditions, designers } from "@/data/catalog";
import type { Item } from "@/server/repo";
import { saveItemAction } from "@/app/admin/actions";
import { uploadPhoto } from "./upload";
import { resizeImage, frameImage } from "./resize";
import { StudioSheet, type StudioState } from "./StudioSheet";
import { RecordButton } from "./VoiceNotes";
import { Field, inputCls, btnPrimary, btnGhost, Card } from "./ui";
import { cn } from "@/lib/format";

export interface SetOption { id: string; title: string; image: string; set_id: string; price: number }

export function ItemForm({ item, others = [], setPrice = 0 }: { item?: Item; others?: SetOption[]; setPrice?: number }) {
  /** Other pieces of the same outfit (a suit sold as separate pieces). */
  const [setMembers, setSetMembers] = useState<string[]>(() => (item?.set_id ? others.filter((o) => o.set_id === item.set_id).map((o) => o.id) : []));
  const [setOpen, setSetOpen] = useState(false);
  const toggleMember = (id: string) => setSetMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  const router = useRouter();
  const [images, setImages] = useState<string[]>(item?.images ?? []);
  const [info, setInfo] = useState<string[]>(item?.info_images ?? []);
  const [infoUploading, setInfoUploading] = useState(0);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [studio, setStudioSrc] = useState<string | null>(null);
  const [studioHidden, setStudioHidden] = useState(false);
  const [studioState, setStudioState] = useState<StudioState>("idle");
  /** Open the studio on a photo; if a job is already running (or waiting), bring that one back instead. */
  const setStudio = (src: string | null) => {
    if (src && studio && (studioState === "busy" || studioState === "ready")) { setStudioHidden(false); return; }
    setStudioSrc(src);
    setStudioHidden(false);
    if (!src) setStudioState("idle");
  };
  const [styleNotes, setStyleNotes] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const [writing, setWriting] = useState(false);
  const [prevDesc, setPrevDesc] = useState<string | null>(null);
  const [descError, setDescError] = useState<string | null>(null);
  /** Fields the AI just filled — highlighted until Keren edits them. */
  const [filled, setFilled] = useState<string[]>([]);
  const [sizeMissing, setSizeMissing] = useState(false);
  const autoCls = "border-champagne bg-[#fbf6ec]";

  /** AI copy: reads the form, sends photos + fields; whatever is in the description box counts as Keren's notes. */
  async function writeDescription(spoken = "") {
    const f = form.current;
    if (!f) return;
    const val = (n: string) => ((f.elements.namedItem(n) as HTMLInputElement | null)?.value ?? "").trim();
    const desc = f.elements.namedItem("description") as HTMLTextAreaElement;
    setDescError(null);
    setWriting(true);
    try {
      const cat = categories.find((c) => c.id === val("category"));
      const r = await fetch("/admin/api/describe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images, info, title: val("title"), designer: val("designer"), category: cat?.he ?? "", size: val("size"), color: val("color"), notes: [desc.value.trim(), spoken && `(הוקלט בדיבור) ${spoken}`].filter(Boolean).join("\n") }),
      });
      const j = (await r.json().catch(() => null)) as { description?: string; title?: string; color?: string; designer?: string; size?: string; category?: string; error?: string } | null;
      if (!r.ok || !j?.description) throw new Error(j?.error ?? `השרת לא הגיב כמו שצריך (קוד ${r.status})`);
      setPrevDesc(desc.value);
      desc.value = j.description;
      const got: string[] = [];
      for (const k of ["title", "designer", "size", "color"] as const) {
        const el = f.elements.namedItem(k) as HTMLInputElement | null;
        if (el && !el.value.trim() && j[k]) { el.value = j[k]!; got.push(k); }
      }
      // New item still on the default category → take the AI's guess.
      const catEl = f.elements.namedItem("category") as unknown as HTMLSelectElement;
      if (!item && j.category && catEl.value === "ready-to-wear" && j.category !== catEl.value && categories.some((c) => c.id === j.category)) { catEl.value = j.category; got.push("category"); }
      setFilled(got);
      setSizeMissing(!val("size"));
    } catch (e) {
      setDescError(e instanceof Error ? e.message : "כתיבת התיאור לא הצליחה");
    } finally {
      setWriting(false);
    }
  }
  /** Photos uploaded before auto-framing may not be 4:5 → offer a one-tap fix. */
  const [offFrame, setOffFrame] = useState<string[]>([]);
  const [framing, setFraming] = useState(false);
  useEffect(() => {
    let alive = true;
    Promise.all(images.map((src) => new Promise<string | null>((res) => {
      const img = new Image();
      img.onload = () => res(Math.abs(img.naturalWidth / img.naturalHeight - 0.8) > 0.012 ? src : null);
      img.onerror = () => res(null);
      img.src = `${src}?w=640`;
    }))).then((r) => { if (alive) setOffFrame(r.filter(Boolean) as string[]); });
    return () => { alive = false; };
  }, [images]);

  async function fixFrames() {
    setFraming(true);
    setError(null);
    try {
      for (const src of offFrame) {
        const orig = await (await fetch(src)).blob();
        const full = await frameImage(orig, 1600);
        const thumb = await resizeImage(new File([full], "t.jpg", { type: "image/jpeg" }), 640, 0.8);
        const path = await uploadPhoto(full, thumb);
        setImages((im) => im.map((x) => (x === src ? path : x)));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "ההתאמה לא הצליחה");
    } finally {
      setFraming(false);
    }
  }

  const [saving, startSave] = useTransition();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const infoCamera = useRef<HTMLInputElement>(null);
  const infoGallery = useRef<HTMLInputElement>(null);

  async function addFiles(files: FileList | null, kind: "site" | "info" = "site") {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files).slice(0, 12);
    const count = kind === "site" ? setUploading : setInfoUploading;
    const add = kind === "site" ? setImages : setInfo;
    count((n) => n + list.length);
    for (const f of list) {
      try {
        // Info photos are mostly labels: keep them sharper so the text stays legible.
        // Site photos are fitted to the site's 4:5 frame; info photos keep their shape (and stay sharper for labels).
        const full = kind === "site" ? await frameImage(f, 1600) : await resizeImage(f, 2000, 0.92);
        const thumb = await resizeImage(new File([full], "t.jpg", { type: "image/jpeg" }), 640, 0.8);
        const path = await uploadPhoto(full, thumb);
        add((im) => [...im, path]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "שגיאה בהעלאת התמונה");
      } finally {
        count((n) => n - 1);
      }
    }
  }

  function submit(fd: FormData) {
    fd.set("images", JSON.stringify(images));
    fd.set("info_images", JSON.stringify(info));
    fd.set("set_members", JSON.stringify(setMembers));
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
    <form ref={form} action={submit} className="space-y-5">
      <Card>
        <p className="mb-3 text-[0.9rem] text-mocha">תמונות · הראשונה היא התמונה הראשית באתר</p>
        <div className="grid grid-cols-3 gap-2">
          {images.map((src, i) => (
            <div key={src} className="relative aspect-[4/5] overflow-hidden rounded-xl bg-cream">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${src}?w=640`} alt="" className="h-full w-full object-cover" />
              {i === 0 && <span className="absolute top-1.5 right-1.5 rounded-full bg-espresso/80 px-2 py-0.5 text-[0.75rem] text-ivory">ראשית</span>}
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
        {offFrame.length > 0 && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-cream px-3 py-2.5 text-[0.9rem] text-mocha">
            <span>{offFrame.length === 1 ? "תמונה אחת לא בגודל של האתר ועלולה להיחתך" : `${offFrame.length} תמונות לא בגודל של האתר ועלולות להיחתך`}</span>
            <button type="button" onClick={fixFrames} disabled={framing} className="shrink-0 rounded-full bg-espresso px-3 py-1.5 text-[0.85rem] text-ivory disabled:opacity-60">
              {framing ? "מתאימה…" : "התאמה אוטומטית"}
            </button>
          </div>
        )}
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

      <Card>
        <div className="mb-3 flex items-start gap-2">
          <FileSearch strokeWidth={1.4} className="mt-0.5 h-5 w-5 shrink-0 text-champagne" />
          <div>
            <p className="text-[0.95rem] text-espresso">תמונות מידע · לא מוצגות באתר</p>
            <p className="mt-0.5 text-[0.85rem] leading-relaxed text-taupe">תווית המותג, תווית מידה והרכב בד, פרטים מקרוב, קבלה. ה-AI קורא מהן פרטים לתיאור ולצילום על הדוגמנית.</p>
          </div>
        </div>
        {(info.length > 0 || infoUploading > 0) && (
          <div className="mb-3 grid grid-cols-4 gap-2">
            {info.map((src) => (
              <div key={src} className="relative aspect-square overflow-hidden rounded-lg bg-cream">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${src}?w=640`} alt="" className="h-full w-full object-cover" />
                <button type="button" aria-label="מחיקת תמונת מידע" onClick={() => setInfo((im) => im.filter((x) => x !== src))} className="absolute bottom-1 left-1 grid h-7 w-7 place-items-center rounded-full bg-white/90">
                  <Trash2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {Array.from({ length: infoUploading }, (_, i) => (
              <div key={`iu${i}`} className="grid aspect-square place-items-center rounded-lg bg-cream">
                <Loader2 className="h-5 w-5 animate-spin text-taupe" />
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => infoCamera.current?.click()} disabled={info.length >= 12} className={btnGhost}>
            <Camera strokeWidth={1.4} className="h-5 w-5" /> צילום תווית
          </button>
          <button type="button" onClick={() => infoGallery.current?.click()} disabled={info.length >= 12} className={btnGhost}>
            <ImagePlus strokeWidth={1.4} className="h-5 w-5" /> מהגלריה
          </button>
        </div>
        <input ref={infoCamera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { addFiles(e.target.files, "info"); e.target.value = ""; }} />
        <input ref={infoGallery} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { addFiles(e.target.files, "info"); e.target.value = ""; }} />
      </Card>

      {/* 3 · description first: the AI reads the photos + labels and fills the details below */}
      <Card className="space-y-4">
        <Field label="תיאור לאתר" hint="אפשר לכתוב כמה מילים או פרטים מהתווית, ולבקש מה-AI לנסח מהם תיאור מלא. ה-AI ממלא גם שם, מותג, מידה וצבע (רק בשדות ריקים).">
          <textarea name="description" defaultValue={item?.description} rows={6} disabled={writing} placeholder="בד, גזרה, למה היא מיוחדת, לאיזה אירוע מתאימה…" className={cn(inputCls, "h-auto py-3 leading-relaxed")} />
        </Field>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => writeDescription()} disabled={writing || (!images.length && !info.length) || uploading > 0 || infoUploading > 0} className={cn(btnPrimary, "flex-1 bg-champagne text-espresso")}>
            {writing ? <><Loader2 className="h-4 w-4 animate-spin" /> קוראת את התמונות וכותבת…</> : <><Sparkles strokeWidth={1.4} className="h-4 w-4" /> כתיבת תיאור ומילוי פרטים</>}
          </button>
          {prevDesc !== null && !writing && (
            <button type="button" onClick={() => { const d = form.current?.elements.namedItem("description") as HTMLTextAreaElement; d.value = prevDesc; setPrevDesc(null); }} className="inline-flex items-center gap-1 text-[0.9rem] text-taupe">
              <Undo2 strokeWidth={1.5} className="h-4 w-4" /> ביטול
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-cream/70 p-3">
          <RecordButton
            label="הקלטת תיאור בקול"
            busyLabel="מתמללת…"
            disabled={writing || (!images.length && !info.length) || uploading > 0 || infoUploading > 0}
            onText={(text) => writeDescription(text)}
            className="flex-1"
          />
          <p className="w-full text-[0.82rem] leading-relaxed text-taupe">מספרים על הפריט במילים שלך (בד, גזרה, מידה, למה הוא מיוחד) — ה-AI מנסח מזה תיאור יפה ומכניס אותו לשדה.</p>
        </div>
        {!images.length && !info.length && <p className="text-[0.82rem] text-taupe">כדי לכתוב תיאור צריך קודם להעלות תמונה.</p>}
        {descError && <p role="alert" className="text-[0.92rem] text-[#7a3a24]">{descError}</p>}
      </Card>

      {/* 4 · price */}
      <Card className="space-y-4">
        <p className="text-[0.9rem] text-mocha">מחיר</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="מחיר השכרה (₪) *">
            <input name="rental_price" defaultValue={item?.rental_price || ""} inputMode="numeric" placeholder="450" className={inputCls} dir="ltr" />
          </Field>
          <Field label="שווי הפריט (₪)" hint="לא מוצג ללקוחות">
            <input name="value" defaultValue={item?.value || ""} inputMode="numeric" placeholder="6000" className={inputCls} dir="ltr" />
          </Field>
        </div>
      </Card>

      {/* 5 · details — review what the AI filled */}
      <div onInput={(e) => { const n = (e.target as HTMLInputElement).name; if (filled.includes(n)) setFilled((f) => f.filter((x) => x !== n)); }}>
      <Card className="space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[0.9rem] text-mocha">פרטי הפריט</p>
          {filled.length > 0 && <p className="text-[0.8rem] text-[#8a6a2e]">מסומן בזהב = מולא אוטומטית, כדאי לבדוק</p>}
        </div>
        <Field label="שם הפריט *">
          <input name="title" defaultValue={item?.title} required placeholder="למשל: שמלת ערב סאטן עם שרוול ארוך" className={cn(inputCls, filled.includes("title") && autoCls)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="קטגוריה">
            <select name="category" defaultValue={item?.category ?? "ready-to-wear"} className={cn(inputCls, filled.includes("category") && autoCls)}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.he}</option>)}
            </select>
          </Field>
          <Field label="מותג / מעצב">
            <input name="designer" defaultValue={item?.designer} list="designers" dir="auto" placeholder="Dior" className={cn(inputCls, filled.includes("designer") && autoCls)} />
            <datalist id="designers">{designers.map((d) => <option key={d.slug} value={d.name} />)}</datalist>
          </Field>
          <Field label="מידה">
            <input name="size" defaultValue={item?.size} dir="auto" placeholder="38 / M" className={cn(inputCls, filled.includes("size") && autoCls)} />
          </Field>
          <Field label="צבע">
            <input name="color" defaultValue={item?.color} placeholder="שחור" className={cn(inputCls, filled.includes("color") && autoCls)} />
          </Field>
        </div>
        {sizeMissing && <p className="rounded-xl bg-cream px-3 py-2.5 text-[0.88rem] text-mocha">המידה לא זוהתה בתמונות. כדאי לצלם את תווית המידה מקרוב (בתמונות המידע) וללחוץ שוב, או לכתוב אותה ידנית.</p>}
        <Field label="מצב">
          <select name="condition" defaultValue={item?.condition ?? "excellent"} className={inputCls}>
            {conditions.map((c) => <option key={c.id} value={c.id}>{c.he}</option>)}
          </select>
        </Field>
      </Card>
      </div>

      {/* 6 · outfit / suit: link the other pieces */}
      <Card className="space-y-3">
        <div className="flex items-start gap-2">
          <Layers strokeWidth={1.4} className="mt-0.5 h-5 w-5 shrink-0 text-champagne" />
          <div>
            <p className="text-[0.95rem] text-espresso">חלק מחליפה / סט</p>
            <p className="mt-0.5 text-[0.85rem] leading-relaxed text-taupe">אם הפריט הוא חלק מחליפה (ג׳קט, חצאית, חולצה…): כל חלק עולה כפריט נפרד עם מחיר ומידה משלו, וכאן מחברים ביניהם. באתר יופיע "החליפה המלאה" עם אפשרות לשריין את כל החלקים יחד.</p>
          </div>
        </div>
        {setMembers.length > 0 && (
          <ul className="space-y-2">
            {setMembers.map((id) => {
              const o = others.find((x) => x.id === id);
              if (!o) return null;
              return (
                <li key={id} className="flex items-center gap-3 rounded-xl bg-cream px-2 py-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {o.image ? <img src={`${o.image}?w=640`} alt="" className="h-12 w-10 rounded-md object-cover" /> : <span className="h-12 w-10 rounded-md bg-white" />}
                  <span className="flex-1 text-[0.92rem]">{o.title}</span>
                  <button type="button" onClick={() => toggleMember(id)} aria-label={`הוצאה מהסט: ${o.title}`} className="grid h-9 w-9 place-items-center rounded-full text-taupe active:bg-white">
                    <Trash2 strokeWidth={1.5} className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {setMembers.length > 0 && (
          <Field label="מחיר לחליפה המלאה (₪)" hint={`לא חובה. כשמשריינים את כל החלקים יחד, זה המחיר במקום הסכום. שאר החלקים: ${others.filter((o) => setMembers.includes(o.id)).reduce((s, o) => s + o.price, 0).toLocaleString("he-IL")} ₪ + מחיר הפריט הזה. ריק = בלי הנחה.`}>
            <input name="set_price" defaultValue={setPrice || ""} inputMode="numeric" placeholder="למשל 1200" dir="ltr" className={inputCls} />
          </Field>
        )}
        <button type="button" onClick={() => setSetOpen((o) => !o)} className={cn(btnGhost, "w-full")}>
          <Layers strokeWidth={1.4} className="h-4 w-4" /> {setOpen ? "סגירת הרשימה" : setMembers.length ? "הוספה / הסרה של חלקים" : "חיבור לחלקים אחרים של החליפה"}
        </button>
        {setOpen && (
          others.length === 0 ? (
            <p className="text-[0.88rem] text-taupe">עוד אין פריטים אחרים. מעלים קודם את שאר חלקי החליפה, ואז מחברים.</p>
          ) : (
            <ul className="max-h-80 space-y-1.5 overflow-y-auto">
              {others.map((o) => {
                const on = setMembers.includes(o.id);
                const elsewhere = !on && o.set_id && o.set_id !== item?.set_id;
                return (
                  <li key={o.id}>
                    <button type="button" onClick={() => toggleMember(o.id)} aria-pressed={on} className={cn("flex w-full items-center gap-3 rounded-xl border px-2 py-2 text-right", on ? "border-espresso bg-cream" : "border-espresso/10 active:bg-cream")}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {o.image ? <img src={`${o.image}?w=640`} alt="" className="h-12 w-10 rounded-md object-cover" /> : <span className="h-12 w-10 rounded-md bg-cream" />}
                      <span className="flex-1">
                        <span className="block text-[0.92rem]">{o.title}</span>
                        {elsewhere && <span className="block text-[0.78rem] text-taupe">כבר בסט אחר · יועבר לסט הזה</span>}
                      </span>
                      <span className={cn("grid h-6 w-6 place-items-center rounded-full border", on ? "border-espresso bg-espresso text-ivory" : "border-espresso/25")}>
                        {on && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        )}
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
          key={studio}
          src={studio}
          refs={images.filter((x) => x !== studio).slice(0, 3)}
          hidden={studioHidden}
          onMinimize={() => setStudioHidden(true)}
          onState={setStudioState}
          info={info}
          facts={() => {
            const f = form.current;
            const val = (n: string) => ((f?.elements.namedItem(n) as HTMLInputElement | null)?.value ?? "").trim();
            return [val("designer") && `brand: ${val("designer")}`, val("title") && `name: ${val("title")}`, val("color") && `colour: ${val("color")}`].filter(Boolean).join("; ");
          }}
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
      {studio && studioHidden && studioState !== "idle" && (
        <button
          type="button"
          onClick={() => setStudioHidden(false)}
          className={cn("fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-sm items-center justify-center gap-2 rounded-full px-5 py-3.5 text-[0.95rem] shadow-[0_10px_30px_-10px_rgba(42,29,21,0.45)] md:bottom-6", studioState === "busy" ? "bg-espresso text-ivory" : studioState === "ready" ? "bg-champagne text-espresso" : "bg-[#f4dcd3] text-[#7a3a24]")}
        >
          {studioState === "busy" ? <><Loader2 className="h-4 w-4 animate-spin" /> הסטודיו עובד על התמונה…</> : studioState === "ready" ? <><Sparkles className="h-4 w-4" /> התמונה מהסטודיו מוכנה · לצפייה</> : <>הסטודיו נתקל בבעיה · לפרטים</>}
        </button>
      )}
      {error && <p role="alert" className="rounded-xl bg-[#f4dcd3] px-4 py-3 text-[0.9rem] text-[#7a3a24]">{error}</p>}
      <div className="flex gap-3">
        <button type="submit" disabled={saving || uploading > 0 || studioState === "busy" || studioState === "ready"} className={cn(btnPrimary, "flex-1")}>
          {saving ? "שומרת…" : uploading ? "מעלה תמונות…" : studioState === "busy" ? "ממתינה לסטודיו…" : studioState === "ready" ? "קודם לשמור את תמונת הסטודיו" : "שמירה"}
        </button>
        <button type="button" onClick={() => router.back()} className={btnGhost}>ביטול</button>
      </div>
    </form>
  );
}
