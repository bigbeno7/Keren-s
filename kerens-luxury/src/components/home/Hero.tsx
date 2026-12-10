"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { brand } from "@/config/brand";

const ease = [0.22, 1, 0.36, 1] as const;
/** Default cover (AI-generated, approved by Ben 2026-12-10): the Nili Lotan ivory slip dress KR-ZH4D4GIC with the
 *  Polo Ralph Lauren navy blazer KR-XWTPA2TY. A photo chosen in the admin settings replaces it. */
const FALLBACK = "/images/hero-cover-ai.jpg";
const FALLBACK_MOBILE = "/images/hero-cover-ai-mobile.jpg";

/**
 * Full-bleed editorial cover (Loulou de Saison): one photograph, the wordmark in the header above it,
 * an italic Latin season line and a quiet underlined call to action, centred at the bottom.
 * The photo is chosen by Keren in the admin settings; a separate portrait crop can be set for phones.
 */
export function Hero({ image, imageMobile }: { image?: string; imageMobile?: string }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "14%"]);
  const fade = useTransform(scrollYProgress, [0, 0.5], [1, 0]);
  const wide = image || FALLBACK;
  const tall = imageMobile || (image ? "" : FALLBACK_MOBILE);

  return (
    <section ref={ref} className="relative h-[100svh] min-h-[600px] overflow-hidden bg-ink text-ivory" aria-label="שער">
      <motion.div style={{ y }} className="absolute inset-0">
        <motion.div className="absolute inset-0" initial={{ scale: 1.06, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 2.2, ease }}>
          <Image
            src={wide}
            alt="KEREN'S — השכרת אופנת מעצבים לאירועים"
            fill
            priority
            sizes="100vw"
            className={tall ? "hidden object-cover object-[50%_35%] md:block" : "object-cover object-[50%_35%]"}
          />
          {tall && <Image src={tall} alt="" aria-hidden fill priority sizes="100vw" className="object-cover object-[50%_30%] md:hidden" />}
        </motion.div>
      </motion.div>
      {/* Legibility only: a soft shade under the header and under the title, the middle stays clear */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(18_17_15/0.42)_0%,rgb(18_17_15/0)_24%,rgb(18_17_15/0)_55%,rgb(18_17_15/0.5)_100%)]" />

      <motion.div
        style={{ opacity: fade }}
        className="relative z-10 flex h-full flex-col items-center justify-end px-6 pb-[max(3rem,env(safe-area-inset-bottom))] text-center md:pb-20"
      >
        <motion.p
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.4, delay: 0.5, ease }}
          lang="en"
          dir="ltr"
          className="latin text-[3.3rem] leading-none font-normal italic md:text-[5.6rem]"
        >
          {brand.seasonEn}
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.4, delay: 0.75, ease }}
          className="display mt-4 text-[1.15rem] font-light tracking-[0.02em] md:text-[1.35rem]"
        >
          שמלות ופריטי מעצבים להשכרה, לאירוע אחד מושלם
        </motion.h1>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2, delay: 1.1 }}
          className="mt-6 flex items-center gap-8 md:mt-8"
        >
          <Link href="/collection" className="link-under">לגלות את הקולקציה</Link>
          <Link href="/fitting" className="link-under opacity-90">קביעת מדידה</Link>
        </motion.div>
      </motion.div>
    </section>
  );
}
