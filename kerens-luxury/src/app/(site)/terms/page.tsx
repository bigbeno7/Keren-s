import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
import { termsSections } from "@/lib/terms";

export const metadata: Metadata = { title: "תקנון השכרה", alternates: { canonical: "/terms" } };

export default function Page() {
  const sections = termsSections();
  return (
    <div className="pt-[calc(64px+34px)] md:pt-[calc(76px+34px)]">
      <article className="mx-auto max-w-2xl px-6 py-16 md:py-24">
        <p className="eyebrow text-taupe" dir="ltr">Rental Terms</p>
        <h1 className="display mt-4 text-[2.8rem] md:text-[3.8rem]">תקנון השכרה</h1>
        {sections.map((s, i) => (
          <section key={s.title} className="mt-12">
            <h2 className="flex items-baseline gap-3 text-[1.35rem]">
              <span className="latin text-[1rem] text-champagne tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              <span className="display">{s.title}</span>
            </h2>
            <ul className="mt-4 space-y-3 border-s border-espresso/10 ps-6 leading-[1.9] text-mocha">
              {s.items.map((it, j) => <li key={j}>{it}</li>)}
            </ul>
          </section>
        ))}
        <p className="mt-16 text-[0.95rem] text-mocha">
          תודה שבחרת ב־<bdi className="latin text-espresso">{brand.name}</bdi> לאירוע שלך.
        </p>
        <Link href="/collection" className="btn-primary mt-8">לקולקציה</Link>
      </article>
    </div>
  );
}
