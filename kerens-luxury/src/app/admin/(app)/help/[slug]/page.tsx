import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { Card, PageTitle, btnPrimary, noteCls } from "@/components/admin/ui";
import { getGuide, helpGuides } from "@/lib/help";
import { cn } from "@/lib/format";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const g = getGuide((await params).slug);
  return { title: g ? `עזרה · ${g.title}` : "עזרה" };
}

export default async function HelpGuidePage({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  const g = getGuide(slug);
  if (!g) notFound();
  const i = helpGuides.indexOf(g);
  const next = helpGuides[i + 1];
  return (
    <>
      <Link href="/admin/help" className="mb-3 inline-flex min-h-11 items-center text-[0.9rem] text-mocha underline underline-offset-4">→ כל המדריכים</Link>
      <PageTitle title={g.title} />
      <Card className="mb-4">
        <p className="text-[0.85rem] text-taupe">המטרה</p>
        <p className="mt-0.5 text-[0.98rem]">{g.goal}</p>
      </Card>
      <ol className="space-y-3">
        {g.steps.map((s, n) => (
          <li key={n} className="flex gap-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-espresso text-[0.85rem] text-ivory tabular-nums">{n + 1}</span>
            <p className="pt-0.5 text-[0.98rem] leading-relaxed">{s}</p>
          </li>
        ))}
      </ol>
      <p className={cn(noteCls, "mt-5")}><b>טיפ:</b> {g.tip}</p>
      <div className={cn("mt-5 grid gap-3", g.shots.length > 1 && "grid-cols-2")}>
        {g.shots.map((s) => (
          <figure key={s.src} className="mx-auto w-full max-w-[300px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.src} alt={s.alt} width={390} height={844} loading="lazy" className="h-auto w-full rounded-2xl border border-espresso/10 shadow-[0_1px_2px_rgba(42,29,21,0.06)]" />
          </figure>
        ))}
      </div>
      <p className="mt-2 text-center text-[0.78rem] text-taupe">צילום מעותק בדיקה, עם נתונים לדוגמה</p>
      <Link href={g.go.href} className={cn(btnPrimary, "mt-6 w-full")}>{g.go.label}</Link>
      {next && (
        <Link href={`/admin/help/${next.slug}`} className="mt-3 flex min-h-11 items-center justify-center text-[0.9rem] text-mocha underline underline-offset-4">המדריך הבא: {next.title} ←</Link>
      )}
    </>
  );
}
