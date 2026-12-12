"use client";

import { useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X } from "lucide-react";

const ease = [0.22, 1, 0.36, 1] as const;

/** The KEREN'S fashion film (AI-generated runway show). The home cover plays a 20-second silent loop cut from it
 *  (16:9 on computers, a 9:16 centre crop on phones); the full 60-second film, with sound, opens on demand. */
export const FILM = {
  teaser: "/videos/show-teaser.mp4",
  teaserTall: "/videos/show-teaser-tall.mp4",
  full: "/videos/show-film.mp4",
  poster: "/images/show-poster.jpg",
};

/** The full film over the whole screen: plays with sound, closes with the X or Escape. */
export function FilmLightbox({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.documentElement.style.overflow = ""; };
  }, [open, onClose]);

  return (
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
          <button type="button" onClick={onClose} aria-label="סגירה" className="absolute top-[max(1rem,env(safe-area-inset-top))] left-4 grid h-12 w-12 place-items-center rounded-full bg-ivory/85 text-espresso backdrop-blur">
            <X strokeWidth={1.25} className="h-5 w-5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
