"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Play, X } from "lucide-react";
import { Reveal } from "../Reveal";

const ease = [0.22, 1, 0.36, 1] as const;

/** The KEREN'S fashion film (AI-generated runway show). On the page: a 20-second silent loop cut from it
 *  (16:9 on computers, a 4:5 centre crop on phones). The full 60-second film, with sound, opens on demand. */
const FILM = {
  teaser: "/videos/show-teaser.mp4",
  teaserMobile: "/videos/show-teaser-mobile.mp4",
  full: "/videos/show-film.mp4",
  poster: "/images/show-poster.jpg",
  posterMobile: "/images/show-poster-mobile.jpg",
};

/**
 * Loads nothing until the band is close to the screen, then plays the loop muted while it is in view
 * and pauses it when it is not. No autoplay for visitors who ask for reduced motion or data saving:
 * they see the still and the "watch the film" button.
 */
export function ShowFilm() {
  const box = useRef<HTMLDivElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState("");
  const [inView, setInView] = useState(false);
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || saveData) return;
    const pick = () => (window.matchMedia("(min-width: 768px)").matches ? FILM.teaser : FILM.teaserMobile);
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSrc(pick()); near.disconnect(); } }, { rootMargin: "200px 0px" });
    const seen = new IntersectionObserver(([e]) => setInView(e.intersectionRatio >= 0.35), { threshold: [0, 0.35] });
    near.observe(el);
    seen.observe(el);
    return () => { near.disconnect(); seen.disconnect(); };
  }, []);

  useEffect(() => {
    const v = vid.current;
    if (!v || !src) return;
    if (inView && !open) void v.play().catch(() => {});
    else v.pause();
  }, [inView, open, src]);

  useEffect(() => {
    if (!open) return;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.documentElement.style.overflow = ""; };
  }, [open]);

  return (
    <section className="relative bg-ink text-ivory" aria-labelledby="film-title">
      <div ref={box} className="relative aspect-[4/5] w-full overflow-hidden md:aspect-video md:max-h-[92svh]">
        <Image src={FILM.posterMobile} alt="" fill sizes="100vw" className="object-cover md:hidden" />
        <Image src={FILM.poster} alt="" fill sizes="100vw" className="hidden object-cover md:block" />
        {src && (
          <video
            ref={vid}
            src={src}
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden
            onPlaying={() => setShown(true)}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[1.4s] ${shown ? "opacity-100" : "opacity-0"}`}
          />
        )}
        {/* Phones: a soft fade into the text below. Computers: shade only in the corner that holds the text. */}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(18_17_15/0)_78%,rgb(18_17_15/0.9)_100%)] md:bg-[linear-gradient(255deg,rgb(18_17_15/0)_55%,rgb(18_17_15/0.55)_100%)]" />
      </div>

      {/* The words sit off the runway: under the film on phones, in the lower corner on computers. */}
      <Reveal className="flex flex-col items-center px-6 pt-4 pb-14 text-center md:absolute md:right-0 md:bottom-0 md:items-start md:px-16 md:pb-16 md:text-right">
        <p lang="en" dir="ltr" className="label text-ivory/70">Fashion Film</p>
        <h2 id="film-title" className="display mt-3 text-[2rem] leading-tight md:text-[2.6rem]">הקולקציה, על המסלול</h2>
        <div className="mt-6 flex items-center gap-8">
          <button type="button" onClick={() => setOpen(true)} className="link-under inline-flex items-center gap-2">
            <Play strokeWidth={1.25} className="h-3.5 w-3.5 fill-ivory" /> לצפייה בסרט המלא
          </button>
          <Link href="/collection" className="link-under opacity-90">לגלות את הקולקציה</Link>
        </div>
      </Reveal>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="סרט האופנה של KEREN'S"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-ink"
          >
            <video src={FILM.full} poster={FILM.poster} autoPlay controls playsInline className="max-h-full w-full object-contain" />
            <button type="button" onClick={() => setOpen(false)} aria-label="סגירה" className="absolute top-[max(1rem,env(safe-area-inset-top))] left-4 grid h-12 w-12 place-items-center rounded-full bg-ivory/85 text-espresso backdrop-blur">
              <X strokeWidth={1.25} className="h-5 w-5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
