"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X, ArrowLeft, Search, MessageCircle } from "lucide-react";
import { useStore } from "./Store";
import { navLinks } from "./Header";
import { useCatalog } from "@/components/Catalog";
import { getDesigner, getCategory, maisonsOf } from "@/data/catalog";
import { formatPrice } from "@/lib/format";
import { DesignerName } from "./DesignerName";
import { brand, rental } from "@/config/brand";
import { RentalPicker } from "./RentalPicker";
import { submitSiteRequest } from "@/app/(site)/actions";
import { LEAD_KEY } from "./PersonalView";
import { isBooked, requestTotals, whatsappLink, whatsappMessage } from "@/lib/rental";
import { makeRef } from "@/lib/inquiry";
import { hit } from "@/lib/hit";

const ease = [0.22, 1, 0.36, 1] as const;

function useEscape(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [open, close]);
}

/* ───────────────────────── Mobile menu ───────────────────────── */
export function MobileMenu() {
  const { menuOpen, setMenuOpen } = useStore();
  const close = () => setMenuOpen(false);
  useEscape(menuOpen, close);
  // Keren's pick: the first home editorial item (a live item, so the link never 404s); hidden if it is gone.
  const products = useCatalog();
  const pickRef = brand.homeEditorial[0];
  const pickItem = products.find((x) => x.id === pickRef?.id && x.live);
  const pick = pickItem ? { href: `/product/${pickItem.slug}`, img: pickRef.image || pickItem.images.filter(Boolean)[0] } : null;
  const items = [...navLinks, { href: "/fitting", he: "קביעת מדידה", en: "Private Fitting" }, { href: "/terms", he: "תקנון השכרה", en: "Rental Terms" }, { href: "/lend", he: "השכירי דרכנו", en: "Lend with us" }];

  return (
    <AnimatePresence>
      {menuOpen && (
        <motion.div
          id="mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="תפריט"
          initial={{ clipPath: "inset(0 0 100% 0)" }}
          animate={{ clipPath: "inset(0 0 0% 0)" }}
          exit={{ clipPath: "inset(0 0 100% 0)" }}
          transition={{ duration: 0.8, ease }}
          className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-ivory pt-[104px] lg:hidden"
        >
          <nav aria-label="ניווט במובייל" className="px-6">
            <ul>
              {items.map((l, i) => (
                <motion.li
                  key={l.href}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.25 + i * 0.06, duration: 0.8, ease }}
                  className="border-b border-espresso/10"
                >
                  <Link href={l.href} onClick={close} className="flex items-baseline justify-between py-[0.9rem]">
                    <span className="display text-[2rem]">{l.he}</span>
                    <span className="eyebrow text-taupe" dir="ltr">{l.en}</span>
                  </Link>
                </motion.li>
              ))}
            </ul>
          </nav>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.75, duration: 0.8 }}
            className="mt-auto space-y-6 px-6 pt-10 safe-bottom"
          >
            {pick && (
            <Link href={pick.href} onClick={close} className="flex items-center gap-4 bg-cream p-3">
              <div className="relative h-20 w-16 shrink-0 overflow-hidden">
                <Image src={pick.img} alt="" fill sizes="64px" className="grade object-cover object-top" />
              </div>
              <div className="text-sm">
                <p className="eyebrow text-taupe">The Edit</p>
                <p className="mt-1">הבחירה של קרן לשבוע הזה</p>
              </div>
              <ArrowLeft strokeWidth={1.25} className="ms-auto h-4 w-4" />
            </Link>
            )}
            <div className="flex items-center justify-between text-[0.82rem] text-mocha">
              <Link href="/privacy" onClick={close} className="link-luxe">פרטיות</Link>
              <a href="#contact" onClick={close} className="link-luxe">שירות לקוחות</a>
              <a href={brand.instagramUrl} target="_blank" rel="noopener noreferrer" dir="ltr" className="latin link-luxe">{brand.instagramHandle}</a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ───────────────────────── Search ───────────────────────── */
/** Offered only while they find something in the catalog. */
const suggestions = ["Victoria Beckham", "Alberta Ferretti", "שמלת מקסי", "חצאית", "שחור", "חליפה", "בלייזר"];

export function SearchOverlay() {
  const products = useCatalog();
  const { searchOpen, setSearchOpen } = useStore();
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const close = () => setSearchOpen(false);
  useEscape(searchOpen, close);

  useEffect(() => {
    if (searchOpen) setTimeout(() => input.current?.focus(), 350);
    else setQ("");
  }, [searchOpen]);

  const find = (text: string) => {
    const t = text.trim().toLowerCase();
    if (!t) return [];
    return products.filter((p) =>
      [p.nameHe, getDesigner(p.designer).name, p.colorHe, p.materialHe, getCategory(p.category).he, p.modelEn ?? ""].join(" ").toLowerCase().includes(t),
    );
  };
  const results = useMemo(() => find(q).slice(0, 6), [q, products]); // eslint-disable-line react-hooks/exhaustive-deps
  const ideas = useMemo(() => suggestions.filter((s) => find(s).length > 0), [products]); // eslint-disable-line react-hooks/exhaustive-deps
  const designerHits = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? maisonsOf(products).filter((d) => d.name.toLowerCase().includes(t)).slice(0, 4) : [];
  }, [q, products]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    close();
    router.push(`/collection?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <AnimatePresence>
      {searchOpen && (
        <motion.div className="fixed inset-0 z-[60]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
          <div className="absolute inset-0 bg-ink/30 backdrop-blur-sm" onClick={close} aria-hidden />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="חיפוש בבוטיק"
            initial={{ y: "-100%" }}
            animate={{ y: 0 }}
            exit={{ y: "-100%" }}
            transition={{ duration: 0.7, ease }}
            className="relative max-h-[100svh] overflow-y-auto bg-ivory px-5 pb-10 pt-6 md:px-12 md:pb-14"
          >
            <div className="mx-auto max-w-5xl">
              <div className="flex items-center justify-between">
                <span className="eyebrow text-taupe">Search</span>
                <button type="button" onClick={close} aria-label="סגירת החיפוש" className="grid h-11 w-11 place-items-center -me-3">
                  <X strokeWidth={1.25} className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={submit} role="search" className="mt-4 flex items-center gap-4 border-b border-espresso pb-3">
                <Search strokeWidth={1.25} className="h-6 w-6 shrink-0 text-mocha" />
                <label htmlFor="site-search" className="sr-only">חיפוש פריטים, מעצבים וקטגוריות</label>
                <input
                  ref={input}
                  id="site-search"
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="מה תרצי לגלות?"
                  className="display w-full bg-transparent text-[1.75rem] placeholder:text-taupe/60 focus:outline-none md:text-[2.6rem]"
                />
              </form>

              {!q && ideas.length > 0 && (
                <div className="mt-8">
                  <p className="eyebrow-he text-taupe">חיפושים נפוצים</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {ideas.map((s) => (
                      <button key={s} type="button" onClick={() => setQ(s)} className="border border-espresso/20 px-4 py-2 text-sm transition-colors hover:border-espresso">
                        <bdi>{s}</bdi>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {q && (
                <div className="mt-8" aria-live="polite">
                  {designerHits.length > 0 && (
                    <div className="mb-8 flex flex-wrap gap-x-6 gap-y-2">
                      {designerHits.map((d) => (
                        <Link key={d.slug} href={`/collection?designer=${encodeURIComponent(d.slug)}`} onClick={close} className="latin link-luxe text-2xl">
                          <bdi dir="ltr">{d.name}</bdi>
                        </Link>
                      ))}
                    </div>
                  )}
                  {results.length > 0 ? (
                    <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-6">
                      {results.map((p, i) => (
                        <motion.li key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                          <Link href={`/product/${p.slug}`} onClick={close} className="group block">
                            <div className="frame relative aspect-[4/5] overflow-hidden">
                              <Image src={p.images[0]} alt={p.nameHe} fill sizes="200px" className="grade object-cover transition-transform duration-700 group-hover:scale-105" />
                            </div>
                            <DesignerName slug={p.designer} className="mt-2 block text-base" />
                            <p className="line-clamp-1 text-[0.8rem] text-mocha">{p.nameHe}</p>
                            <p className="text-[0.82rem] tabular-nums">{formatPrice(p.rentalPrice)} · השכרה</p>
                          </Link>
                        </motion.li>
                      ))}
                    </ul>
                  ) : (
                    designerHits.length === 0 && (
                      <p className="text-mocha">
                        לא מצאנו פריט שמתאים ל־<bdi>„{q}”</bdi>. נסי שם מעצב, צבע או סוג פריט.
                      </p>
                    )
                  )}
                  {results.length > 0 && (
                    <button type="button" onClick={submit} className="link-luxe mt-8 inline-flex items-center gap-2 text-sm">
                      לכל התוצאות בקולקציה <ArrowLeft strokeWidth={1.25} className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ───────────────────────── Rental request drawer ───────────────────────── */
export function BagDrawer() {
  const products = useCatalog();
  const { bagOpen, setBagOpen, bag, removeFromBag, notify, eventDate, extraDays } = useStore();
  const close = () => setBagOpen(false);
  useEscape(bagOpen, close);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [agree, setAgree] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  // Came from her personal inquiry link: fill in her details and join the request to that inquiry.
  const [leadToken, setLeadToken] = useState<string | undefined>();
  useEffect(() => {
    if (!bagOpen) return;
    try {
      const l = JSON.parse(localStorage.getItem(LEAD_KEY) || "null") as { token?: string; name?: string; phone?: string } | null;
      if (!l?.token) return;
      setLeadToken(l.token);
      setName((v) => v || l.name || "");
      setPhone((v) => v || l.phone || "");
    } catch { /* ignore */ }
  }, [bagOpen]);
  const items = bag.map((id) => products.find((p) => p.id === id)).filter(Boolean) as typeof products;
  const t = requestTotals(items, extraDays);
  // One request id per request content (made here, so WhatsApp opens on the tap itself): a second
  // tap finds the request already saved; a changed bag / date is a new request.
  const refs = useRef(new Map<string, string>());
  const honeypot = useRef<HTMLInputElement>(null);
  const conflicts = eventDate ? items.filter((p) => isBooked(p, eventDate, extraDays)) : [];
  const hasLive = items.some((p) => p.live);
  const phoneOk = /^0\d{8,9}$/.test(phone.replace(/\D/g, ""));
  const ready = items.length > 0 && !!eventDate && conflicts.length === 0 && agree && (!hasLive || (phoneOk && !!name.trim()));

  const send = () => {
    if (!eventDate) return notify("חסר תאריך אירוע", "בחרי תאריך כדי שנוכל לבדוק זמינות.");
    if (conflicts.length) return notify("יש פריט שמשוריין בתאריך הזה", "הסירי אותו או בחרי תאריך אחר.");
    if (hasLive && (!name.trim() || !phoneOk)) return notify("נא למלא שם וטלפון", "כדי שקרן תוכל לחזור אלייך.");
    if (!agree) return notify("נא לאשר את תקנון ההשכרה");
    const sig = [items.map((p) => p.id).sort().join(","), eventDate, extraDays, phone.replace(/\D/g, "")].join("|");
    const ref = refs.current.get(sig) ?? makeRef();
    refs.current.set(sig, ref);
    if (hasLive) {
      // Save the request in Keren's app (fire-and-forget, so WhatsApp still opens on iOS).
      submitSiteRequest({ productIds: items.map((p) => p.id), eventDate, extraDays, name: name.trim(), phone, leadToken, ref, website: honeypot.current?.value })
        .then((r) => {
          if (!r.ok) notify("הבקשה לא נשמרה באתר", `${r.error} ההודעה בוואטסאפ עדיין תגיע לקרן.`);
          else { hit("request"); if (leadToken) try { localStorage.removeItem(LEAD_KEY); } catch { /* ignore */ } }
        })
        .catch(() => notify("הבקשה לא נשמרה באתר", "ההודעה בוואטסאפ עדיין תגיע לקרן."));
    }
    const text = whatsappMessage(items, eventDate, extraDays, name.trim(), hasLive ? ref : "");
    const link = whatsappLink(text);
    if (link) { hit("whatsapp"); window.open(link, "_blank", "noopener"); }
    else setPreview(text);
  };

  return (
    <AnimatePresence>
      {bagOpen && (
        <motion.div className="fixed inset-0 z-[60]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]" onClick={close} aria-hidden />
          {/* RTL: drawer slides in from the left (inline-end) edge */}
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="בקשת השכרה"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ duration: 0.7, ease }}
            className="absolute inset-y-0 left-0 flex w-full max-w-[440px] flex-col bg-ivory"
          >
            <div className="flex items-center justify-between border-b border-espresso/10 px-6 py-5">
              <div>
                <h2 className="display text-2xl">בקשת השכרה</h2>
                <p className="text-[0.8rem] text-taupe">{items.length === 0 ? "ריקה לעת עתה" : `${items.length} ${items.length === 1 ? "פריט" : "פריטים"} · תשובה מקרן בוואטסאפ`}</p>
              </div>
              <button type="button" onClick={close} aria-label="סגירה" className="grid h-11 w-11 place-items-center -me-3">
                <X strokeWidth={1.25} className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <p className="display text-[1.6rem]">עוד לא בחרת פריט</p>
                  <p className="mt-2 max-w-[18rem] text-sm text-mocha">כל פריט קיים בעותק אחד בלבד, ולכן כדאי לשריין מוקדם לתאריך שלך.</p>
                  <Link href="/collection" onClick={close} className="btn-outline mt-8">לגלות את הקולקציה</Link>
                </div>
              ) : preview ? (
                <div className="py-6">
                  <p className="display text-[1.5rem]">ההודעה מוכנה</p>
                  <p className="mt-2 text-[0.85rem] text-mocha">באתר האמיתי הכפתור פותח וואטסאפ עם ההודעה הזו לקרן. באב-הטיפוס מספר הוואטסאפ עוד לא הוגדר, ולכן שום דבר לא נשלח.</p>
                  <pre dir="rtl" className="mt-5 whitespace-pre-wrap bg-cream p-4 font-[inherit] text-[0.85rem] leading-[1.8]">{preview}</pre>
                  <button type="button" onClick={() => setPreview(null)} className="btn-outline mt-5 w-full">חזרה לבקשה</button>
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-espresso/10">
                    <AnimatePresence initial={false}>
                      {items.map((p) => (
                        <motion.li key={p.id} layout exit={{ opacity: 0, height: 0 }} className="flex gap-4 py-5">
                          <Link href={`/product/${p.slug}`} onClick={close} className="frame relative h-[120px] w-24 shrink-0 overflow-hidden">
                            <Image src={p.images[0]} alt={p.nameHe} fill sizes="96px" className="grade object-cover" />
                          </Link>
                          <div className="flex flex-1 flex-col">
                            <DesignerName slug={p.designer} className="text-lg leading-tight" />
                            <p className="text-[0.85rem] text-mocha">{p.nameHe}</p>
                            {p.size && <p className="text-[0.78rem] text-taupe">מידה: <bdi>{p.size}</bdi></p>}
                            {eventDate && isBooked(p, eventDate, extraDays) && <p className="text-[0.78rem] text-[#9a6650]">משוריין בתאריך שבחרת</p>}
                            <div className="mt-auto flex items-end justify-between">
                              <span className="tabular-nums">{formatPrice(p.rentalPrice)}</span>
                              <button type="button" onClick={() => removeFromBag(p.id)} className="link-luxe text-[0.78rem] text-mocha">הסרה</button>
                            </div>
                          </div>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                  <div className="border-t border-espresso/10 py-6">
                    <RentalPicker />
                {/* Bots fill every field; people never see this one. */}
                <input ref={honeypot} name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
                <label className="mt-6 block">
                  <span className="sr-only">שם מלא</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder={hasLive ? "שם מלא *" : "שם מלא (לא חובה)"} autoComplete="name" className="h-11 w-full border-b border-espresso/25 bg-transparent text-[0.92rem] focus:border-espresso focus:outline-none" />
                </label>
                {hasLive && (
                  <label className="mt-3 block">
                    <span className="sr-only">טלפון</span>
                    <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="טלפון *" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" className="h-11 w-full border-b border-espresso/25 bg-transparent text-right text-[0.92rem] focus:border-espresso focus:outline-none" />
                  </label>
                )}
                <label className="mt-4 flex cursor-pointer items-start gap-3 text-[0.82rem] text-mocha">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-4 w-4 accent-[#2a1d15]" />
                  <span>קראתי ואני מסכימה ל<Link href="/terms" onClick={close} className="link-luxe text-espresso">תקנון ההשכרה</Link>, כולל ביטול בתוך {rental.freeCancelHours} שעות.</span>
                </label>
                <p className="mt-3 text-[0.78rem] text-taupe">הפרטים נשמרים אצל קרן לטיפול בבקשה. <Link href="/privacy" onClick={close} className="link-luxe">מדיניות הפרטיות</Link></p>
                  </div>
                </>
              )}
            </div>

            {items.length > 0 && !preview && (
              <div className="border-t border-espresso/10 px-6 pt-4 safe-bottom">
                <dl className="space-y-1 text-[0.88rem]">
                  <div className="hidden justify-between sm:flex"><dt className="text-mocha">השכרה</dt><dd className="tabular-nums">{formatPrice(t.full)}</dd></div>
                  {t.discount > 0 && <div className="flex justify-between text-[#7a5a1e]"><dt>מחיר חליפה מלאה</dt><dd className="tabular-nums">−{formatPrice(t.discount)}</dd></div>}
                  {t.extras > 0 && <div className="hidden justify-between sm:flex"><dt className="text-mocha">ימים נוספים</dt><dd className="tabular-nums">{formatPrice(t.extras)}</dd></div>}
                  <div className="flex items-baseline justify-between sm:pt-1"><dt>סה״כ לתשלום מראש</dt><dd className="display text-2xl tabular-nums">{formatPrice(t.total)}</dd></div>
                </dl>
                <p className="mt-0.5 text-[0.72rem] text-taupe">ובעת האיסוף: מסגרת ביטחון בגובה {formatPrice(t.hold)}, שמשתחררת עם ההחזרה.</p>
                <button type="button" onClick={send} aria-disabled={!ready} className={`btn-primary mt-3 w-full ${ready ? "" : "opacity-50"}`}>
                  <MessageCircle strokeWidth={1.25} className="h-4 w-4" /> שליחת בקשה בוואטסאפ
                </button>
                <p className="mt-2 text-center text-[0.72rem] text-taupe">לא יתבצע חיוב · הבקשה נפתחת בוואטסאפ ונשלחת לקרן רק אחרי שתלחצי שליחה</p>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ───────────────────────── Toasts ───────────────────────── */
export function Toasts() {
  const { toasts, dismiss } = useStore();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex flex-col items-center gap-2 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:items-start md:px-8" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.5, ease }}
            className="pointer-events-auto flex w-full max-w-sm items-start gap-4 bg-espresso px-5 py-4 text-ivory shadow-[0_20px_60px_-20px_rgba(28,19,13,0.5)]"
          >
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-champagne" />
            <div className="flex-1">
              <p className="text-[0.92rem]">{t.title}</p>
              {t.body && <p className="mt-0.5 text-[0.8rem] text-ivory/65">{t.body}</p>}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="סגירה" className="-m-1 p-1 text-ivory/60 hover:text-ivory">
              <X strokeWidth={1.25} className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
