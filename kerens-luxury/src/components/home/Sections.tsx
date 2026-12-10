"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { motion, useScroll, useTransform, AnimatePresence, useMotionValue, useSpring } from "motion/react";
import { ArrowLeft, ArrowRight, ShieldCheck, ScanSearch, PackageCheck, Sparkles } from "lucide-react";
import { Reveal } from "../Reveal";
import { ProductCard } from "../ProductCard";
import { DesignerName } from "../DesignerName";
import { ConditionMark } from "../ConditionMark";
import { WishButton } from "../WishButton";
import { useStore } from "../Store";
import { categories, designers } from "@/data/catalog";
import { getProduct } from "@/data/products";
import { useCatalog } from "@/components/Catalog";
import { formatPrice, cn } from "@/lib/format";
import { brand, rental } from "@/config/brand";

/* Section heading (Nili Lotan): a hairline, the title in light serif, a small tracked label, actions at the end */
export function Chapter({ en, title, children, light = false }: { n?: string; en: string; title: React.ReactNode; children?: React.ReactNode; light?: boolean }) {
  return (
    <Reveal className={cn("flex flex-col gap-5 border-t pt-6 md:flex-row md:items-end md:justify-between", light ? "border-ivory/20" : "hairline")}>
      <div>
        <p lang="en" dir="ltr" className={cn("label text-right", light ? "text-ivory/60" : "text-taupe")}>{en}</p>
        <h2 className="display mt-2 text-[2rem] md:text-[2.6rem]">{title}</h2>
      </div>
      {children}
    </Reveal>
  );
}

/* ───────── Designer marquee ───────── */
export function DesignerMarquee() {
  const names = ["Chanel", "Hermès", "The Row", "Dior", "Bottega Veneta", "Max Mara", "Valentino", "Saint Laurent", "Loewe", "Cartier", "Alaïa", "Delvaux"];
  const row = (
    <div className="flex shrink-0 items-center">
      {names.map((n) => (
        <span key={n} className="flex items-center">
          <span className="latin px-7 text-[1.6rem] italic md:px-10 md:text-[2.1rem]">{n}</span>
          <span className="h-1 w-1 rotate-45 bg-champagne" />
        </span>
      ))}
    </div>
  );
  return (
    <section aria-label="בתי האופנה להשכרה" className="overflow-hidden border-b border-espresso/10 bg-ivory py-6 md:py-8">
      <div dir="ltr" className="flex w-max animate-marquee text-espresso/85 hover:[animation-play-state:paused]">
        {row}
        {row}
      </div>
    </section>
  );
}

/* ───────── Quiet studio intro ───────── */
export function Intro() {
  return (
    <section id="story" className="mx-auto max-w-[760px] scroll-mt-24 px-6 py-20 text-center md:py-28" aria-label="הסטודיו">
      <Reveal>
        <p lang="en" dir="ltr" className="label text-taupe">The Studio</p>
        <p className="display mt-6 text-[1.45rem] leading-[1.6] md:text-[1.9rem]">
          ארון מעצבים שנבחר ביד. מודדות אצלנו בסטודיו, לוקחות לאירוע ומחזירות למחרת. הניקוי והגיהוץ עלינו.
        </p>
      </Reveal>
    </section>
  );
}

/* ───────── New arrivals: a calm four-column grid ───────── */
export function NewArrivals() {
  const products = useCatalog();
  const items = [...products].sort((a, b) => a.addedDaysAgo - b.addedDaysAgo).slice(0, 8);
  const filters = [
    { href: "/collection?sort=new", he: "הכל" },
    { href: "/collection?category=ready-to-wear", he: "שמלות וביגוד" },
    { href: "/collection?category=bags", he: "תיקים" },
    { href: "/collection?category=jewelry", he: "תכשיטים" },
  ];
  return (
    <section className="mx-auto max-w-[1600px] px-4 pb-24 md:px-12 md:pb-32" aria-labelledby="new-title">
      <Chapter en="New Arrivals" title={<span id="new-title">חדש בסטודיו</span>}>
        <nav aria-label="סינון מהיר" className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[0.82rem] tracking-[0.1em]">
          {filters.map((f) => (
            <Link key={f.href} href={f.href} className="link-luxe py-2 text-mocha hover:text-espresso">{f.he}</Link>
          ))}
          <Link href="/collection" className="link-arrow py-1">
            לכל הפריטים <ArrowLeft strokeWidth={1.25} className="h-4 w-4" />
          </Link>
        </nav>
      </Chapter>
      <div className="mt-10 grid grid-cols-2 gap-x-3 gap-y-12 md:mt-12 md:grid-cols-4 md:gap-x-6 md:gap-y-16">
        {items.map((p, i) => (
          <Reveal key={p.id} delay={(i % 4) * 0.06}>
            <ProductCard p={p} priority={i < 4} sizes="(min-width: 768px) 25vw, 50vw" />
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* A hand-picked photo of a live item (brand.homeEditorial / homeFitting); null if the item is gone. */
function picked(products: ReturnType<typeof useCatalog>, ref: { id: string; photo: number; image?: string }) {
  const p = products.find((x) => x.id === ref.id);
  const src = ref.image || p?.images.filter(Boolean)[ref.photo];
  return p && src ? { p, src } : null;
}

/* ───────── Editorial pair (Loulou de Saison) ───────── */
export function Editorial() {
  const products = useCatalog();
  const pair = brand.homeEditorial.map((r) => picked(products, r)).filter((x) => x !== null);
  if (pair.length < 2) return null;
  return (
    <section className="mx-auto max-w-[1600px] px-4 pb-24 md:px-12 md:pb-36" aria-label="מהקולקציה">
      <div className="grid gap-12 md:grid-cols-2 md:gap-6">
        {pair.map(({ p, src }, i) => (
          <Reveal key={p.id} delay={i * 0.1} className={i === 1 ? "md:pt-40" : ""}>
            <Link href={`/product/${p.slug}`} className="group block">
              <div className="frame relative aspect-[2/3] overflow-hidden">
                <Image src={src} alt={p.nameHe} fill sizes="(min-width: 768px) 50vw, 100vw" className="grade object-cover transition-transform duration-[1.8s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.03]" />
              </div>
              <div className="mt-4 flex items-baseline justify-between gap-4">
                <p className="text-[1.5rem] leading-tight md:text-[1.8rem]">
                  <DesignerName slug={p.designer} className="italic" />
                </p>
                <span className="link-under shrink-0">לצפייה בפריט</span>
              </div>
              <p className="mt-1 text-[0.92rem] text-mocha">{p.nameHe}</p>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ───────── Private fitting band ───────── */
export function FittingBand() {
  const products = useCatalog();
  const img = picked(products, brand.homeFitting)?.src ?? "/images/story-rack.jpg";
  return (
    <section className="bg-linen" aria-labelledby="fit-title">
      <div className="mx-auto grid max-w-[1600px] md:grid-cols-2">
        <div className="relative aspect-[4/5] md:aspect-auto md:min-h-[640px]">
          <Image src={img} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="grade object-cover object-[50%_25%]" />
        </div>
        <Reveal className="flex flex-col justify-center px-6 py-16 md:px-16 md:py-24 lg:px-24">
          <p lang="en" dir="ltr" className="label text-right text-taupe">By appointment</p>
          <h2 id="fit-title" className="display mt-4 text-[2.3rem] md:text-[3rem]">מדידה אישית אצל קרן</h2>
          <p className="mt-5 max-w-md leading-[1.85] text-mocha">
            בוחרות מועד, מגיעות לסטודיו ביד בנימין ומודדות בשקט. אפשר לסגור את ההשכרה כבר במדידה, עם כל הפרטים מוכנים.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-6">
            <Link href="/fitting" className="btn-primary">קביעת מדידה</Link>
            <Link href="/#how" className="link-under">איך זה עובד</Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ───────── How renting works ───────── */
export function HowItWorks() {
  const steps = [
    { n: "01", he: "בוחרות לוק ותאריך", text: "בוחרות פריט, מזינות את תאריך האירוע ורואות מיד אם הוא פנוי." },
    { n: "02", he: "משריינות בוואטסאפ", text: "הבקשה נשלחת לקרן בוואטסאפ. אחרי אישור ותשלום — הפריט שמור לך." },
    { n: "03", he: "מדידה בשואורום", text: "רוצה למדוד קודם? קובעות מדידה בשואורום ביד בנימין, בתיאום מראש." },
    { n: "04", he: "אוספות, לובשות, מחזירות", text: `איסוף ערב לפני האירוע והחזרה למחרת בין ${rental.returnWindowHe}. בלי לכבס — הניקוי עלינו.` },
  ];
  return (
    <section id="how" className="scroll-mt-24 bg-ivory py-20 md:py-28" aria-labelledby="how-title">
      <div className="mx-auto max-w-[1600px] px-6 md:px-12">
        <Chapter n="02" en="How it works" title={<span id="how-title">איך משכירים</span>}>
          <Link href="/terms" className="link-arrow self-start md:self-auto">
            תקנון ההשכרה <ArrowLeft strokeWidth={1.25} className="h-4 w-4" />
          </Link>
        </Chapter>
        <div role="list" className="mt-12 grid gap-px bg-espresso/10 sm:grid-cols-2 lg:grid-cols-4 md:mt-16">
          {steps.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.08} className="bg-ivory p-7 md:p-9">
              <div role="listitem">
                <span className="latin text-[2.2rem] leading-none italic text-taupe">{s.n}</span>
                <h3 className="display mt-5 text-[1.55rem]">{s.he}</h3>
                <p className="mt-2 leading-[1.85] text-mocha">{s.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <Link href="/collection" className="btn-primary">לבחור לוק לאירוע</Link>
          <Link href="/fitting" className="btn-outline">קביעת מדידה בשואורום</Link>
        </div>
      </div>
    </section>
  );
}

/* ───────── Category mosaic ───────── */
export function CategoryMosaic() {
  const products = useCatalog();
  const count = (id: string) => products.filter((p) => p.category === id).length;
  const layout = [
    "col-span-2 md:col-span-7 md:row-span-2 aspect-[4/5] md:aspect-auto",
    "col-span-2 md:col-span-5 aspect-[16/11] md:aspect-[5/4]",
    "col-span-1 md:col-span-5 aspect-[3/4] md:aspect-[5/4]",
    "col-span-1 md:col-span-6 aspect-[3/4] md:aspect-[16/10]",
    "col-span-2 md:col-span-6 aspect-[16/11] md:aspect-[16/10]",
  ];
  return (
    <section className="bg-cream py-20 md:py-32" aria-labelledby="cat-title">
      <div className="mx-auto max-w-[1600px] px-6 md:px-12">
        <Chapter n="03" en="The Wardrobe" title={<span id="cat-title">מה לובשים לאירוע</span>} />
        <div className="mt-12 grid grid-cols-2 gap-3 md:mt-16 md:grid-cols-12 md:gap-5">
          {categories.map((c, i) => (
            <Reveal key={c.id} delay={i * 0.06} className={cn("relative", layout[i])}>
              <Link href={`/collection?category=${c.id}`} className="group absolute inset-0 block overflow-hidden bg-sand">
                <Image
                  src={c.image}
                  alt=""
                  fill
                  sizes={i === 0 ? "(min-width: 768px) 58vw, 100vw" : "(min-width: 768px) 42vw, 50vw"}
                  className="grade object-cover transition-transform duration-[1.8s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.06]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/60 via-ink/5 to-transparent transition-opacity duration-700 group-hover:opacity-90" />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-ivory md:p-8">
                  <div>
                    <p className="eyebrow text-ivory/75" dir="ltr">{c.en}</p>
                    <h3 className={cn("display mt-1", i === 0 ? "text-[2.6rem] md:text-[4rem]" : "text-[1.7rem] md:text-[2.6rem]")}>{c.he}</h3>
                    <p className={cn("mt-1 max-w-xs text-[0.9rem] text-ivory/80", i > 1 && "hidden md:block")}>{c.descriptionHe}</p>
                  </div>
                  <span className="hidden items-center gap-2 text-[0.82rem] text-ivory/80 md:inline-flex">
                    {count(c.id)} פריטים
                    <ArrowLeft strokeWidth={1.25} className="h-4 w-4 transition-transform duration-500 group-hover:-translate-x-1.5" />
                  </span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────── Brand story ───────── */
export function Story() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y1 = useTransform(scrollYProgress, [0, 1], ["8%", "-8%"]);
  const y2 = useTransform(scrollYProgress, [0, 1], ["22%", "-22%"]);
  return (
    <section id="story" ref={ref} className="overflow-hidden py-20 md:py-36" aria-labelledby="story-title">
      <div className="mx-auto grid max-w-[1600px] items-center gap-16 px-6 md:px-12 lg:grid-cols-12 lg:gap-10">
        <div className="relative lg:col-span-6 lg:col-start-7 lg:row-start-1">
          <motion.div style={{ y: y1 }} className="relative ms-auto aspect-[4/5] w-[82%] overflow-hidden bg-cream lg:w-[78%]">
            <Image src="/images/story-rack.jpg" alt="מתלה בגדים בגווני שמנת, חום וקרמל ליד קני סוף" fill sizes="(min-width: 1024px) 38vw, 82vw" className="grade object-cover" />
          </motion.div>
          <motion.div style={{ y: y2 }} className="absolute -bottom-10 right-0 aspect-[3/4] w-[44%] overflow-hidden border-[10px] border-ivory bg-cream md:w-[38%]">
            <Image src="/images/jw-pearls-d1.jpg" alt="מחרוזת פנינים בקופסה" fill sizes="(min-width: 1024px) 18vw, 44vw" className="grade object-cover" />
          </motion.div>
        </div>

        <div className="lg:col-span-5 lg:col-start-1 lg:row-start-1">
          <Reveal>
            <p className="flex items-center gap-3 text-[0.78rem] text-taupe">
              <span className="eyebrow-he">פרק 04</span>
              <span className="h-px w-8 bg-espresso/20" />
              <span className="eyebrow" dir="ltr">Our Story</span>
            </p>
            <h2 id="story-title" className="display mt-5 text-[2.6rem] md:text-[3.8rem]">
              ארון של ערבים
              <br />
              <span className="italic text-mocha">מיוחדים.</span>
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="mt-8 space-y-5 text-[1.05rem] leading-[1.9] text-mocha">
              <p>
                <bdi className="latin text-espresso">{brand.name}</bdi> נולד מתוך רעיון פשוט: לא צריך לקנות שמלה של בית אופנה בשביל ערב אחד. חתונה, בר מצווה, חינה או ערב
                גאלה — בוחרים את הלוק, לובשים אותו בערב הגדול ומחזירים למחרת.
              </p>
              <p>קרן בוחרת כל פריט בעצמה, בסטייל צנוע ואלגנטי: כתפיים מכוסות, מחשוף עדין, אורך עד הברך ומטה, בלי בדים שקופים. כל פריט נבדק, עובר ניקוי מקצועי ומגיע מגוהץ ומוכן.</p>
            </div>
          </Reveal>
          <Reveal delay={0.2}>
            <blockquote className="mt-10 border-s border-champagne ps-6">
              <p className="display text-[1.6rem] italic leading-snug md:text-[1.9rem]">״לא צריך לקנות שמלה כדי להרגיש בה הכי יפה.״</p>
              <footer className="mt-4 flex items-center gap-3 text-[0.85rem] text-taupe">
                <span className="display text-xl text-espresso">קרן</span> · מייסדת
              </footer>
            </blockquote>
            <Link href="/blessing" className="link-luxe mt-6 inline-block text-[0.88rem] text-mocha">יְהִי רָצוֹן · תפילת הפתיחה של קרן</Link>
          </Reveal>
          <Reveal delay={0.3}>
            <dl className="mt-12 grid grid-cols-3 gap-4 border-t border-espresso/10 pt-8">
              {[
                ["1", "ערב לפני — איסוף"],
                [String(rental.freeCancelHours), "שעות לביטול מלא"],
                ["0", "כביסה — הניקוי עלינו"],
              ].map(([n, l]) => (
                <div key={l}>
                  <dt className="sr-only">{l}</dt>
                  <dd className="latin text-[2.6rem] leading-none">{n}</dd>
                  <dd className="mt-2 text-[0.82rem] text-taupe">{l}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ───────── Full-bleed campaign quote ───────── */
export function Campaign() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-12%", "12%"]);
  return (
    <section ref={ref} className="relative h-[92svh] min-h-[560px] overflow-hidden bg-ink text-ivory" aria-label="קמפיין">
      <motion.div style={{ y }} className="absolute -inset-y-[14%] inset-x-0">
        <Image src="/images/campaign-street.jpg" alt="אישה במעיל צמר כהה וצעיף ארוך ברחוב בשעת ערב" fill sizes="100vw" className="grade object-cover object-[50%_25%]" />
      </motion.div>
      <div className="absolute inset-0 bg-ink/40" />
      <div className="grain absolute inset-0" />
      <div className="relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
        <Reveal>
          <p className="eyebrow text-ivory/70" dir="ltr">One Evening</p>
          <p className="display mx-auto mt-6 max-w-4xl text-[2.05rem] leading-[1.2] md:text-[4.4rem]">
            שמלה של בית אופנה.
            <br />
            <span className="italic text-champagne-soft">לערב אחד, במחיר של השכרה.</span>
          </p>
          <Link href="/collection" className="btn-outline btn-outline-light mt-10 border-ivory/60">לכל הפריטים להשכרה</Link>
        </Reveal>
      </div>
    </section>
  );
}

/* ───────── Keren's pick — spotlight ───────── */
export function Spotlight() {
  const products = useCatalog();
  const live = products.filter((x) => x.live);
  const p = live.find((x) => x.featured) ?? [...live].sort((a, b) => b.rentalPrice - a.rentalPrice)[0] ?? getProduct("chanel-tweed-ruffle-coat")!;
  const { addToBag, inBag, setBagOpen, notify } = useStore();
  return (
    <section className="py-20 md:py-32" aria-labelledby="pick-title">
      <div className="mx-auto grid max-w-[1600px] items-center gap-10 px-6 md:grid-cols-2 md:gap-20 md:px-12">
        <Reveal className="relative">
          <Link href={`/product/${p.slug}`} className="frame group relative block aspect-[4/5] overflow-hidden">
            <Image src={p.images[0]} alt={p.nameHe} fill sizes="(min-width: 768px) 50vw, 100vw" className="grade object-cover transition-transform duration-[1.8s] group-hover:scale-[1.04]" />
          </Link>
          <span className="latin absolute -top-5 left-6 bg-ivory px-3 text-[0.95rem] italic text-mocha md:-top-6 md:text-lg">N° {p.id.slice(2)}</span>
        </Reveal>
        <Reveal delay={0.1} className="md:max-w-lg">
          <p className="eyebrow text-taupe" dir="ltr" style={{ textAlign: "right" }}>The Curator’s Pick</p>
          <h2 id="pick-title" className="display mt-4 text-[2.4rem] md:text-[3.3rem]">הבחירה של קרן</h2>
          <div className="mt-8 border-t border-espresso/10 pt-8">
            <DesignerName slug={p.designer} className="text-[2rem] leading-none" />
            <p className="mt-2 text-lg text-mocha">{p.nameHe}</p>
            <p className="mt-6 line-clamp-6 leading-[1.9] text-mocha">{p.storyHe}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.9rem] text-taupe">
              <ConditionMark id={p.condition} long />
              {p.size && <span>מידה <bdi>{p.size}</bdi></span>}
              {p.year && <span>שנת <bdi>{p.year}</bdi></span>}
            </div>
            <p className="display mt-8 text-[1.8rem] tabular-nums">{formatPrice(p.rentalPrice)} <span className="text-[1rem] text-taupe">להשכרה</span></p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                className="btn-primary flex-1"
                onClick={() => {
                  if (!inBag(p.id)) { addToBag(p.id); notify("נוסף לבקשת ההשכרה", "בחרי תאריך אירוע כדי לבדוק זמינות."); }
                  setBagOpen(true);
                }}
              >
                {inBag(p.id) ? "צפייה בבקשה" : "שריון לאירוע"}
              </button>
              <WishButton id={p.id} name={p.nameHe} variant="inline" />
            </div>
            <Link href={`/product/${p.slug}`} className="link-arrow mt-8">
              לכל פרטי הפריט <ArrowLeft strokeWidth={1.25} className="h-4 w-4" />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ───────── Maisons index with cursor-following preview ───────── */
export function Maisons() {
  const products = useCatalog();
  const featured = designers.filter((d) => products.some((p) => p.designer === d.slug)).slice(0, 12);
  const [hover, setHover] = useState<string | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 180, damping: 22 });
  const sy = useSpring(y, { stiffness: 180, damping: 22 });
  const box = useRef<HTMLDivElement>(null);
  const img = hover ? products.find((p) => p.designer === hover)?.images[0] : null;

  return (
    <section className="bg-espresso py-20 text-ivory md:py-32" aria-labelledby="maisons-title">
      <div className="mx-auto max-w-[1600px] px-6 md:px-12">
        <Chapter light n="05" en="The Maisons" title={<span id="maisons-title">בתי האופנה</span>}>
          <Link href="/designers" className="link-arrow self-start text-ivory/85 md:self-auto">
            לכל בתי האופנה מא׳ עד ת׳ <ArrowLeft strokeWidth={1.25} className="h-4 w-4" />
          </Link>
        </Chapter>

        <div
          ref={box}
          className="relative mt-14 md:mt-20"
          onMouseMove={(e) => {
            const r = box.current!.getBoundingClientRect();
            x.set(e.clientX - r.left);
            y.set(e.clientY - r.top);
          }}
          onMouseLeave={() => setHover(null)}
        >
          <ul className="grid border-t border-ivory/15 md:grid-cols-2 md:gap-x-16">
            {featured.map((d, i) => {
              const n = products.filter((p) => p.designer === d.slug).length;
              return (
                <motion.li
                  key={d.slug}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, delay: (i % 6) * 0.05, ease: [0.22, 1, 0.36, 1] }}
                  className="border-b border-ivory/15"
                >
                    <Link
                      href={`/collection?designer=${d.slug}`}
                      onMouseEnter={() => setHover(d.slug)}
                      className={cn("flex items-baseline justify-between py-5 transition-opacity duration-500 md:py-7", hover && hover !== d.slug && "md:opacity-35")}
                    >
                      <span className="flex items-baseline gap-4">
                        <span className="latin text-[0.85rem] text-ivory/40 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                        <bdi dir="ltr" className="latin text-[1.9rem] leading-none md:text-[2.6rem]">{d.name}</bdi>
                      </span>
                      <span className="text-[0.8rem] text-ivory/50">{d.originHe} · {n} {n === 1 ? "פריט" : "פריטים"}</span>
                    </Link>
                </motion.li>
              );
            })}
          </ul>
          <AnimatePresence>
            {img && (
              <motion.div
                key={img}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.35 }}
                style={{ left: sx, top: sy }}
                className="pointer-events-none absolute z-10 hidden aspect-[4/5] w-56 -translate-x-1/2 -translate-y-1/2 overflow-hidden md:block"
              >
                <Image src={img} alt="" fill sizes="224px" className="grade object-cover" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

/* ───────── Trust & authenticity ───────── */
export function Trust() {
  const pillars = [
    { icon: ShieldCheck, he: "מקורי ונבדק", en: "Authentication", text: "כל פריט עובר בדיקה פיזית של חומרים, תפרים, חותמות ומספרים סידוריים לפני שהוא עולה להשכרה." },
    { icon: ScanSearch, he: "מה שרואים — זה מה שמקבלים", en: "Real Photos", text: "לצד צילומי הסטודיו, כל פריט מצולם גם כמו שהוא, עם מידות מדויקות — בלי הפתעות ביום האירוע." },
    { icon: PackageCheck, he: "נקי, מגוהץ ומוכן", en: "Ready to Wear", text: "ניקוי מקצועי בין השכרה להשכרה. אוספים ערב לפני האירוע, מחזירים למחרת — בלי לכבס." },
    { icon: Sparkles, he: "צנוע ומהודר", en: "Modest by design", text: "כתפיים מכוסות, מחשוף עדין, אורך עד הברך ומטה, בלי בדים שקופים ובלי צמוד מדי. אלגנטי, לא מחמיר." },
  ];
  return (
    <section id="authenticity" className="bg-ivory pb-24 pt-4 md:pb-32" aria-labelledby="trust-title">
      <div className="mx-auto max-w-[1600px] px-6 md:px-12">
        <Chapter n="06" en="Our Promise" title={<span id="trust-title">ההבטחה שלנו</span>} />
        <div className="mt-14 grid gap-px bg-espresso/10 sm:grid-cols-2 lg:grid-cols-4 md:mt-20">
          {pillars.map((p, i) => (
            <Reveal key={p.he} delay={i * 0.08} className="bg-ivory p-8 md:p-10">
              <p.icon strokeWidth={0.9} className="h-9 w-9 text-mocha" />
              <p className="label mt-8 text-right text-taupe" lang="en" dir="ltr">{p.en}</p>
              <h3 className="display mt-2 text-[1.7rem]">{p.he}</h3>
              <p className="mt-3 leading-[1.85] text-mocha">{p.text}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────── Consign CTA ───────── */
export function ConsignBand() {
  return (
    <section className="relative overflow-hidden" aria-labelledby="sell-title">
      <div className="grid md:grid-cols-2">
        <div className="relative aspect-[4/3] md:aspect-auto">
          <Image src="/images/window-rack.jpg" alt="מתלה בגדים מאחורי חלון ראווה" fill sizes="(min-width: 768px) 50vw, 100vw" className="grade object-cover" />
        </div>
        <div className="flex flex-col justify-center bg-linen px-6 py-16 md:px-16 md:py-28 lg:px-24">
          <Reveal>
            <p className="eyebrow text-taupe" dir="ltr" style={{ textAlign: "right" }}>Lend with us</p>
            <h2 id="sell-title" className="display mt-4 text-[2.4rem] md:text-[3.3rem]">
              לכל פריט
              <br />
              <span className="italic text-mocha">מגיע פרק שני.</span>
            </h2>
            <p className="mt-6 max-w-md leading-[1.9] text-mocha">
              ספרי לנו על הפריט שלך — נצלם אותו בסטודיו, נשכיר אותו לאירועים ונדאג לניקוי ולשמירה. את מקבלת חלק מכל השכרה.
            </p>
            <Link href="/lend" className="btn-primary mt-10">להשכיר דרכנו</Link>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
