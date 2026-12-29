"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Check, MessageCircle } from "lucide-react";
import { submitInquiry } from "@/app/(site)/actions";
import { makeRef } from "@/lib/inquiry";
import { whatsappLink, todayISO } from "@/lib/rental";
import { hit } from "@/lib/hit";
import { brand } from "@/config/brand";
import { cn } from "@/lib/format";

const field = "h-14 w-full border-b border-espresso/25 bg-transparent transition-colors focus:border-espresso focus:outline-none";
const SLOTS = ["בוקר", "צהריים", "ערב", "סוף שבוע"];

type Item = { code: string; name: string; image?: string; size?: string };

export function FittingView({ item }: { item?: Item }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [ref] = useState(makeRef); // one id per visit: a second tap does not create a second inquiry
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [slots, setSlots] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const phone = get("phone");
    const err: Record<string, boolean> = {};
    if (!get("name")) err.name = true;
    if (!/^0\d{8,9}$/.test(phone.replace(/\D/g, "").replace(/^972/, "0"))) err.phone = true;
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) err.email = true;
    setErrors(err);
    if (Object.keys(err).length) return;

    const times = [slots.join(", "), get("days")].filter(Boolean).join(" · ");
    const fields = {
      ref,
      name: get("name"),
      phone,
      email: email.trim() || undefined,
      eventDate: get("event") || undefined,
      wanted: get("wanted") || undefined,
      times: times || undefined,
      item: item ? { code: item.code, name: item.name } : undefined,
    };
    // Goes straight into Keren's app; she replies to the customer from there.
    setSending(true);
    setFailed(null);
    submitInquiry({ ...fields, item: item?.code, consent: f.get("consent") === "1", website: get("website") })
      .then((r) => {
        if (!r.ok) { setFailed(r.error); return; }
        hit("request");
        // Straight on to her personal page: pick a fitting time, or go on to rent.
        if (r.token) { router.push(`/i/${r.token}`); return; }
        setSent(fields.name.split(" ")[0]);
        window.scrollTo({ top: 0, behavior: "smooth" });
      })
      .catch(() => setFailed("לא הצלחנו לשלוח. בדקי את החיבור ונסי שוב, או כתבי לקרן בוואטסאפ."))
      .finally(() => setSending(false));
  };

  return (
    <div className="pt-[calc(64px+34px)] md:pt-[calc(76px+34px)]">
      <section className="px-6 pt-12 pb-20 md:pt-20 md:pb-28">
        <div className="mx-auto max-w-2xl">
          <AnimatePresence mode="wait">
            {sent ? (
              <motion.div key="ok" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-center" role="status">
                <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-espresso"><Check strokeWidth={1} className="h-7 w-7" /></span>
                <h1 className="display mt-6 text-[2.4rem]">תודה{sent ? `, ${sent}` : ""}. קיבלנו.</h1>
                <p className="mx-auto mt-3 max-w-md leading-[1.9] text-mocha">
                  הפרטים הגיעו לקרן. היא תחזור אלייך בוואטסאפ לתיאום מועד המדידה בשואורום.
                </p>
                <Link href="/collection" className="btn-primary mt-8 inline-flex">בינתיים, לקולקציה</Link>
              </motion.div>
            ) : (
              <motion.form key="form" exit={{ opacity: 0 }} noValidate onSubmit={submit}>
                <p className="eyebrow text-taupe" dir="ltr" style={{ textAlign: "right" }}>Private fitting</p>
                <h1 className="display mt-4 text-[2.6rem] md:text-[3.6rem]">קביעת מדידה בשואורום</h1>
                <p className="mt-4 max-w-lg text-[1.02rem] leading-[1.9] text-mocha">
                  ספרי לנו על האירוע ומה את מחפשת, ובשלב הבא תבחרי מועד פנוי למדידה. קרן תכין לך כמה אפשרויות. {brand.showroomHe}.
                </p>

                {item && (
                  <div className="mt-8 flex items-center gap-4 border-y border-espresso/10 py-4">
                    {item.image && (
                      <div className="frame relative h-[96px] w-[76px] shrink-0 overflow-hidden">
                        <Image src={item.image} alt="" fill sizes="76px" className="grade object-cover" />
                      </div>
                    )}
                    <div>
                      <p className="text-[0.8rem] text-taupe">רוצה למדוד את</p>
                      <p>{item.name}</p>
                      {item.size && <p className="text-[0.85rem] text-taupe">מידה <bdi>{item.size}</bdi></p>}
                    </div>
                  </div>
                )}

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
                    <span className="text-[0.85rem] text-taupe">אימייל (לא חובה)</span>
                    <input name="email" type="email" inputMode="email" autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className={cn(field, "text-right", errors.email && "border-[#b07a62]")} aria-invalid={errors.email} />
                  </label>
                  <label className="block">
                    <span className="text-[0.85rem] text-taupe">תאריך האירוע</span>
                    <input name="event" type="date" min={todayISO()} className={field} />
                  </label>
                  <label className="block md:col-span-2">
                    <span className="text-[0.85rem] text-taupe">מה את מחפשת?</span>
                    <textarea name="wanted" rows={2} placeholder="סוג האירוע, שמלה או חליפה, צבע, מידה…" className="w-full resize-none border-b border-espresso/25 bg-transparent py-3 placeholder:text-taupe/60 focus:border-espresso focus:outline-none" />
                  </label>
                  <div className="md:col-span-2">
                    <span className="text-[0.85rem] text-taupe">מתי נוח לך להגיע?</span>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {SLOTS.map((s) => {
                        const on = slots.includes(s);
                        return (
                          <button key={s} type="button" aria-pressed={on} onClick={() => setSlots((x) => (on ? x.filter((y) => y !== s) : [...x, s]))}
                            className={cn("border px-4 py-2 text-[0.88rem] transition-colors", on ? "border-espresso bg-espresso text-ivory" : "border-espresso/25 hover:border-espresso")}>
                            {s}
                          </button>
                        );
                      })}
                    </div>
                    <input name="days" placeholder="ימים או שעות שנוחים לך (לא חובה)" className={cn(field, "mt-2 placeholder:text-taupe/60")} />
                  </div>
                </div>

                {/* Honeypot: hidden from people, filled by bots */}
                <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />

                {email.trim() && (
                  <label className="mt-8 flex cursor-pointer items-start gap-3 text-[0.88rem] text-mocha">
                    <input type="checkbox" name="consent" value="1" className="mt-1 h-4 w-4 accent-[#2a1d15]" />
                    <span>אשמח לקבל במייל את המכתב החודשי של {brand.name}: פריטים חדשים, השראה לאירועים והזמנות לערבי מדידה. אפשר להסיר בכל עת.</span>
                  </label>
                )}

                {Object.keys(errors).length > 0 && <p className="mt-6 text-[0.88rem] text-[#9a6650]" role="alert">{errors.email ? "כתובת האימייל לא תקינה." : "נא למלא שם ומספר טלפון תקין."}</p>}
                {failed && <p className="mt-6 text-[0.88rem] text-[#9a6650]" role="alert">{failed}</p>}
                <button type="submit" disabled={sending} className="btn-primary mt-10 w-full md:w-auto disabled:opacity-60">
                  {sending ? "שולחת…" : "המשך לבחירת מועד"}
                </button>
                <p className="mt-3 text-[0.75rem] text-taupe">
                  הפרטים נשמרים אצלנו רק כדי לתאם איתך את המדידה. <Link href="/privacy" className="link-luxe text-mocha">מדיניות הפרטיות</Link>. מעדיפה לכתוב?{" "}
                  <a href={whatsappLink("היי קרן, אשמח לקבוע מדידה בשואורום") ?? "#"} target="_blank" rel="noopener noreferrer" className="link-luxe inline-flex items-center gap-1 text-mocha">
                    <MessageCircle strokeWidth={1.25} className="h-3.5 w-3.5" /> וואטסאפ לקרן
                  </a>
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </section>
    </div>
  );
}
