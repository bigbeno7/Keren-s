"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { Product } from "@/data/types";
import { formatPrice, cn } from "@/lib/format";
import { DesignerName } from "./DesignerName";
import { getDesigner } from "@/data/catalog";
import { WishButton } from "./WishButton";

/** Font size that fits the name on one line: capitals are wider than lower case. */
function nameSize(name: string) {
  const em = [...name].reduce((w, ch) => w + (ch === " " ? 0.26 : ch >= "A" && ch <= "Z" ? 0.64 : 0.46), 0) || 1;
  return `min(1.2rem, ${(94 / em).toFixed(2)}cqw)`;
}

export function ProductCard({ p, priority = false, sizes, className, swipe = true }: { p: Product; priority?: boolean; sizes?: string; className?: string; swipe?: boolean }) {
  const isNew = p.addedDaysAgo <= 5;
  const sz = sizes ?? "(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw";
  // Phone: swipe through the photos right in the grid (desktop keeps the hover cross-fade).
  const pics = p.images.filter(Boolean).slice(0, 6);
  const carousel = swipe && pics.length > 1;
  const [shown, setShown] = useState(0);
  return (
    <article className={cn("group relative", className)}>
      <Link href={`/product/${p.slug}`} className="block" aria-label={`${p.nameHe} — השכרה ${formatPrice(p.rentalPrice)}`}>
        <div className="frame relative aspect-[4/5] overflow-hidden">
          {carousel && (
            <>
              <div
                className="no-scrollbar absolute inset-0 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain md:hidden"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  setShown(Math.round(Math.abs(el.scrollLeft) / el.clientWidth));
                }}
              >
                {pics.map((src, i) => (
                  <div key={src + i} className="relative h-full w-full shrink-0 snap-center snap-always">
                    <Image src={src} alt={i === 0 ? p.nameHe : ""} fill priority={priority && i === 0} sizes={sz} className="grade object-cover" />
                  </div>
                ))}
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center gap-1 md:hidden" aria-hidden>
                {pics.map((_, i) => (
                  <span key={i} className={cn("h-[2px] rounded-full transition-all duration-500", shown === i ? "w-5 bg-espresso/80" : "w-2.5 bg-espresso/25")} />
                ))}
              </div>
            </>
          )}
          <Image
            src={p.images[0]}
            alt={p.nameHe}
            fill
            priority={priority}
            sizes={sz}
            className={cn(carousel && "max-md:hidden", "grade object-cover transition-transform duration-[1.6s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.035]")}
          />
          {/* Second image cross-fades in on hover (desktop) */}
          {p.images[1] && (
            <Image
              src={p.images[1]}
              alt=""
              aria-hidden
              fill
              sizes={sz}
              className="grade hidden object-cover opacity-0 transition-opacity duration-700 group-hover:opacity-100 md:block"
            />
          )}
          {isNew && <span className="tag absolute top-3 right-3">חדש</span>}
          {/* Desktop hover cue */}
          <span className="absolute inset-x-3 bottom-3 hidden translate-y-2 items-center justify-center bg-ivory/92 py-3 text-[0.8rem] tracking-[0.14em] opacity-0 backdrop-blur-sm transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100 md:flex">
            לבחירת תאריך
          </span>
        </div>
        <div className="mt-4 text-center">
          {/* Maison name always on one line so every card in a row lines up:
              long names (VVB Victoria Beckham) shrink to fit the card width. */}
          <p className="@container overflow-hidden px-1 whitespace-nowrap">
            <span className="block leading-[1.25] font-medium tracking-[0.03em] md:tracking-[0.05em]" style={{ fontSize: nameSize(getDesigner(p.designer).name) }}>
              <DesignerName slug={p.designer} />
            </span>
          </p>
          <h3 className="mt-1 line-clamp-1 px-1 text-[0.88rem] text-mocha">{p.nameHe}</h3>
          <p className="mt-2 flex items-center justify-center gap-2 text-[0.92rem] tabular-nums">
            <span className="font-medium">{formatPrice(p.rentalPrice)}</span>
            <span className="h-[3px] w-[3px] rotate-45 bg-champagne" aria-hidden />
            <span className="text-[0.78rem] tracking-[0.04em] text-taupe">להשכרה</span>
          </p>
        </div>
      </Link>
      <WishButton id={p.id} name={p.nameHe} className="absolute top-2 left-2" />
    </article>
  );
}
