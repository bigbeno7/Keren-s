"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import Link from "next/link";
import { Check, MessageCircle } from "lucide-react";
import { categories, designers } from "@/data/catalog";
import { submitLendOffer } from "@/app/(site)/actions";
import { makeRef } from "@/lib/inquiry";
import { whatsappLink } from "@/lib/rental";
import { hit } from "@/lib/hit";
import { Reveal } from "./Reveal";
import { cn } from "@/lib/format";

const steps = [
  { n: "01", he: "מספרות לנו", text: "ממלאות טופס קצר, ושולחות לקרן תמונות בוואטסאפ." },
  { n: "02", he: "הצעה אישית", text: "קרן חוזרת אלייך, ויחד מחליטות על מחיר ההשכרה ועל חלוקת ההכנסה." },
  { n: "03", he: "בדיקה וצילום", text: "מביאות את הפריט לסטודיו. קרן בודקת אותו ומצלמת לאתר." },
  { n: "04", he: "הכנסה מכל השכרה", text: "על כל השכרה את מקבלת את חלקך, לפי מה שסיכמתן." },
];

const field = "h-14 w-full border-b border-espresso/25 bg-transparent transition-colors focus:border-espresso focus:outline-none";

export function SellView() {
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [ref, setRef] = useState(makeRef);
  const [offer, setOffer] = useState("");
  const formSection = useRef<HTMLElement>(null);

  // The thank-you note is much shorter than the form, so without this the page lands on the footer
  useEffect(() => { if (sent) formSection.current?.scrollIntoView({ block: "start" }); }, [sent]);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const err: Record<string, boolean> = {};
    ["name", "phone", "category", "designer"].forEach((k) => { if (!String(f.get(k) ?? "").trim()) err[k] = true; });
    setErrors(err);
    if (Object.keys(err).length) return;
    const get = (k: string) => String(f.get(k) ?? "").trim();
    setSending(true);
    setFailed(null);
    submitLendOffer({ ref, name: get("name"), phone: get("phone"), category: get("category"), designer: get("designer"), size: get("size"), notes: get("notes"), website: get("website") })
      .then((r) => {
        if (!r.ok) { setFailed(r.error); return; }
        hit("request");
        setOffer([get("designer"), get("size") && `מידה ${get("size")}`].filter(Boolean).join(", "));
        setRef(makeRef());
        setSent(true);
      })
      .catch(() => setFailed("לא הצלחנו לשלוח. בדקי את החיבור ונסי שוב, או כתבי לקרן בוואטסאפ."))
      .finally(() => setSending(false));
  };

  return (
    <div className="pt-[calc(64px+34px)] md:pt-[calc(76px+34px)]">
      <section className="relative grid lg:grid-cols-2">
        <div className="relative aspect-[4/3] lg:aspect-auto lg:min-h-[86svh]">
          <Image src="/images/story-atelier.jpg" alt="בגדים תלויים על מתלה עץ בסטודיו מואר" fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="grade object-cover" />
        </div>
        <div className="flex flex-col justify-center px-6 py-14 md:px-16 lg:px-20">
          <p className="eyebrow text-taupe" dir="ltr" style={{ textAlign: "right" }}>Lend with KEREN’S</p>
          <h1 className="display mt-4 text-[2.9rem] md:text-[4.6rem]">
            השכירי דרכנו.
            <br />
            <span className="italic text-mocha">בלי להתעסק.</span>
          </h1>
          <p className="mt-6 max-w-md text-[1.05rem] leading-[1.9] text-mocha">
            פריט יוקרה שתלוי בארון יכול לעבוד בשבילך. אנחנו דואגות לצילום, להשכרה, לניקוי ולשמירה — את רק בוחרת מה לשתף.
          </p>
          <ol className="mt-10 grid gap-6 sm:grid-cols-2">
            {steps.map((s) => (
              <li key={s.n} className="border-t border-espresso/15 pt-4">
                <span className="latin text-xl text-champagne">{s.n}</span>
                <p className="mt-1 font-medium">{s.he}</p>
                <p className="mt-1 text-[0.9rem] text-mocha">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section ref={formSection} className="bg-cream px-6 py-20 md:py-28">
        <div className="mx-auto max-w-2xl">
          <AnimatePresence mode="wait">
            {sent ? (
              <motion.div key="ok" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-center" role="status">
                <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-espresso"><Check strokeWidth={1} className="h-7 w-7" /></span>
                <h2 className="display mt-6 text-[2.4rem]">תודה, קיבלנו.</h2>
                <p className="mx-auto mt-3 max-w-md text-mocha">הפרטים הגיעו לקרן. נשאר רק לשלוח לה תמונות של הפריט בוואטסאפ.</p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  <a href={whatsappLink(`היי קרן, מילאתי את הטופס ״השכירי דרכנו״${offer ? ` (${offer})` : ""}. מצורפות תמונות של הפריט:`) ?? "#"} target="_blank" rel="noopener noreferrer" className="btn-primary"><MessageCircle strokeWidth={1.25} className="h-4 w-4" /> שליחת תמונות בוואטסאפ</a>
                  <button type="button" onClick={() => setSent(false)} className="btn-outline">פריט נוסף</button>
                </div>
              </motion.div>
            ) : (
              <motion.form key="form" exit={{ opacity: 0 }} noValidate onSubmit={submit}>
                <Reveal>
                  <h2 className="display text-[2.2rem] md:text-[2.8rem]">ספרי לנו על הפריט</h2>
                  <p className="mt-2 text-mocha">הפרטים מגיעים ישר לקרן. בלי התחייבות.</p>
                </Reveal>
                <div className="mt-10 grid gap-x-8 gap-y-6 md:grid-cols-2">
                  <label className="block">
                    <span className="text-[0.85rem] text-taupe">שם מלא *</span>
                    <input name="name" autoComplete="name" className={cn(field, errors.name && "border-[#b07a62]")} aria-invalid={errors.name} />
                  </label>
                  <label className="block">
                    <span className="text-[0.85rem] text-taupe">טלפון *</span>
                    <input name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" className={cn(field, "text-right", errors.phone && "border-[#b07a62]")} aria-invalid={errors.phone} />
                  </label>
                  <label className="block">
                    <span className="text-[0.85rem] text-taupe">סוג הפריט *</span>
                    <select name="category" defaultValue="" className={cn(field, "appearance-none", errors.category && "border-[#b07a62]")} aria-invalid={errors.category}>
                      <option value="" disabled>בחרי…</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.he}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[0.85rem] text-taupe">בית אופנה *</span>
                    <input name="designer" list="designer-list" dir="auto" className={cn(field, errors.designer && "border-[#b07a62]")} aria-invalid={errors.designer} />
                    <datalist id="designer-list">{designers.map((d) => <option key={d.slug} value={d.name} />)}</datalist>
                  </label>
                  <label className="block">
                    <span className="text-[0.85rem] text-taupe">מידה</span>
                    <input name="size" dir="auto" className={field} />
                  </label>
                  <label className="block md:col-span-2">
                    <span className="text-[0.85rem] text-taupe">ספרי לנו עוד (צבע, מצב, מתי נקנה)</span>
                    <textarea name="notes" rows={3} className="w-full resize-none border-b border-espresso/25 bg-transparent py-3 focus:border-espresso focus:outline-none" />
                  </label>
                </div>
                {/* Honeypot: hidden from people, filled by bots */}
                <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
                {Object.keys(errors).length > 0 && <p className="mt-6 text-[0.88rem] text-[#9a6650]" role="alert">נא למלא את השדות המסומנים בכוכבית.</p>}
                {failed && <p className="mt-6 text-[0.88rem] text-[#9a6650]" role="alert">{failed}</p>}
                <button type="submit" disabled={sending} className="btn-primary mt-10 w-full md:w-auto disabled:opacity-60">{sending ? "שולחת…" : "שליחה לקרן"}</button>
                <p className="mt-3 text-[0.78rem] text-taupe">הפרטים נשמרים אצל קרן רק כדי לחזור אלייך. <Link href="/privacy" className="link-luxe">מדיניות הפרטיות</Link></p>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </section>
    </div>
  );
}
