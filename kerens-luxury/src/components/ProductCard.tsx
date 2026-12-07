"use client";

import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/data/types";
import { formatPrice, cn } from "@/lib/format";
import { DesignerName } from "./DesignerName";
import { WishButton } from "./WishButton";

export function ProductCard({ p, priority = false, sizes, className }: { p: Product; priority?: boolean; sizes?: string; className?: string }) {
  const isNew = p.addedDaysAgo <= 5;
  const sz = sizes ?? "(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw";
  return (
    <article className={cn("group relative", className)}>
      <Link href={`/product/${p.slug}`} className="block" aria-label={`${p.nameHe} — השכרה ${formatPrice(p.rentalPrice)}`}>
        <div className="frame relative aspect-[4/5] overflow-hidden">
          <Image
            src={p.images[0]}
            alt={p.nameHe}
            fill
            priority={priority}
            sizes={sz}
            className="grade object-cover transition-transform duration-[1.6s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.035]"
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
          {/* Inner hairline — gives every photo the same finished edge */}
          <span className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-espresso/[0.06]" aria-hidden />
          {isNew && <span className="tag absolute top-3 right-3">חדש</span>}
          {/* Desktop hover cue */}
          <span className="absolute inset-x-3 bottom-3 hidden translate-y-2 items-center justify-center bg-ivory/92 py-3 text-[0.8rem] tracking-[0.14em] opacity-0 backdrop-blur-sm transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100 md:flex">
            לבחירת תאריך
          </span>
        </div>
        <div className="mt-4 text-center">
          {/* Long maison names (Victoria Beckham, Alexander McQueen) wrap to a second line instead of being cut off */}
          <p className="px-1 text-[1.02rem] leading-[1.2] font-medium tracking-[0.03em] [text-wrap:balance] sm:text-[1.12rem] md:text-[1.2rem] md:tracking-[0.06em]">
            <DesignerName slug={p.designer} />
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
