"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronDown, X, ArrowLeft, ArrowRight, Sparkles, CalendarCheck, MessageCircle, Expand, Info, Play } from "lucide-react";
import type { Product } from "@/data/types";
import { getCategory, getCondition, getDesigner, conditions } from "@/data/catalog";
import { formatPrice, cn } from "@/lib/format";
import { useStore } from "../Store";
import { WishButton } from "../WishButton";
import { DesignerName } from "../DesignerName";
import { ConditionMark } from "../ConditionMark";
import { ProductCard } from "../ProductCard";
import { Reveal } from "../Reveal";
import { RentalPicker } from "../RentalPicker";
import { rental } from "@/config/brand";
import { isBooked, whatsappLink } from "@/lib/rental";

const ease = [0.22, 1, 0.36, 1] as const;

type Slide = { kind: "image"; src: string } | { kind: "video"; src: string; poster: string; w: number; h: number };

/** Gallery slides: the photos, with the video (if any) second, right after the main photo. */
function slidesOf(p: Product): Slide[] {
  const s: Slide[] = p.images.map((src) => ({ kind: "image", src }));
  if (p.video) s.splice(Math.min(1, s.length), 0, { kind: "video", ...p.video });
  return s;
}

/**
 * The piece in motion, as a gallery slide. Shown whole (object-contain on the cream frame), so the model
 * and the garment are never cropped. Loads only once it is about to be seen (the poster shows until
 * then), and plays muted, looping and inline only while it is the active slide and on screen. Visitors
 * who ask for reduced motion get the still with controls instead of autoplay.
 */
function VideoSlide({ v, active, name, controls = false, eager = false }: { v: Extract<Slide, { kind: "video" }>; active: boolean; name: string; controls?: boolean; eager?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(eager);
  const [visible, setVisible] = useState(eager);
  const [still, setStill] = useState(false);
  useEffect(() => {
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") { setNear(true); setVisible(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setNear(true);
      setVisible(e.intersectionRatio >= 0.4);
    }, { threshold: [0, 0.4], rootMargin: "300px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (active && visible && !still) void el.play().catch(() => {});
    else el.pause();
  }, [active, visible, still, near]);
  return (
    <div ref={box} className="absolute inset-0">
      {v.poster && <Image src={v.poster} alt="" fill sizes="(min-width: 1024px) 45vw, 100vw" className="grade object-contain" />}
      {near && (
        <video
          ref={ref}
          src={v.src}
          muted
          loop
          playsInline
          autoPlay={false}
          controls={controls || still}
          preload="metadata"
          aria-label={`וידאו: ${name}`}
          className="grade absolute inset-0 h-full w-full object-contain"
        />
      )}
    </div>
  );
}

function PlayMark({ small = false }: { small?: boolean }) {
  return (
    <span aria-hidden className={cn("pointer-events-none absolute grid place-items-center rounded-full bg-ivory/80 backdrop-blur", small ? "bottom-1.5 left-1.5 h-6 w-6" : "bottom-5 right-5 h-9 w-9")}>
      <Play strokeWidth={1.25} className={cn("fill-espresso text-espresso", small ? "ms-px h-2.5 w-2.5" : "ms-0.5 h-3.5 w-3.5")} />
    </span>
  );
}

function Gallery({ p }: { p: Product }) {
  const slides = slidesOf(p);
  const n = slides.length;
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const track = useRef<HTMLDivElement>(null);

  // Mobile: sync dots with native scroll-snap position (RTL-safe using abs()).
  const onScroll = () => {
    const el = track.current;
    if (!el) return;
    setActive(Math.round(Math.abs(el.scrollLeft) / el.clientWidth));
  };
  const goTo = (i: number) => {
    setActive(i);
    const el = track.current;
    if (el && getComputedStyle(el).overflowX !== "visible") el.scrollTo({ left: -i * el.clientWidth, behavior: "smooth" });
  };

  useEffect(() => {
    if (zoom === null) return;
    document.documentElement.style.overflow = "hidden";
    const on = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoom(null);
      if (e.key === "ArrowLeft") setZoom((z) => (z === null ? z : (z + 1) % n));
      if (e.key === "ArrowRight") setZoom((z) => (z === null ? z : (z - 1 + n) % n));
    };
    window.addEventListener("keydown", on);
    return () => { window.removeEventListener("keydown", on); document.documentElement.style.overflow = ""; };
  }, [zoom, n]);

  const alt = (i: number) => (i === 0 ? p.nameHe : `${p.nameHe} — פרט ${i}`);
  const cur = slides[active] ?? slides[0];
  const isReal = (s: Slide) => s.kind === "image" && !!p.realImages?.includes(s.src);
  const allReal = slides.every(isReal);
  const realTag = <span className="tag pointer-events-none absolute top-4 right-4 z-10">צילום אמיתי</span>;

  return (
    <div>
    <div className="lg:flex lg:gap-5">
      {/* Desktop thumbnails (start side = right) */}
      <div className="hidden w-20 shrink-0 flex-col gap-3 lg:flex">
        {slides.map((s, i) => (
          <button
            key={s.src}
            type="button"
            onClick={() => goTo(i)}
            aria-label={s.kind === "video" ? "וידאו" : `תמונה ${i + 1}`}
            aria-current={active === i}
            className={cn("frame relative aspect-[4/5] overflow-hidden transition-opacity duration-500", active === i ? "opacity-100 outline outline-1 outline-offset-2 outline-espresso" : "opacity-55 hover:opacity-100")}
          >
            {s.kind === "video"
              ? <>{s.poster && <Image src={s.poster} alt="" fill sizes="80px" className="grade object-contain" />}<PlayMark small /></>
              : <Image src={s.src} alt="" fill sizes="80px" className="grade object-cover" />}
          </button>
        ))}
      </div>

      <div className="relative flex-1">
        {/* Mobile: swipe track. Desktop: single cross-fading stage. */}
        <div
          ref={track}
          onScroll={onScroll}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto lg:hidden"
          aria-roledescription="קרוסלה"
          aria-label="גלריית תמונות"
        >
          {slides.map((s, i) =>
            s.kind === "video" ? (
              <div key={s.src} className="frame relative aspect-[4/5] w-full shrink-0 snap-center">
                <VideoSlide v={s} active={active === i} name={p.nameHe} />
              </div>
            ) : (
              <button key={s.src} type="button" onClick={() => setZoom(i)} className="frame relative aspect-[4/5] w-full shrink-0 snap-center" aria-label={`הגדלת תמונה ${i + 1}`}>
                <Image src={s.src} alt={alt(i)} fill priority={i === 0} sizes="100vw" className="grade object-cover" />
                {isReal(s) && realTag}
              </button>
            ),
          )}
        </div>

        <div className="frame relative hidden aspect-[4/5] overflow-hidden lg:block">
          <AnimatePresence initial={false} mode="popLayout">
            {cur.kind === "video" ? (
              <motion.div key={active} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9, ease }} className="absolute inset-0">
                <VideoSlide v={cur} active name={p.nameHe} eager />
              </motion.div>
            ) : (
              <motion.button
                key={active}
                type="button"
                initial={{ opacity: 0, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.9, ease }}
                onClick={() => setZoom(active)}
                className="group absolute inset-0 cursor-zoom-in"
                aria-label="הגדלת התמונה"
              >
                <Image src={cur.src} alt={alt(active)} fill priority sizes="(min-width: 1024px) 45vw, 100vw" className="grade object-cover" />
                <span className="absolute bottom-5 left-5 grid h-10 w-10 place-items-center rounded-full bg-ivory/80 opacity-0 backdrop-blur transition-opacity duration-500 group-hover:opacity-100">
                  <Expand strokeWidth={1.25} className="h-4 w-4" />
                </span>
              </motion.button>
            )}
          </AnimatePresence>
          {isReal(cur) && realTag}
          {n > 1 && (
            <>
              <div className="absolute inset-y-0 right-0 flex items-center pe-0 ps-3">
                <button type="button" onClick={() => goTo((active - 1 + n) % n)} aria-label="הקודם" className="grid h-11 w-11 place-items-center rounded-full bg-ivory/70 backdrop-blur transition-colors hover:bg-ivory">
                  <ArrowRight strokeWidth={1.25} className="h-4 w-4" />
                </button>
              </div>
              <div className="absolute inset-y-0 left-0 flex items-center ps-0 pe-3">
                <button type="button" onClick={() => goTo((active + 1) % n)} aria-label="הבא" className="grid h-11 w-11 place-items-center rounded-full bg-ivory/70 backdrop-blur transition-colors hover:bg-ivory">
                  <ArrowLeft strokeWidth={1.25} className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Mobile progress */}
        <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5 lg:hidden" aria-hidden>
          {slides.map((s, i) => (
            <span key={i} className={cn("h-[2px] transition-all duration-500", active === i ? "w-8 bg-espresso" : "w-4 bg-espresso/25")} />
          ))}
        </div>
        <WishButton id={p.id} name={p.nameHe} className="absolute top-4 left-4 lg:hidden" />
      </div>
    </div>

      {/* Say plainly which pictures are illustrations, and how to see the piece itself. */}
      {p.live && !allReal && (
        <p className="mt-3 px-6 text-[0.82rem] leading-relaxed text-taupe lg:px-0 lg:ps-[6.25rem]">
          {p.realImages?.length ? "תמונות בלי הסימון ״צילום אמיתי״ הן להמחשה" : "התמונות להמחשה"}, וחלקן נוצרו בעזרת AI.{" "}
          <a href={whatsappLink(`היי קרן, אשמח לראות צילום אמיתי של ${p.nameHe} (${p.id})`) ?? "#"} target="_blank" rel="noopener noreferrer" className="link-luxe text-mocha">לבקש צילום של הפריט עצמו</a>
        </p>
      )}

      {/* Lightbox */}
      <AnimatePresence>
        {zoom !== null && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="תצוגה מוגדלת"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] bg-ivory"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={zoom} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} className="absolute inset-0">
                {slides[zoom].kind === "video"
                  ? <VideoSlide v={slides[zoom] as Extract<Slide, { kind: "video" }>} active name={p.nameHe} eager />
                  : <Image src={slides[zoom].src} alt="" fill sizes="100vw" className="grade object-contain" />}
              </motion.div>
            </AnimatePresence>
            <button type="button" onClick={() => setZoom(null)} aria-label="סגירה" className="absolute top-[max(1rem,env(safe-area-inset-top))] left-4 z-10 grid h-12 w-12 place-items-center rounded-full bg-ivory/80 backdrop-blur">
              <X strokeWidth={1.25} className="h-5 w-5" />
            </button>
            <div className="absolute inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-10 flex items-center justify-center gap-6">
              <button type="button" onClick={() => setZoom((zoom - 1 + n) % n)} aria-label="הקודם" className="grid h-12 w-12 place-items-center rounded-full bg-ivory/80 backdrop-blur">
                <ArrowRight strokeWidth={1.25} className="h-5 w-5" />
              </button>
              <span className="latin text-lg tabular-nums" dir="ltr">{zoom + 1} / {n}</span>
              <button type="button" onClick={() => setZoom((zoom + 1) % n)} aria-label="הבא" className="grid h-12 w-12 place-items-center rounded-full bg-ivory/80 backdrop-blur">
                <ArrowLeft strokeWidth={1.25} className="h-5 w-5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Accordion({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-espresso/10">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between py-5 text-[0.98rem]">
        {title}
        <ChevronDown strokeWidth={1.25} className={cn("h-4 w-4 transition-transform duration-500", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.5, ease }} className="overflow-hidden">
            <div className="pb-6 text-[0.95rem] leading-[1.85] text-mocha">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** "The full outfit": this piece + the other pieces of the same suit/set, bookable together. */
function OutfitBox({ p, set }: { p: Product; set: Product[] }) {
  const { addToBag, inBag, setBagOpen, notify, eventDate, extraDays } = useStore();
  const pieces = [p, ...set];
  const sum = pieces.reduce((s, x) => s + x.rentalPrice, 0);
  const total = p.setPrice && p.setPrice < sum ? p.setPrice : sum;
  const taken = eventDate ? pieces.filter((x) => isBooked(x, eventDate, extraDays)) : [];
  const allIn = pieces.every((x) => inBag(x.id));
  const addAll = () => {
    if (!allIn) {
      if (taken.length) {
        notify("חלק מהחליפה משוריין בתאריך הזה", `${taken.map((x) => x.nameHe).join(", ")} — בחרי תאריך אחר, או הוסיפי רק את החלקים הפנויים.`);
        return;
      }
      pieces.forEach((x) => addToBag(x.id));
      notify("החליפה המלאה נוספה לבקשה", "בחרי תאריך ושלחי את הבקשה לקרן.");
    }
    setBagOpen(true);
  };
  return (
    <section aria-label="החליפה המלאה" className="mt-6 border border-champagne/50 bg-linen/60 p-4">
      <p className="tag">החליפה המלאה</p>
      <p className="mt-2 text-[0.86rem] text-mocha">הפריט הזה הוא חלק מחליפה. אפשר לשריין כל חלק לבד, או את כולה יחד{total < sum ? " — במחיר מיוחד" : ""}.</p>
      <ul className="mt-4 space-y-2.5">
        {pieces.map((x) => {
          const off = taken.includes(x);
          const row = (
            <span className="flex items-center gap-3">
              <span className="frame relative h-16 w-[3.2rem] shrink-0 overflow-hidden">
                <Image src={x.images[0]} alt="" fill sizes="64px" className="object-cover" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.92rem] text-espresso">{x.nameHe}</span>
                <span className="block text-[0.78rem] text-taupe">
                  {x.id === p.id ? "הפריט הזה" : "לצפייה ›"}{x.size ? <> · מידה <bdi dir="ltr">{x.size}</bdi></> : null}{off ? " · משוריין בתאריך הזה" : ""}
                </span>
              </span>
              <span className="tabular-nums text-[0.92rem]">{formatPrice(x.rentalPrice)}</span>
            </span>
          );
          return <li key={x.id} className={cn(off && "opacity-50")}>{x.id === p.id ? row : <Link href={`/product/${x.slug}`} className="block">{row}</Link>}</li>;
        })}
      </ul>
      <div className="mt-4 flex items-baseline justify-between border-t border-espresso/10 pt-3 text-[0.92rem]">
        <span className="text-taupe">כל החליפה{total < sum ? <> · <span className="text-[#7a5a1e]">חיסכון של {formatPrice(sum - total)}</span></> : null}</span>
        <span className="flex items-baseline gap-2">
          {total < sum && <s className="text-[0.9rem] text-taupe tabular-nums">{formatPrice(sum)}</s>}
          <span className="display text-[1.3rem] tabular-nums">{formatPrice(total)}</span>
        </span>
      </div>
      <button type="button" onClick={addAll} disabled={taken.length > 0 && !allIn} className="btn-outline mt-3 w-full disabled:cursor-not-allowed disabled:opacity-40">
        {allIn ? "החליפה בבקשה · צפייה" : "הוספת החליפה המלאה לבקשה"}
      </button>
    </section>
  );
}

export function ProductView({ p, related, set = [], preview }: { p: Product; related: Product[]; set?: Product[]; preview?: "video" | "item" | "media" }) {
  const { addToBag, inBag, setBagOpen, notify, eventDate, extraDays } = useStore();
  const d = getDesigner(p.designer);
  const c = getCondition(p.condition);
  const cat = getCategory(p.category);
  const added = inBag(p.id);
  const buyRef = useRef<HTMLDivElement>(null);
  const [showBar, setShowBar] = useState(false);

  useEffect(() => {
    const el = buyRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShowBar(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const booked = !!eventDate && isBooked(p, eventDate, extraDays);
  const add = () => {
    if (!added) {
      if (booked) {
        notify("הפריט משוריין בתאריך הזה", "בחרי תאריך אחר כדי להוסיף אותו לבקשה.");
        return;
      }
      addToBag(p.id);
      notify("נוסף לבקשת ההשכרה", p.live ? "בחרי תאריך ושלחי את הבקשה לקרן." : "פריט לדוגמה · אינו זמין להשכרה");
    }
    setBagOpen(true);
  };
  const cta = added ? "בבקשה · צפייה" : "הוספה לבקשת השכרה";

  const specs: [string, React.ReactNode][] = [
    ...(d.name ? ([["בית אופנה", <bdi key="d" dir="ltr" className="latin text-[1.05rem]">{d.name}</bdi>]] as [string, React.ReactNode][]) : []),
    ...(p.modelEn ? ([["דגם", <bdi key="m" dir="ltr" className="latin text-[1.05rem]">{p.modelEn}</bdi>]] as [string, React.ReactNode][]) : []),
    ...(p.year ? ([["שנה", <bdi key="y">{p.year}</bdi>]] as [string, React.ReactNode][]) : []),
    ...(p.colorHe ? ([["צבע", p.colorHe]] as [string, React.ReactNode][]) : []),
    ...(p.materialHe ? ([["חומר", p.materialHe]] as [string, React.ReactNode][]) : []),
    ...(p.size ? ([["מידה", <bdi key="s" dir="ltr">{p.size}</bdi>]] as [string, React.ReactNode][]) : []),
    ...(p.measurementsHe ? ([["מידות", p.measurementsHe]] as [string, React.ReactNode][]) : []),
    ["מספר פריט", <bdi key="id" dir="ltr" className="latin">{p.id}</bdi>],
  ];

  return (
    <div className="pt-[calc(64px+34px)] md:pt-[calc(76px+34px)]">
      {/* Breadcrumb */}
      <nav aria-label="מיקום באתר" className="mx-auto hidden max-w-[1600px] px-12 pt-8 text-[0.82rem] text-taupe lg:block">
        <ol className="flex items-center gap-2">
          <li><Link href="/" className="link-luxe">דף הבית</Link></li>
          <li aria-hidden>/</li>
          <li><Link href={`/collection?category=${cat.id}`} className="link-luxe">{cat.he}</Link></li>
          {d.name && <li aria-hidden>/</li>}
          {d.name && <li><Link href={`/collection?designer=${encodeURIComponent(d.slug)}`} className="link-luxe"><bdi dir="ltr">{d.name}</bdi></Link></li>}
        </ol>
      </nav>

      {preview && (
        <div role="status" className="mx-auto mb-4 flex max-w-[1600px] flex-wrap items-center justify-between gap-x-6 gap-y-2 border-y border-espresso/10 bg-cream px-6 py-3 text-[0.88rem] text-mocha lg:mt-6 lg:px-12">
          <span className="flex items-baseline gap-4">
            <span lang="en" dir="ltr" className="label shrink-0 text-taupe">Preview</span>
            <span>{preview === "video" ? "תצוגה מקדימה — הסרטון עוד לא מפורסם באתר. רק את רואה אותו." : preview === "media" ? "תצוגה מקדימה לאישור — המדיה החדשה עוד לא מפורסמת באתר." : "תצוגה מקדימה למנהלת בלבד."}</span>
          </span>
          <Link href={`/admin/items/${p.id.replace(/^KR-/, "").toLowerCase()}${preview === "media" ? "/media" : ""}`} className="link-luxe">{preview === "media" ? "לאישור במערכת הניהול" : "חזרה לעריכת הפריט"}</Link>
        </div>
      )}
      <div className="mx-auto grid max-w-[1600px] gap-8 lg:grid-cols-12 lg:gap-16 lg:px-12 lg:pt-8">
        <div className="lg:col-span-7">
          <Gallery p={p} />
        </div>

        <div className="px-6 lg:col-span-5 lg:px-0">
          <div className="lg:sticky lg:top-[120px]">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease }}>
              {!p.live && (
                <p className="inline-flex items-center gap-2 bg-cream px-3 py-1.5 text-[0.75rem] text-mocha">
                  <Info strokeWidth={1.25} className="h-3.5 w-3.5" /> פריט לדוגמה · אב-טיפוס · אינו זמין להשכרה
                </p>
              )}
              {d.name && (
                <Link href={`/collection?designer=${encodeURIComponent(d.slug)}`} className="mt-6 block">
                  <DesignerName slug={p.designer} className="text-[2.4rem] leading-none tracking-[0.03em] md:text-[2.9rem]" />
                </Link>
              )}
              <h1 className="display mt-3 text-[1.5rem] text-mocha md:text-[1.75rem]">{p.nameHe}</h1>
              <div className="ornament mt-6 max-w-[9rem]" aria-hidden><i /></div>

              <div className="mt-6 flex items-end justify-between border-b border-espresso/10 pb-6">
                <div>
                  <p className="display text-[2.2rem] leading-none tabular-nums">{formatPrice(p.rentalPrice)} <span className="text-[0.95rem] text-taupe">להשכרה</span></p>
                  <p className="mt-2 text-[0.8rem] text-taupe">לאירוע אחד · איסוף ערב לפני, החזרה למחרת</p>
                </div>
                <ConditionMark id={p.condition} long className="text-[0.88rem]" />
              </div>

              {p.size && (
                <div className="mt-6 flex items-center justify-between text-[0.92rem]">
                  <span>מידה: <bdi dir="ltr" className="font-medium">{p.size}</bdi></span>
                  <a href={whatsappLink(`היי קרן, אני בדרך כלל לובשת מידה __. ${p.nameHe} (${p.id}, מידה ${p.size}) תתאים לי?`) ?? "#"} target="_blank" rel="noopener noreferrer" className="link-luxe text-taupe">תתאים לי?</a>
                </div>
              )}

              <div className="mt-6">
                <RentalPicker p={p} />
              </div>

              <div ref={buyRef} className="mt-6 flex gap-3">
                <button type="button" onClick={add} disabled={booked && !added} className="btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-40">
                  {cta}
                </button>
                <WishButton id={p.id} name={p.nameHe} variant="inline" />
              </div>
              <a
                href={whatsappLink(`היי קרן, יש לי שאלה על ${p.nameHe} (${p.id}${p.size ? `, מידה ${p.size}` : ""})`) ?? "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline mt-3 w-full px-4 text-[0.88rem] tracking-[0.04em]"
              >
                <MessageCircle strokeWidth={1.25} className="h-4 w-4" /> שאלה על מידה או התאמה? דברי איתנו
              </a>
              {p.live && (
                <Link href={`/fitting?item=${p.id}`} className="link-luxe mt-3 inline-block text-[0.86rem] text-mocha">רוצה למדוד לפני? קביעת מדידה בשואורום</Link>
              )}

              {set.length > 0 && <OutfitBox p={p} set={set} />}

              <ul className="mt-6 space-y-2.5 border-y border-espresso/10 py-5 text-[0.86rem] text-mocha">
                <li className="flex items-center gap-3"><CalendarCheck strokeWidth={1.1} className="h-4 w-4 text-champagne" /> ביטול מלא בתוך {rental.freeCancelHours} שעות מהשריון</li>
                <li className="flex items-center gap-3"><Sparkles strokeWidth={1.1} className="h-4 w-4 text-champagne" /> ניקוי מקצועי בין השכרה להשכרה — אין צורך לכבס</li>
              </ul>

              <p className="mt-8 text-[1.02rem] leading-[1.9] text-mocha">{p.storyHe}</p>

              <div className="mt-8 border-t border-espresso/10">
                <Accordion title="פרטי הפריט" defaultOpen>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-2.5">
                    {specs.map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-taupe">{k}</dt>
                        <dd className="text-espresso">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </Accordion>
                <Accordion title={`מצב: ${c.he}`}>
                  {p.conditionNotesHe && <p className="mb-5 text-espresso">{p.conditionNotesHe}</p>}
                  <ul className="space-y-3">
                    {conditions.map((x) => (
                      <li key={x.id} className={cn("flex gap-3", x.id !== c.id && "opacity-50")}>
                        <ConditionMark id={x.id} className="w-28 shrink-0" />
                        <span className="text-[0.85rem]">{x.descriptionHe}</span>
                      </li>
                    ))}
                  </ul>
                </Accordion>
                <Accordion title="מה מגיע עם הפריט">
                  {p.includesHe.length ? (
                    <ul className="list-inside list-disc marker:text-champagne">
                      {p.includesHe.map((x) => <li key={x}>{x}</li>)}
                    </ul>
                  ) : (
                    <p>הפריט שבתיאור בלבד. נעליים, תיק ותכשיטים שמופיעים בתמונות לא כלולים.</p>
                  )}
                </Accordion>
                <Accordion title="אותנטיות">
                  <p>במדידה אפשר לבדוק מקרוב את הבד, התפרים והתוויות. אפשר גם לבקש מקרן בוואטסאפ צילום של התווית. שם המותג מתאר את הפריט, ו־<bdi>KEREN’S</bdi> אינו נציג רשמי של בית האופנה.</p>
                  {!p.live && <p className="mt-3 text-espresso">שימו לב: זהו פריט לדוגמה באב-טיפוס עיצובי. הוא לא נבדק ואינו מוצע להשכרה.</p>}
                  {!p.live && <p className="mt-3">שווי הפריט: <bdi className="tabular-nums">{formatPrice(p.price)}</bdi></p>}
                </Accordion>
                <Accordion title="איסוף, החזרה וביטול">
                  <ul className="list-inside list-disc space-y-1.5 marker:text-champagne">
                    <li>איסוף מהסטודיו ערב לפני האירוע או ביום האירוע. כל יום מוקדם נוסף: <bdi>{formatPrice(rental.extraDayFee)}</bdi>.</li>
                    <li>החזרה למחרת האירוע בין השעות <bdi dir="ltr">{rental.returnWindowHe}</bdi>. בבקשה לא לכבס — הניקוי עלינו.</li>
                    <li>בעת האיסוף נלקחת מסגרת ביטחון בגובה סכום ההשכרה, שמשתחררת עם ההחזרה.</li>
                    <li>ביטול בתוך {rental.freeCancelHours} שעות מהשריון — החזר מלא.</li>
                  </ul>
                  <Link href="/terms" className="link-luxe mt-4 inline-block text-espresso">לתקנון ההשכרה המלא</Link>
                </Accordion>
              </div>

              {d.noteHe && (
              <div className="mt-10 border border-espresso/10 bg-linen/60 p-7">
                <p className="eyebrow text-taupe" dir="ltr" style={{ textAlign: "right" }}>About the Maison</p>
                <p className="mt-2"><bdi dir="ltr" className="latin text-xl">{d.name}</bdi> <span className="text-taupe">· {d.originHe}, <bdi>{d.founded}</bdi></span></p>
                <p className="mt-2 text-[0.92rem] text-mocha">{d.noteHe}</p>
              </div>
              )}
            </motion.div>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mx-auto max-w-[1600px] px-6 py-24 md:px-12 md:py-32" aria-labelledby="rel-title">
          <Reveal className="flex items-end justify-between">
            <div>
              <p className="eyebrow text-taupe" dir="ltr" style={{ textAlign: "right" }}>You May Also Love</p>
              <h2 id="rel-title" className="display mt-3 text-[2.2rem] md:text-[3rem]">אולי תאהבי גם</h2>
            </div>
            <Link href={`/collection?category=${p.category}`} className="link-luxe hidden items-center gap-2 text-[0.9rem] md:inline-flex">
              לכל ה{cat.he} <ArrowLeft strokeWidth={1.25} className="h-4 w-4" />
            </Link>
          </Reveal>
          <div className="mt-12 grid grid-cols-2 gap-x-3 gap-y-10 md:grid-cols-4 md:gap-x-6">
            {related.map((r, i) => (
              <Reveal key={r.id} delay={i * 0.06}>
                <ProductCard p={r} />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* Mobile sticky purchase bar */}
      <AnimatePresence>
        {showBar && (
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.5, ease }}
            className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-4 border-t border-espresso/10 bg-ivory/95 px-5 pt-3 backdrop-blur-xl safe-bottom lg:hidden"
          >
            <div className="min-w-0 flex-1">
              <DesignerName slug={p.designer} className="block truncate text-[1.05rem] leading-tight" />
              <p className="text-[0.88rem] tabular-nums">{formatPrice(p.rentalPrice)} · השכרה</p>
            </div>
            <button type="button" onClick={add} disabled={booked && !added} className="btn-primary min-h-[46px] px-6 disabled:opacity-40">{added ? "צפייה בבקשה" : "שריון"}</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
